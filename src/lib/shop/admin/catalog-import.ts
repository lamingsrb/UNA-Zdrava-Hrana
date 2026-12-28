// Uvoz kataloga dobavljača: poklapanje po barkodu, upis podataka i spisak koji dobavljač popunjava.
import { z } from 'zod'
import { logAudit, type AuditActor } from '../audit'
import { revalidateCatalog } from '../catalog'
import { getSql, withTransaction } from '../db'
import { PRODUCT_LIMITS } from '@/components/admin/katalog/shared'
import { buildXlsx } from '../spreadsheet'
import { CATALOG_FIELDS, TEMPLATE_COLUMNS, parseNet, type CatalogColumn, type CatalogField, type CatalogMatch } from '../supplier-catalog'
import { refreshSearchText } from './catalog-admin'

const text = (max: number) => z.string().trim().min(1).max(max).optional()

export const catalogImportSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('poklopi'), eans: z.array(z.string().regex(/^\d{1,14}$/)).min(1).max(20000) }).strict(),
  z
    .object({
      action: z.literal('upisi'),
      source: z.string().trim().min(2, 'Upišite naziv dobavljača.').max(80, 'Naziv dobavljača može imati najviše 80 znakova.'),
      overwrite: z.boolean(),
      items: z
        .array(
          z
            .object({
              productId: z.number().int().positive(),
              values: z
                .object({
                  brand: text(PRODUCT_LIMITS.brandMax),
                  description: text(PRODUCT_LIMITS.descriptionMax),
                  ingredients: text(PRODUCT_LIMITS.ingredientsMax),
                  allergens: text(PRODUCT_LIMITS.allergensMax),
                  net: text(60),
                  producer: text(PRODUCT_LIMITS.producerMax),
                  origin: text(PRODUCT_LIMITS.originMax),
                  storage: text(PRODUCT_LIMITS.storageMax),
                })
                .strict(),
            })
            .strict(),
        )
        .min(1)
        .max(100),
    })
    .strict(),
])

export type CatalogApplyInput = Extract<z.infer<typeof catalogImportSchema>, { action: 'upisi' }>

interface ContentRow {
  id: number
  brand: string | null
  description: string | null
  ingredients: string | null
  allergens: string | null
  net_amount: number | null
  net_unit: 'g' | 'ml' | 'kom' | null
  producer: string | null
  origin: string | null
  storage: string | null
}

const netText = (row: Pick<ContentRow, 'net_amount' | 'net_unit'>): string | null =>
  row.net_amount === null || !row.net_unit ? null : `${String(Number(row.net_amount)).replace('.', ',')} ${row.net_unit}`

const current = (row: ContentRow, field: CatalogField): string | null => (field === 'net' ? netText(row) : row[field])

/** Isti barkod mogu da nose dve šifre (stara i nova), pa se vraćaju oba artikla. */
export async function matchCatalog(eans: string[]): Promise<CatalogMatch[]> {
  const rows = await getSql()<(ContentRow & { name: string; active: boolean; has_image: boolean; ean: string })[]>`
    select id, name, active, image_id is not null as has_image, ltrim(barcode, '0') as ean,
           brand, description, ingredients, allergens, net_amount, net_unit, producer, origin, storage
    from shop.products
    where barcode is not null and ltrim(barcode, '0') = any(${eans}::text[])
    order by active desc, popularity desc, id
  `
  return rows.map((row) => ({
    ean: row.ean,
    productId: Number(row.id),
    name: row.name,
    active: row.active,
    hasImage: row.has_image,
    filled: CATALOG_FIELDS.filter((field) => Boolean(current(row, field))),
  }))
}

/** Upisuje podatke za najviše 100 artikala. Izmenjen sastav ili alergeni ponovo traže proveru deklaracije. */
export async function applyCatalog(actor: AuditActor, input: CatalogApplyInput): Promise<{ updated: number }> {
  const wanted: Record<number, CatalogApplyInput['items'][number]['values']> = {}
  input.items.forEach((item) => (wanted[item.productId] = item.values))
  const ids = Object.keys(wanted).map(Number)
  const changed = await withTransaction(async (tx) => {
    const rows = await tx<ContentRow[]>`
      select id, brand, description, ingredients, allergens, net_amount, net_unit, producer, origin, storage
      from shop.products where id = any(${tx.array(ids)}::int[]) order by id for update
    `
    const done: number[] = []
    const rebranded: number[] = []
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const values = wanted[Number(row.id)]
      const fields = CATALOG_FIELDS.filter((field) => {
        const value = values[field]
        const now = current(row, field)
        return Boolean(value) && value !== now && (input.overwrite || !now) && (field !== 'net' || parseNet(value || '') !== null)
      })
      if (!fields.length) continue
      const has = (field: CatalogField) => fields.indexOf(field) >= 0
      const next = (field: Exclude<CatalogField, 'net'>) => (has(field) ? values[field] || null : row[field])
      const net = has('net') ? parseNet(values.net || '') : null
      const recheck = has('ingredients') || has('allergens')
      await tx`
        update shop.products set
          brand = ${next('brand')}, description = ${next('description')}, ingredients = ${next('ingredients')},
          allergens = ${next('allergens')}, producer = ${next('producer')}, origin = ${next('origin')}, storage = ${next('storage')},
          net_amount = ${net ? net.amount : row.net_amount}, net_unit = ${net ? net.unit : row.net_unit},
          declaration_checked_at = case when ${recheck} then null else declaration_checked_at end,
          declaration_checked_by = case when ${recheck} then null else declaration_checked_by end
        where id = ${row.id}
      `
      done.push(Number(row.id))
      if (has('brand')) rebranded.push(Number(row.id))
    }
    await refreshSearchText(tx, rebranded)
    if (done.length) {
      await logAudit(
        actor,
        { action: 'product.catalog_import', entity: 'product', entityId: null, details: { source: input.source, overwrite: input.overwrite, count: done.length, ids: done } },
        tx,
      )
    }
    return done
  })
  if (changed.length) revalidateCatalog()
  return { updated: changed.length }
}

/** Brendovi aktivnih artikala kojima nedostaje fotografija, opis ili sastav, za izbor spiska. */
export async function catalogBrands(): Promise<{ brand: string; missing: number }[]> {
  const rows = await getSql()<{ brand: string; missing: number }[]>`
    select brand, count(*)::int as missing from shop.products
    where active and brand is not null and barcode is not null and (image_id is null or description is null or ingredients is null)
    group by brand order by count(*) desc, brand limit 300
  `
  return rows.map((r) => ({ brand: r.brand, missing: Number(r.missing) }))
}

/** Excel spisak artikala kojima nešto nedostaje: dobavljač dopuni kolone i vrati fajl. */
export async function supplierList(brand: string | null): Promise<Uint8Array> {
  const rows = await getSql()<(ContentRow & { name: string; barcode: string })[]>`
    select id, name, barcode, brand, description, ingredients, allergens, net_amount, net_unit, producer, origin, storage
    from shop.products
    where active and barcode is not null and (image_id is null or description is null or ingredients is null)
      and (${brand}::text is null or brand = ${brand})
    order by brand nulls last, name limit 5000
  `
  const table = rows.map((row) =>
    TEMPLATE_COLUMNS.map(({ key }: { key: CatalogColumn }) => {
      if (key === 'ean') return row.barcode
      if (key === 'name') return row.name
      if (key === 'image') return ''
      return current(row, key) || ''
    }),
  )
  return buildXlsx('Artikli', [TEMPLATE_COLUMNS.map((c) => c.label)].concat(table), TEMPLATE_COLUMNS.map((c) => c.width))
}
