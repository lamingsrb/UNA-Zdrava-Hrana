// Fotografije proizvoda: obrada (sharp) i čuvanje u shop.images — samo server, nodejs runtime.
// Glavna slika 800 px WebP q80, sličica 360 px WebP q75; rotate() po EXIF-u, metapodaci se ne čuvaju.
// Zamena je jedna transakcija: nova slika -> products.image_id -> brisanje stare slike.
import sharp from 'sharp'
import { logAudit } from '@/lib/shop/audit'
import type { AuditActor } from '@/lib/shop/audit'
import { revalidateCatalog } from '@/lib/shop/catalog'
import { isoRequired, withTransaction } from '@/lib/shop/db'
import { ShopError } from '@/lib/shop/errors'
import { notFound } from '@/lib/shop/http'
import type { ProductImageResult } from '@/components/admin/katalog/shared'

/** Najveća dozvoljena veličina poslatog fajla (pre obrade). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
export const MAX_UPLOAD_LABEL = '4 MB'

const MAIN_SIZE = 800
const THUMB_SIZE = 360
const MAIN_QUALITY = 80
const THUMB_QUALITY = 75
/** Zaštita od „dekompresionih bombi": najviše ~60 megapiksela. */
const MAX_INPUT_PIXELS = 60000000
const ACCEPTED_FORMATS = ['jpeg', 'jpg', 'png', 'webp', 'gif', 'avif', 'heif', 'tiff']

const PRODUCT_NOT_FOUND = 'Proizvod nije pronađen. Možda je u međuvremenu obrisan.'

export interface ProcessedImage {
  main: Buffer
  thumb: Buffer
  width: number
  height: number
  bytes: number
}

export function imageTooLarge(): ShopError {
  return new ShopError(
    'PAYLOAD_TOO_LARGE',
    413,
    `Fotografija je veća od ${MAX_UPLOAD_LABEL}. Smanjite je ili je fotografišite ponovo.`,
    { field: 'file' },
  )
}

export function imageUnsupported(): ShopError {
  return new ShopError('UNSUPPORTED_MEDIA_TYPE', 415, 'Format slike nije podržan. Pošaljite JPG, PNG ili WebP.', {
    field: 'file',
  })
}

function sharpInput(input: Buffer) {
  return sharp(input, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS })
}

/** Proverava i obrađuje poslatu sliku. Baca ShopError (400/413/415) za neispravan fajl. */
export async function processProductImage(input: Buffer): Promise<ProcessedImage> {
  if (!input.length) {
    throw new ShopError('INVALID_INPUT', 400, 'Fajl je prazan. Izaberite fotografiju.', { field: 'file' })
  }
  if (input.length > MAX_UPLOAD_BYTES) throw imageTooLarge()

  let format: string | undefined
  let pixels = 0
  try {
    const meta = await sharpInput(input).metadata()
    format = meta.format
    pixels = (meta.width || 0) * (meta.height || 0)
  } catch {
    throw imageUnsupported()
  }
  if (!format || ACCEPTED_FORMATS.indexOf(format) === -1) throw imageUnsupported()
  if (pixels > MAX_INPUT_PIXELS) {
    throw new ShopError(
      'INVALID_INPUT',
      400,
      'Fotografija ima preveliku rezoluciju. Fotografišite ponovo ili je prvo smanjite.',
      { field: 'file' },
    )
  }

  try {
    const base = sharpInput(input).rotate()
    const [main, thumb] = await Promise.all([
      base
        .clone()
        .resize({ width: MAIN_SIZE, height: MAIN_SIZE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: MAIN_QUALITY })
        .toBuffer({ resolveWithObject: true }),
      base
        .clone()
        .resize({ width: THUMB_SIZE, height: THUMB_SIZE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: THUMB_QUALITY })
        .toBuffer(),
    ])
    return {
      main: main.data,
      thumb,
      width: main.info.width,
      height: main.info.height,
      bytes: main.info.size,
    }
  } catch {
    throw new ShopError(
      'INVALID_INPUT',
      400,
      'Fotografiju nije moguće obraditi. Pokušajte ponovo ili izaberite drugu sliku.',
      { field: 'file' },
    )
  }
}

/** Čuva obrađenu sliku, postavlja je na proizvod i briše prethodnu — sve u jednoj transakciji. */
export async function saveProductImage(
  actor: AuditActor,
  productId: number,
  image: ProcessedImage,
): Promise<ProductImageResult> {
  const result = await withTransaction(async (tx) => {
    const rows = await tx<{ id: number; name: string; image_id: string | null }[]>`
      select id, name, image_id from shop.products where id = ${productId} for update`
    const product = rows[0]
    if (!product) throw notFound(PRODUCT_NOT_FOUND)

    const inserted = await tx<{ id: string }[]>`
      insert into shop.images (main, thumb, mime, width, height, bytes)
      values (${image.main}, ${image.thumb}, 'image/webp', ${image.width}, ${image.height}, ${image.bytes})
      returning id`
    const imageId = String(inserted[0].id)

    const updated = await tx<{ updated_at: Date }[]>`
      update shop.products set image_id = ${imageId} where id = ${productId} returning updated_at`

    if (product.image_id) {
      await tx`
        delete from shop.images i
        where i.id = ${product.image_id}
          and not exists (select 1 from shop.products p where p.image_id = i.id)`
    }

    await logAudit(
      actor,
      {
        action: 'product.image',
        entity: 'product',
        entityId: productId,
        details: {
          change: product.image_id ? 'replace' : 'add',
          name: product.name,
          width: image.width,
          height: image.height,
          bytes: image.bytes,
        },
      },
      tx,
    )
    return { imageId, updatedAt: isoRequired(updated[0].updated_at) }
  })
  revalidateCatalog()
  return result
}

/** Uklanja fotografiju sa proizvoda i briše je ako je više niko ne koristi. */
export async function removeProductImage(actor: AuditActor, productId: number): Promise<ProductImageResult> {
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx<{ id: number; name: string; image_id: string | null; updated_at: Date }[]>`
      select id, name, image_id, updated_at from shop.products where id = ${productId} for update`
    const product = rows[0]
    if (!product) throw notFound(PRODUCT_NOT_FOUND)
    if (!product.image_id) {
      return { changed: false, result: { imageId: null, updatedAt: isoRequired(product.updated_at) } }
    }

    const updated = await tx<{ updated_at: Date }[]>`
      update shop.products set image_id = null where id = ${productId} returning updated_at`
    await tx`
      delete from shop.images i
      where i.id = ${product.image_id}
        and not exists (select 1 from shop.products p where p.image_id = i.id)`
    await logAudit(
      actor,
      { action: 'product.image', entity: 'product', entityId: productId, details: { change: 'remove', name: product.name } },
      tx,
    )
    return { changed: true, result: { imageId: null, updatedAt: isoRequired(updated[0].updated_at) } }
  })
  if (outcome.changed) revalidateCatalog()
  return outcome.result
}
