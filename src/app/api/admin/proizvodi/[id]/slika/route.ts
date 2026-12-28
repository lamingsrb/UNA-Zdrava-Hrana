// Fotografija proizvoda — samo vlasnik (admin).
// POST   multipart/form-data, polje "file" (slika do 4 MB) -> ProductImageResult { imageId, updatedAt }
//        Server pravi glavnu sliku 800 px i sličicu 360 px (WebP), prethodna slika se briše.
// DELETE -> ProductImageResult { imageId: null, updatedAt }
import { requireStaff } from '@/lib/shop/auth'
import { ShopError } from '@/lib/shop/errors'
import { assertSameOrigin, intParam, notFound, ok, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import {
  MAX_UPLOAD_BYTES,
  imageTooLarge,
  imageUnsupported,
  processProductImage,
  removeProductImage,
  saveProductImage,
} from '@/lib/shop/admin/images'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

/** Zaglavlja multipart zahteva dodaju nekoliko KB preko same slike. */
const MULTIPART_OVERHEAD = 64 * 1024
/**
 * Fotografisanje kataloga ide brzo (jedna slika na nekoliko sekundi), pa otpremanje ima sopstveni,
 * veći prozor od ostalih izmena: 1200 slika na 15 minuta po nalogu (i za slike iz kataloga dobavljača).
 */
const PHOTO_UPLOAD_LIMIT = 1200

function productId(raw: string): number {
  const id = intParam(raw, 1, 2147483647)
  if (id === null) throw notFound('Proizvod nije pronađen.')
  return id
}

export const POST = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin-photo', staff.id, PHOTO_UPLOAD_LIMIT)
  const id = productId(params.id)

  // Veličinu proveravamo pre čitanja tela zahteva.
  const declared = Number(req.headers.get('content-length') || '0')
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD) throw imageTooLarge()
  const contentType = (req.headers.get('content-type') || '').toLowerCase()
  if (contentType.indexOf('multipart/form-data') !== 0) {
    throw new ShopError('UNSUPPORTED_MEDIA_TYPE', 415, 'Fotografiju pošaljite kao fajl.', { field: 'file' })
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    throw new ShopError('INVALID_INPUT', 400, 'Fajl nije stigao ispravno. Pokušajte ponovo.', { field: 'file' })
  }
  const file = form.get('file')
  if (!file || typeof file === 'string') {
    throw new ShopError('INVALID_INPUT', 400, 'Izaberite fotografiju.', { field: 'file' })
  }
  if (file.size === 0) {
    throw new ShopError('INVALID_INPUT', 400, 'Fajl je prazan. Izaberite fotografiju.', { field: 'file' })
  }
  if (file.size > MAX_UPLOAD_BYTES) throw imageTooLarge()
  if (file.type && file.type.toLowerCase().indexOf('image/') !== 0) throw imageUnsupported()

  const processed = await processProductImage(Buffer.from(await file.arrayBuffer()))
  return ok(await saveProductImage(staff, id, processed))
})

export const DELETE = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  return ok(await removeProductImage(staff, productId(params.id)))
})
