// Katalog Kontrolne table — upiti i izmene proizvoda i kategorija (samo server, nodejs runtime).
// Svaka izmena: jedna transakcija + logAudit u istoj transakciji, pa revalidateCatalog().
// search_text se uvek računa iz naziva, brenda, naziva u kasi, kategorije, šifre, barkoda i oznaka.
import type postgres from 'postgres'
import { z } from 'zod'
import { logAudit } from '@/lib/shop/audit'
import type { AuditActor } from '@/lib/shop/audit'
import { revalidateCatalog } from '@/lib/shop/catalog'
import {
  advisoryLock,
  getSql,
  iso,
  isoRequired,
  isForeignKeyViolation,
  isUniqueViolation,
  withTransaction,
} from '@/lib/shop/db'
import type { ShopDb, ShopTx } from '@/lib/shop/db'
import { ShopError } from '@/lib/shop/errors'
import { plural } from '@/lib/shop/format'
import { notFound } from '@/lib/shop/http'
import { buildSearchText, likePattern, searchTokens, slugify } from '@/lib/shop/search'
import { PRODUCT_TAGS, cleanTags, tagLabel } from '@/lib/shop/tags'
import type { ProductTag } from '@/lib/shop/tags'
import type { CategoryTone, NetUnit } from '@/lib/shop/types'
import {
  BULK_MAX_IDS,
  CATEGORY_ICON_KEYS,
  CATEGORY_LIMITS,
  CATEGORY_TONE_KEYS,
  PRODUCT_LIMITS,
  SLUG_PATTERN,
  STOCK_STATUSES,
  UNITS,
  defaultQuantities,
  isCategoryTone,
  isStockStatus,
  roundTo,
} from '@/components/admin/katalog/shared'
import type {
  AdminCategory,
  AdminProduct,
  AdminProductCounts,
  AdminProductListItem,
  AdminProductListResult,
  AdminProductQuery,
  BulkResult,
  CatalogOverview,
  CategoryMutationResult,
  ProductPayload,
} from '@/components/admin/katalog/shared'

type Fragment = postgres.PendingQuery<postgres.Row[]>

const CATEGORY_LOCK = 'shop:admin:categories'
const MAX_INT = 2147483647

/* =================================================================== zod šeme */

function optionalText(max: number, message: string) {
  return z
    .string({ invalid_type_error: message })
    .trim()
    .max(max, message)
    .nullable()
    .transform((value) => (value ? value : null))
}

const nameSchema = z
  .string({ required_error: 'Unesite naziv proizvoda.', invalid_type_error: 'Unesite naziv proizvoda.' })
  .trim()
  .min(PRODUCT_LIMITS.nameMin, 'Naziv mora imati bar 2 znaka.')
  .max(PRODUCT_LIMITS.nameMax, `Naziv može imati najviše ${PRODUCT_LIMITS.nameMax} znakova.`)

const slugSchema = z
  .string({ invalid_type_error: 'Adresa mora biti tekst.' })
  .trim()
  .max(PRODUCT_LIMITS.slugMax * 2, 'Adresa je predugačka.')

const categoryIdSchema = z
  .number({ invalid_type_error: 'Izaberite kategoriju.' })
  .int('Izaberite kategoriju.')
  .positive('Izaberite kategoriju.')
  .max(MAX_INT, 'Izaberite kategoriju.')
  .nullable()

const tagsSchema = z
  .array(z.enum(PRODUCT_TAGS, { errorMap: () => ({ message: 'Nepoznata oznaka.' }) }), {
    invalid_type_error: 'Oznake nisu ispravne.',
  })
  .max(PRODUCT_TAGS.length, 'Previše oznaka.')

function moneySchema(label: string) {
  return z
    .number({ required_error: `Unesite ${label}.`, invalid_type_error: `Unesite ${label} kao broj.` })
    .finite(`Unesite ${label} kao broj.`)
    .positive(`Iznos mora biti veći od nule.`)
    .max(PRODUCT_LIMITS.priceMax, 'Iznos je prevelik.')
    .transform((value) => roundTo(value, 2))
}

function quantitySchema(messages: { required: string; positive: string; max: string }, max: number) {
  return z
    .number({ required_error: messages.required, invalid_type_error: messages.required })
    .finite(messages.required)
    .positive(messages.positive)
    .max(max, messages.max)
    .transform((value) => roundTo(value, 3))
}

const daySchema = z.string({ invalid_type_error: 'Datum nije ispravan.' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum nije ispravan.').refine((v) => !isNaN(Date.parse(`${v}T00:00:00Z`)), 'Datum nije ispravan.').nullable()

const productFields = {
  name: nameSchema,
  slug: slugSchema,
  brand: optionalText(PRODUCT_LIMITS.brandMax, `Brend može imati najviše ${PRODUCT_LIMITS.brandMax} znakova.`),
  categoryId: categoryIdSchema,
  recommendationCategoryId: categoryIdSchema,
  description: optionalText(
    PRODUCT_LIMITS.descriptionMax,
    `Opis može imati najviše ${PRODUCT_LIMITS.descriptionMax} znakova.`,
  ),
  tags: tagsSchema,
  price: moneySchema('cenu'),
  compareAtPrice: moneySchema('staru cenu').nullable(),
  promotionPrice: moneySchema('akcijsku cenu').nullable(),
  unit: z.enum(UNITS, { errorMap: () => ({ message: 'Izaberite jedinicu: komad ili kilogram.' }) }),
  qtyStep: quantitySchema(
    {
      required: 'Unesite korak količine.',
      positive: 'Korak količine mora biti veći od nule.',
      max: `Korak količine može biti najviše ${PRODUCT_LIMITS.qtyStepMax}.`,
    },
    PRODUCT_LIMITS.qtyStepMax,
  ),
  minQty: quantitySchema(
    {
      required: 'Unesite najmanju količinu.',
      positive: 'Najmanja količina mora biti veća od nule.',
      max: `Najmanja količina može biti najviše ${PRODUCT_LIMITS.qtyMax}.`,
    },
    PRODUCT_LIMITS.qtyMax,
  ),
  maxPerOrder: quantitySchema(
    {
      required: 'Unesite najveću količinu po porudžbini.',
      positive: 'Najveća količina mora biti veća od nule.',
      max: `Najveća količina po porudžbini može biti najviše ${PRODUCT_LIMITS.qtyMax}.`,
    },
    PRODUCT_LIMITS.qtyMax,
  ),
  active: z.boolean({ invalid_type_error: 'Neispravna vrednost.' }),
  featured: z.boolean({ invalid_type_error: 'Neispravna vrednost.' }),
  pickupOnly: z.boolean({ invalid_type_error: 'Neispravna vrednost.' }),
  stockStatus: z.enum(STOCK_STATUSES, { errorMap: () => ({ message: 'Izaberite stanje zaliha.' }) }),
  sku: z
    .string({ required_error: 'Unesite šifru artikla.', invalid_type_error: 'Unesite šifru artikla.' })
    .trim()
    .min(1, 'Unesite šifru artikla.')
    .max(PRODUCT_LIMITS.skuMax, `Šifra može imati najviše ${PRODUCT_LIMITS.skuMax} znakova.`),
  barcode: optionalText(PRODUCT_LIMITS.barcodeMax, `Barkod može imati najviše ${PRODUCT_LIMITS.barcodeMax} znakova.`),
  posName: optionalText(
    PRODUCT_LIMITS.posNameMax,
    `Naziv u kasi može imati najviše ${PRODUCT_LIMITS.posNameMax} znakova.`,
  ),
  netAmount: z.number({ invalid_type_error: 'Unesite neto količinu kao broj.' }).positive('Neto količina mora biti veća od nule.').max(1000000, 'Neto količina je prevelika.').transform((v) => roundTo(v, 3)).nullable(),
  netUnit: z.enum(['g', 'ml', 'kom'], { errorMap: () => ({ message: 'Izaberite jedinicu neto količine.' }) }).nullable(),
  weightG: z.number({ invalid_type_error: 'Unesite masu kao broj.' }).int('Masa se upisuje u celim gramima.').positive('Masa mora biti veća od nule.').max(PRODUCT_LIMITS.weightMaxG, 'Masa je prevelika.').nullable(),
  ingredients: optionalText(PRODUCT_LIMITS.ingredientsMax, `Sastojci mogu imati najviše ${PRODUCT_LIMITS.ingredientsMax} znakova.`),
  allergens: optionalText(PRODUCT_LIMITS.allergensMax, `Alergeni mogu imati najviše ${PRODUCT_LIMITS.allergensMax} znakova.`),
  producer: optionalText(PRODUCT_LIMITS.producerMax, `Proizvođač može imati najviše ${PRODUCT_LIMITS.producerMax} znakova.`),
  origin: optionalText(PRODUCT_LIMITS.originMax, `Zemlja porekla može imati najviše ${PRODUCT_LIMITS.originMax} znakova.`),
  storage: optionalText(PRODUCT_LIMITS.storageMax, `Čuvanje može imati najviše ${PRODUCT_LIMITS.storageMax} znakova.`),
  declarationChecked: z.boolean({ invalid_type_error: 'Neispravna vrednost.' }),
  priceLocked: z.boolean({ invalid_type_error: 'Neispravna vrednost.' }),
  promotionFrom: daySchema,
  promotionTo: daySchema,
}

export const productCreateSchema = z
  .object({
    name: productFields.name,
    slug: productFields.slug.optional(),
    brand: productFields.brand.optional(),
    categoryId: productFields.categoryId.optional(),
    recommendationCategoryId: productFields.recommendationCategoryId.optional(),
    description: productFields.description.optional(),
    tags: productFields.tags.optional(),
    price: productFields.price,
    compareAtPrice: productFields.compareAtPrice.optional(),
    promotionPrice: productFields.promotionPrice.optional(),
    unit: productFields.unit.optional(),
    qtyStep: productFields.qtyStep.optional(),
    minQty: productFields.minQty.optional(),
    maxPerOrder: productFields.maxPerOrder.optional(),
    active: productFields.active.optional(),
    featured: productFields.featured.optional(),
    pickupOnly: productFields.pickupOnly.optional(),
    stockStatus: productFields.stockStatus.optional(),
    sku: productFields.sku,
    barcode: productFields.barcode.optional(),
    posName: productFields.posName.optional(),
    netAmount: productFields.netAmount.optional(),
    netUnit: productFields.netUnit.optional(),
    weightG: productFields.weightG.optional(),
    ingredients: productFields.ingredients.optional(),
    allergens: productFields.allergens.optional(),
    producer: productFields.producer.optional(),
    origin: productFields.origin.optional(),
    storage: productFields.storage.optional(),
    declarationChecked: productFields.declarationChecked.optional(),
    priceLocked: productFields.priceLocked.optional(),
    promotionFrom: productFields.promotionFrom.optional(),
    promotionTo: productFields.promotionTo.optional(),
  })
  .strict()

export const productPatchSchema = z
  .object({
    name: productFields.name.optional(),
    slug: productFields.slug.optional(),
    brand: productFields.brand.optional(),
    categoryId: productFields.categoryId.optional(),
    recommendationCategoryId: productFields.recommendationCategoryId.optional(),
    description: productFields.description.optional(),
    tags: productFields.tags.optional(),
    price: productFields.price.optional(),
    compareAtPrice: productFields.compareAtPrice.optional(),
    promotionPrice: productFields.promotionPrice.optional(),
    unit: productFields.unit.optional(),
    qtyStep: productFields.qtyStep.optional(),
    minQty: productFields.minQty.optional(),
    maxPerOrder: productFields.maxPerOrder.optional(),
    active: productFields.active.optional(),
    featured: productFields.featured.optional(),
    pickupOnly: productFields.pickupOnly.optional(),
    stockStatus: productFields.stockStatus.optional(),
    sku: productFields.sku.optional(),
    barcode: productFields.barcode.optional(),
    posName: productFields.posName.optional(),
    netAmount: productFields.netAmount.optional(),
    netUnit: productFields.netUnit.optional(),
    weightG: productFields.weightG.optional(),
    ingredients: productFields.ingredients.optional(),
    allergens: productFields.allergens.optional(),
    producer: productFields.producer.optional(),
    origin: productFields.origin.optional(),
    storage: productFields.storage.optional(),
    declarationChecked: productFields.declarationChecked.optional(),
    priceLocked: productFields.priceLocked.optional(),
    promotionFrom: productFields.promotionFrom.optional(),
    promotionTo: productFields.promotionTo.optional(),
    expectedUpdatedAt: z.string().datetime({ offset: true, message: 'Neispravno vreme izmene.' }).optional(),
  })
  .strict()

export type ProductCreateInput = z.infer<typeof productCreateSchema>
export type ProductPatchInput = z.infer<typeof productPatchSchema>

const bulkIdsSchema = z
  .array(z.number().int().positive().max(MAX_INT), { invalid_type_error: 'Izaberite proizvode.' })
  .min(1, 'Izaberite bar jedan proizvod.')
  .max(BULK_MAX_IDS, `Odjednom se može menjati najviše ${BULK_MAX_IDS} proizvoda.`)
  .transform((ids) => ids.filter((id, index) => ids.indexOf(id) === index))

export const bulkSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('activate'), ids: bulkIdsSchema }).strict(),
  z.object({ action: z.literal('deactivate'), ids: bulkIdsSchema }).strict(),
  z.object({ action: z.literal('feature'), ids: bulkIdsSchema }).strict(),
  z.object({ action: z.literal('unfeature'), ids: bulkIdsSchema }).strict(),
  z.object({ action: z.literal('category'), ids: bulkIdsSchema, categoryId: categoryIdSchema }).strict(),
  z
    .object({
      action: z.literal('stock'),
      ids: bulkIdsSchema,
      stockStatus: z.enum(STOCK_STATUSES, { errorMap: () => ({ message: 'Izaberite stanje zaliha.' }) }),
    })
    .strict(),
])

export type BulkInput = z.infer<typeof bulkSchema>

const categoryNameSchema = z
  .string({ required_error: 'Unesite naziv kategorije.', invalid_type_error: 'Unesite naziv kategorije.' })
  .trim()
  .min(CATEGORY_LIMITS.nameMin, 'Naziv mora imati bar 2 znaka.')
  .max(CATEGORY_LIMITS.nameMax, `Naziv može imati najviše ${CATEGORY_LIMITS.nameMax} znakova.`)
const categoryDescriptionSchema = optionalText(
  CATEGORY_LIMITS.descriptionMax,
  `Opis može imati najviše ${CATEGORY_LIMITS.descriptionMax} znakova.`,
)
const categoryIconSchema = z.enum(CATEGORY_ICON_KEYS, { errorMap: () => ({ message: 'Izaberite ikonicu.' }) })
const categoryToneSchema = z.enum(CATEGORY_TONE_KEYS, { errorMap: () => ({ message: 'Izaberite boju.' }) })

export const categoryCreateSchema = z
  .object({
    name: categoryNameSchema,
    description: categoryDescriptionSchema.optional(),
    icon: categoryIconSchema.optional(),
    tone: categoryToneSchema.optional(),
    active: z.boolean().optional(),
  })
  .strict()

export const categoryPatchSchema = z
  .object({
    name: categoryNameSchema.optional(),
    description: categoryDescriptionSchema.optional(),
    icon: categoryIconSchema.optional(),
    tone: categoryToneSchema.optional(),
    active: z.boolean().optional(),
    move: z.enum(['up', 'down'], { errorMap: () => ({ message: 'Neispravan smer.' }) }).optional(),
  })
  .strict()

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>
export type CategoryPatchInput = z.infer<typeof categoryPatchSchema>

/* =================================================================== redovi i mapiranje */

interface ProductRow {
  id: number
  slug: string
  sku: string
  barcode: string | null
  name: string
  pos_name: string | null
  brand: string | null
  category_id: number | null
  category_name: string | null
  category_icon: string | null
  category_tone: string | null
  price: number | string
  compare_at_price: number | string | null
  promotion_price: number | string | null
  unit: string
  active: boolean
  featured: boolean
  stock_status: string
  pos_stock: number | string | null
  image_id: string | null
  popularity: number | null
  updated_at: Date
}

interface ProductDetailRow extends ProductRow {
  recommendation_category_id: number | null
  description: string | null
  qty_step: number | string
  min_qty: number | string
  max_per_order: number | string
  pickup_only: boolean
  tags: string[] | null
  net_amount: number | string | null
  net_unit: NetUnit | null
  weight_g: number | null
  ingredients: string | null
  allergens: string | null
  producer: string | null
  origin: string | null
  storage: string | null
  declaration_checked_at: Date | null
  declaration_checked_by: string | null
  price_locked: boolean
  promotion_from: string | null
  promotion_to: string | null
  created_at: Date
}

interface CategoryRow {
  id: number
  slug: string
  name: string
  description: string | null
  icon: string
  tone: string
  position: number
  active: boolean
  updated_at: Date
  product_count: number
  active_product_count: number
}

function productColumns(db: ShopDb): Fragment {
  return db`
    p.id, p.slug, p.sku, p.barcode, p.name, p.pos_name, p.brand, p.category_id,
    c.name as category_name, c.icon as category_icon, c.tone as category_tone,
    p.price, p.compare_at_price, p.promotion_price, p.unit, p.active, p.featured, p.stock_status, p.pos_stock, p.image_id,
    p.popularity, p.updated_at`
}

function detailColumns(db: ShopDb): Fragment {
  return db`${productColumns(db)}, p.description, p.recommendation_category_id, p.qty_step, p.min_qty, p.max_per_order, p.pickup_only, p.tags, p.created_at,
    p.net_amount, p.net_unit, p.weight_g, p.ingredients, p.allergens, p.producer, p.origin, p.storage, p.declaration_checked_at,
    p.declaration_checked_by, p.price_locked, p.promotion_from::text as promotion_from, p.promotion_to::text as promotion_to`
}

function toListItem(row: ProductRow): AdminProductListItem {
  return {
    id: Number(row.id),
    slug: row.slug,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    posName: row.pos_name,
    brand: row.brand,
    categoryId: row.category_id === null ? null : Number(row.category_id),
    categoryName: row.category_name,
    categoryIcon: row.category_icon,
    categoryTone: isCategoryTone(row.category_tone) ? row.category_tone : null,
    price: Number(row.price),
    compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price),
    promotionPrice: row.promotion_price === null ? null : Number(row.promotion_price),
    unit: row.unit === 'kg' ? 'kg' : 'kom',
    active: Boolean(row.active),
    featured: Boolean(row.featured),
    stockStatus: isStockStatus(row.stock_status) ? row.stock_status : 'na_stanju',
    posStock: row.pos_stock === null ? null : Number(row.pos_stock),
    imageId: row.image_id,
    popularity: Number(row.popularity) || 0,
    updatedAt: isoRequired(row.updated_at),
  }
}

function toProduct(row: ProductDetailRow): AdminProduct {
  return {
    ...toListItem(row),
    description: row.description,
    recommendationCategoryId: row.recommendation_category_id,
    qtyStep: Number(row.qty_step),
    minQty: Number(row.min_qty),
    maxPerOrder: Number(row.max_per_order),
    pickupOnly: Boolean(row.pickup_only),
    tags: cleanTags(row.tags),
    netAmount: row.net_amount === null ? null : Number(row.net_amount),
    netUnit: row.net_unit,
    weightG: row.weight_g,
    ingredients: row.ingredients,
    allergens: row.allergens,
    producer: row.producer,
    origin: row.origin,
    storage: row.storage,
    declarationChecked: row.declaration_checked_at !== null,
    declarationCheckedBy: row.declaration_checked_by,
    declarationCheckedAt: iso(row.declaration_checked_at),
    priceLocked: row.price_locked,
    promotionFrom: row.promotion_from,
    promotionTo: row.promotion_to,
    createdAt: iso(row.created_at) || isoRequired(row.updated_at),
  }
}

function payloadFromRow(row: ProductDetailRow): ProductPayload {
  const product = toProduct(row)
  return {
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    categoryId: product.categoryId,
    recommendationCategoryId: product.recommendationCategoryId,
    description: product.description,
    tags: product.tags,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    promotionPrice: product.promotionPrice,
    unit: product.unit,
    qtyStep: product.qtyStep,
    minQty: product.minQty,
    maxPerOrder: product.maxPerOrder,
    active: product.active,
    featured: product.featured,
    pickupOnly: product.pickupOnly,
    stockStatus: product.stockStatus,
    sku: product.sku,
    barcode: product.barcode,
    posName: product.posName,
    netAmount: product.netAmount,
    netUnit: product.netUnit,
    weightG: product.weightG,
    ingredients: product.ingredients,
    allergens: product.allergens,
    producer: product.producer,
    origin: product.origin,
    storage: product.storage,
    declarationChecked: product.declarationChecked,
    priceLocked: product.priceLocked,
    promotionFrom: product.promotionFrom,
    promotionTo: product.promotionTo,
  }
}

function toCategory(row: CategoryRow): AdminCategory {
  const tone: CategoryTone = isCategoryTone(row.tone) ? row.tone : 'leaf'
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon || 'leaf',
    tone,
    position: Number(row.position) || 0,
    active: Boolean(row.active),
    productCount: Number(row.product_count) || 0,
    activeProductCount: Number(row.active_product_count) || 0,
    updatedAt: isoRequired(row.updated_at),
  }
}

/* =================================================================== pomoćne funkcije */

function and(db: ShopDb, parts: Fragment[]): Fragment {
  if (parts.length === 0) return db`true`
  let out = parts[0]
  for (let i = 1; i < parts.length; i++) out = db`${out} and ${parts[i]}`
  return out
}

function joinComma(db: ShopDb, parts: Fragment[]): Fragment {
  let out = parts[0]
  for (let i = 1; i < parts.length; i++) out = db`${out}, ${parts[i]}`
  return out
}

function invalid(path: string, message: string): ShopError {
  return new ShopError('INVALID_INPUT', 400, message, { issues: [{ path, message }] })
}

function isWhole(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-9
}

function resolveSlug(raw: string | undefined, name: string): string {
  const source = raw && raw.trim() ? raw : name
  const slug = slugify(source, PRODUCT_LIMITS.slugMax)
  if (!SLUG_PATTERN.test(slug)) throw invalid('slug', 'Adresa mora imati bar 2 slova ili cifre.')
  return slug
}

function assertProductRules(values: ProductPayload): void {
  const issues: Array<{ path: string; message: string }> = []
  if (values.compareAtPrice !== null && values.compareAtPrice <= values.price) {
    issues.push({ path: 'compareAtPrice', message: 'Prethodna cena mora biti veća od trenutne.' })
  }
  if (values.unit === 'kom') {
    if (!isWhole(values.qtyStep)) issues.push({ path: 'qtyStep', message: 'Za prodaju na komad korak mora biti ceo broj.' })
    if (!isWhole(values.minQty)) issues.push({ path: 'minQty', message: 'Za prodaju na komad unesite ceo broj.' })
    if (!isWhole(values.maxPerOrder)) issues.push({ path: 'maxPerOrder', message: 'Za prodaju na komad unesite ceo broj.' })
  }
  if ((values.netAmount === null) !== (values.netUnit === null)) {
    issues.push({ path: 'netAmount', message: 'Uz neto količinu izaberite i jedinicu, ili oba polja ostavite prazna.' })
  }
  if (values.promotionFrom && values.promotionTo && values.promotionFrom > values.promotionTo) {
    issues.push({ path: 'promotionTo', message: 'Akcija ne može da se završi pre nego što počne.' })
  }
  if (values.declarationChecked && !values.ingredients) {
    issues.push({ path: 'ingredients', message: 'Pre potvrde deklaracije upišite sastojke.' })
  }
  if (values.maxPerOrder < values.minQty) {
    issues.push({ path: 'maxPerOrder', message: 'Najveća količina ne može biti manja od najmanje.' })
  }
  if (issues.length) throw new ShopError('INVALID_INPUT', 400, issues[0].message, { issues })
}

function searchTextFor(values: ProductPayload, categoryName: string | null): string {
  return buildSearchText({
    name: values.name,
    brand: values.brand,
    posName: values.posName,
    category: categoryName,
    sku: values.sku,
    barcode: values.barcode,
    tags: cleanTags(values.tags).map(tagLabel),
  })
}

function mapWriteError(err: unknown): unknown {
  if (isUniqueViolation(err, 'products_slug_key')) {
    return new ShopError('CONFLICT', 409, 'Ova adresa već pripada drugom proizvodu. Izaberite drugu.', { field: 'slug' })
  }
  if (isUniqueViolation(err, 'products_sku_key')) {
    return new ShopError('CONFLICT', 409, 'Ova šifra već pripada drugom proizvodu.', { field: 'sku' })
  }
  if (isForeignKeyViolation(err)) {
    return invalid('categoryId', 'Izabrana kategorija više ne postoji. Osvežite stranicu.')
  }
  return err
}

async function lookupCategoryName(tx: ShopTx, id: number | null): Promise<string | null> {
  if (id === null) return null
  const rows = await tx<{ name: string }[]>`select name from shop.categories where id = ${id}`
  if (!rows[0]) throw invalid('categoryId', 'Izabrana kategorija više ne postoji. Osvežite stranicu.')
  return rows[0].name
}

const PRODUCT_KEYS: Array<keyof ProductPayload> = [
  'name',
  'slug',
  'brand',
  'categoryId',
  'recommendationCategoryId',
  'description',
  'tags',
  'price',
  'compareAtPrice',
  'promotionPrice',
  'unit',
  'qtyStep',
  'minQty',
  'maxPerOrder',
  'active',
  'featured',
  'pickupOnly',
  'stockStatus',
  'sku',
  'barcode',
  'posName',
  'netAmount',
  'netUnit',
  'weightG',
  'ingredients',
  'allergens',
  'producer',
  'origin',
  'storage',
  'declarationChecked',
  'priceLocked',
  'promotionFrom',
  'promotionTo',
]

function changedFields(before: ProductPayload, after: ProductPayload): string[] {
  const out: string[] = []
  for (let i = 0; i < PRODUCT_KEYS.length; i++) {
    const key = PRODUCT_KEYS[i]
    const a = before[key]
    const b = after[key]
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.slice().sort().join('|') !== b.slice().sort().join('|')) out.push(key)
    } else if (a !== b) {
      out.push(key)
    }
  }
  return out
}

function assign<K extends keyof ProductPayload>(target: ProductPayload, key: K, value: ProductPayload[K] | undefined): void {
  if (value !== undefined) target[key] = value
}

/**
 * Ponovo računa search_text za date proizvode (posle promene kategorije ili naziva kategorije).
 * Ažurira samo redove kojima se tekst stvarno promenio.
 */
export async function refreshSearchText(tx: ShopTx, ids: number[]): Promise<void> {
  if (ids.length === 0) return
  const rows = await tx<
    {
      id: number
      name: string
      brand: string | null
      pos_name: string | null
      sku: string
      barcode: string | null
      tags: string[] | null
      category_name: string | null
    }[]
  >`
    select p.id, p.name, p.brand, p.pos_name, p.sku, p.barcode, p.tags, c.name as category_name
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where p.id = any(${tx.array(ids)}::int[])`
  if (rows.length === 0) return
  const productIds: number[] = []
  const texts: string[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    productIds.push(Number(row.id))
    texts.push(
      buildSearchText({
        name: row.name,
        brand: row.brand,
        posName: row.pos_name,
        category: row.category_name,
        sku: row.sku,
        barcode: row.barcode,
        tags: cleanTags(row.tags).map(tagLabel),
      }),
    )
  }
  await tx`
    update shop.products p
    set search_text = v.search_text
    from unnest(${tx.array(productIds)}::int[], ${tx.array(texts)}::text[]) as v(id, search_text)
    where p.id = v.id and p.search_text is distinct from v.search_text`
}

/* =================================================================== lista proizvoda */

interface SearchSpec {
  tokens: string[]
  /** tačno poklapanje šifre ili barkoda */
  exact: string | null
}

function searchSpec(q: string): SearchSpec {
  const trimmed = q.trim()
  return {
    tokens: searchTokens(trimmed),
    exact: trimmed && trimmed.length <= PRODUCT_LIMITS.skuMax ? trimmed : null,
  }
}

function exactMatch(db: ShopDb, exact: string): Fragment {
  return db`(lower(p.sku) = lower(${exact}) or p.barcode = ${exact})`
}

function searchFilter(db: ShopDb, spec: SearchSpec): Fragment | null {
  const tokenParts: Fragment[] = []
  for (let i = 0; i < spec.tokens.length; i++) {
    tokenParts.push(db`p.search_text ilike ${likePattern(spec.tokens[i])}`)
  }
  const tokens = tokenParts.length ? and(db, tokenParts) : null
  if (!spec.exact) return tokens ? db`(${tokens})` : null
  return tokens ? db`((${tokens}) or ${exactMatch(db, spec.exact)})` : exactMatch(db, spec.exact)
}

function baseFilter(db: ShopDb, query: AdminProductQuery, spec: SearchSpec): Fragment {
  const parts: Fragment[] = []
  const search = searchFilter(db, spec)
  if (search) parts.push(search)
  if (query.category === 'bez') parts.push(db`p.category_id is null`)
  else if (typeof query.category === 'number') parts.push(db`p.category_id = ${query.category}`)
  if (query.stock === 'radnja') parts.push(db`p.pickup_only`)
  else if (query.stock !== 'sve') parts.push(db`p.stock_status = ${query.stock}`)
  return and(db, parts)
}

function statusFilter(db: ShopDb, status: AdminProductQuery['status']): Fragment {
  if (status === 'aktivni') return db`p.active`
  if (status === 'neaktivni') return db`not p.active`
  return db`true`
}

function photoFilter(db: ShopDb, photo: AdminProductQuery['photo']): Fragment {
  if (photo === 'sa') return db`p.image_id is not null`
  if (photo === 'bez') return db`p.image_id is null`
  return db`true`
}

function featuredFilter(db: ShopDb, featured: boolean): Fragment {
  return featured ? db`p.featured` : db`true`
}

function orderBy(db: ShopDb, query: AdminProductQuery, spec: SearchSpec): Fragment {
  const searching = spec.tokens.length > 0 || spec.exact !== null
  if (query.sort === 'popularno' && searching) {
    const parts: Fragment[] = []
    if (spec.exact) {
      parts.push(db`(case when lower(p.sku) = lower(${spec.exact}) or p.barcode = ${spec.exact} then 0 else 1 end)`)
    }
    if (spec.tokens.length) parts.push(db`position(${spec.tokens[0]} in p.search_text)`)
    parts.push(db`p.popularity desc`, db`p.name asc`, db`p.id asc`)
    return joinComma(db, parts)
  }
  switch (query.sort) {
    case 'naziv':
      return db`p.name asc, p.id asc`
    case 'novo':
      return db`p.created_at desc, p.id desc`
    case 'izmenjeno':
      return db`p.updated_at desc, p.id desc`
    case 'cena-rastuce':
      return db`p.price asc, p.id asc`
    case 'cena-opadajuce':
      return db`p.price desc, p.id desc`
    default:
      return db`p.popularity desc, p.name asc, p.id asc`
  }
}

interface CountRow {
  status_all: number
  status_active: number
  status_inactive: number
  photo_all: number
  photo_with: number
  photo_without: number
  featured: number
}

interface OverviewRow {
  total: number
  active: number
  active_with_photo: number
  active_without_photo: number
  uncategorized: number
  featured: number
  out_of_stock: number
}

export async function getCatalogOverview(db: ShopDb = getSql()): Promise<CatalogOverview> {
  const rows = await db<OverviewRow[]>`
    select
      count(*)::int as total,
      (count(*) filter (where active))::int as active,
      (count(*) filter (where active and image_id is not null))::int as active_with_photo,
      (count(*) filter (where active and image_id is null))::int as active_without_photo,
      (count(*) filter (where category_id is null))::int as uncategorized,
      (count(*) filter (where featured))::int as featured,
      (count(*) filter (where active and stock_status = 'nema'))::int as out_of_stock
    from shop.products`
  const row = rows[0]
  return {
    total: Number(row?.total) || 0,
    active: Number(row?.active) || 0,
    activeWithPhoto: Number(row?.active_with_photo) || 0,
    activeWithoutPhoto: Number(row?.active_without_photo) || 0,
    uncategorized: Number(row?.uncategorized) || 0,
    featured: Number(row?.featured) || 0,
    outOfStock: Number(row?.out_of_stock) || 0,
  }
}

export async function listAdminProducts(query: AdminProductQuery, db: ShopDb = getSql()): Promise<AdminProductListResult> {
  const spec = searchSpec(query.q)
  const pageSize = query.pageSize
  const offers = () => query.offers
    ? db`p.active and (c.id is null or c.active) and p.stock_status <> 'nema'
        and (p.promotion_price < p.price or p.compare_at_price > p.price)`
    : db`true`

  const countsQuery = db<CountRow[]>`
    select
      (count(*) filter (where ${photoFilter(db, query.photo)} and ${featuredFilter(db, query.featured)}))::int as status_all,
      (count(*) filter (where p.active and ${photoFilter(db, query.photo)} and ${featuredFilter(db, query.featured)}))::int as status_active,
      (count(*) filter (where not p.active and ${photoFilter(db, query.photo)} and ${featuredFilter(db, query.featured)}))::int as status_inactive,
      (count(*) filter (where ${statusFilter(db, query.status)} and ${featuredFilter(db, query.featured)}))::int as photo_all,
      (count(*) filter (where p.image_id is not null and ${statusFilter(db, query.status)} and ${featuredFilter(db, query.featured)}))::int as photo_with,
      (count(*) filter (where p.image_id is null and ${statusFilter(db, query.status)} and ${featuredFilter(db, query.featured)}))::int as photo_without,
      (count(*) filter (where p.featured and ${statusFilter(db, query.status)} and ${photoFilter(db, query.photo)}))::int as featured
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where ${offers()} and ${baseFilter(db, query, spec)}`

  const [countRows, overview] = await Promise.all([countsQuery, getCatalogOverview(db)])
  const c = countRows[0]
  const counts: AdminProductCounts = {
    status: {
      sve: Number(c?.status_all) || 0,
      aktivni: Number(c?.status_active) || 0,
      neaktivni: Number(c?.status_inactive) || 0,
    },
    photo: {
      sve: Number(c?.photo_all) || 0,
      sa: Number(c?.photo_with) || 0,
      bez: Number(c?.photo_without) || 0,
    },
    featured: Number(c?.featured) || 0,
  }

  const total =
    query.status === 'aktivni'
      ? counts.status.aktivni
      : query.status === 'neaktivni'
        ? counts.status.neaktivni
        : counts.status.sve
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, query.page), lastPage)

  let items: AdminProductListItem[] = []
  if (total > 0) {
    const rows = await db<ProductRow[]>`
      select ${productColumns(db)}
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where ${offers()} and ${baseFilter(db, query, spec)}
        and ${statusFilter(db, query.status)}
        and ${photoFilter(db, query.photo)}
        and ${featuredFilter(db, query.featured)}
      order by ${orderBy(db, query, spec)}
      limit ${pageSize} offset ${(page - 1) * pageSize}`
    items = rows.map(toListItem)
  }

  return { items, total, page, pageSize, counts, overview }
}

export async function getAdminProduct(id: number, db: ShopDb = getSql()): Promise<AdminProduct | null> {
  const rows = await db<ProductDetailRow[]>`
    select ${detailColumns(db)}
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where p.id = ${id}`
  return rows[0] ? toProduct(rows[0]) : null
}

/* =================================================================== izmene proizvoda */

function assertPromotion(value: number | null, regularPrice: number): void {
  if (value !== null && value >= regularPrice) {
    throw invalid('promotionPrice', 'Akcijska cena mora biti niža od redovne.')
  }
}

export async function createProduct(actor: AuditActor, input: ProductCreateInput): Promise<AdminProduct> {
  const unit = input.unit ?? 'kom'
  const defaults = defaultQuantities(unit, input.price)
  const values: ProductPayload = {
    name: input.name,
    slug: resolveSlug(input.slug, input.name),
    brand: input.brand ?? null,
    categoryId: input.categoryId ?? null,
    recommendationCategoryId: input.recommendationCategoryId ?? null,
    description: input.description ?? null,
    tags: cleanTags(input.tags ?? []),
    price: input.price,
    compareAtPrice: input.compareAtPrice ?? null,
    promotionPrice: input.promotionPrice ?? null,
    unit,
    qtyStep: input.qtyStep ?? defaults.qtyStep,
    minQty: input.minQty ?? defaults.minQty,
    maxPerOrder: input.maxPerOrder ?? defaults.maxPerOrder,
    active: input.active ?? true,
    featured: input.featured ?? false,
    pickupOnly: input.pickupOnly ?? false,
    stockStatus: input.stockStatus ?? 'na_stanju',
    sku: input.sku,
    barcode: input.barcode ?? null,
    posName: input.posName ?? null,
    netAmount: input.netAmount ?? null,
    netUnit: input.netUnit ?? null,
    weightG: input.weightG ?? null,
    ingredients: input.ingredients ?? null,
    allergens: input.allergens ?? null,
    producer: input.producer ?? null,
    origin: input.origin ?? null,
    storage: input.storage ?? null,
    declarationChecked: input.declarationChecked ?? false,
    priceLocked: input.priceLocked ?? false,
    promotionFrom: input.promotionFrom ?? null,
    promotionTo: input.promotionTo ?? null,
  }
  assertProductRules(values)
  assertPromotion(values.promotionPrice, values.price)

  let id: number
  try {
    id = await withTransaction(async (tx) => {
      const categoryName = await lookupCategoryName(tx, values.categoryId)
      const tags: ProductTag[] = values.tags
      const rows = await tx<{ id: number }[]>`
        insert into shop.products (
          slug, sku, barcode, name, pos_name, brand, category_id, description, price, compare_at_price, promotion_price, recommendation_category_id,
          unit, qty_step, min_qty, max_per_order, active, featured, pickup_only, stock_status, search_text, tags,
          net_amount, net_unit, weight_g, ingredients, allergens, producer, origin, storage, price_locked, promotion_from, promotion_to,
          declaration_checked_at, declaration_checked_by
        ) values (
          ${values.slug}, ${values.sku}, ${values.barcode}, ${values.name}, ${values.posName}, ${values.brand},
          ${values.categoryId}, ${values.description}, ${values.price}, ${values.compareAtPrice}, ${values.promotionPrice}, ${values.recommendationCategoryId},
          ${values.unit}, ${values.qtyStep}, ${values.minQty}, ${values.maxPerOrder}, ${values.active},
          ${values.featured}, ${values.pickupOnly}, ${values.stockStatus}, ${searchTextFor(values, categoryName)},
          ${tx.array(tags)}::text[], ${values.netAmount}, ${values.netUnit}, ${values.weightG}, ${values.ingredients}, ${values.allergens},
          ${values.producer}, ${values.origin}, ${values.storage}, ${values.priceLocked}, ${values.promotionFrom}, ${values.promotionTo},
          ${values.declarationChecked ? tx`now()` : null}, ${values.declarationChecked ? actor.displayName : null}
        )
        returning id`
      const newId = Number(rows[0].id)
      await logAudit(
        actor,
        {
          action: 'product.create',
          entity: 'product',
          entityId: newId,
          details: { name: values.name, sku: values.sku, price: values.price, active: values.active },
        },
        tx,
      )
      return newId
    })
  } catch (err) {
    throw mapWriteError(err)
  }

  revalidateCatalog()
  const product = await getAdminProduct(id)
  if (!product) throw new ShopError('INTERNAL', 500, 'Proizvod je sačuvan, ali ga trenutno nije moguće učitati. Osvežite stranicu.')
  return product
}

export async function updateProduct(actor: AuditActor, id: number, patch: ProductPatchInput): Promise<AdminProduct> {
  const { expectedUpdatedAt, ...changes } = patch
  let changed = false
  try {
    changed = await withTransaction(async (tx) => {
      const rows = await tx<ProductDetailRow[]>`
        select ${detailColumns(tx)}
        from shop.products p
        left join shop.categories c on c.id = p.category_id
        where p.id = ${id}
        for update of p`
      const row = rows[0]
      if (!row) throw notFound('Proizvod nije pronađen. Možda je u međuvremenu obrisan.')
      if (expectedUpdatedAt && new Date(row.updated_at).getTime() !== Date.parse(expectedUpdatedAt)) {
        throw new ShopError(
          'CONFLICT',
          409,
          'Proizvod je u međuvremenu izmenjen (na drugom uređaju ili uvozom iz kase). Osvežite stranicu i ponovite izmenu.',
          { reason: 'stale' },
        )
      }

      const current = payloadFromRow(row)
      const next: ProductPayload = { ...current, tags: current.tags.slice() }
      assign(next, 'name', changes.name)
      assign(next, 'brand', changes.brand)
      assign(next, 'categoryId', changes.categoryId)
      assign(next, 'recommendationCategoryId', changes.recommendationCategoryId)
      assign(next, 'description', changes.description)
      assign(next, 'price', changes.price)
      assign(next, 'compareAtPrice', changes.compareAtPrice)
      assign(next, 'promotionPrice', changes.promotionPrice)
      assign(next, 'unit', changes.unit)
      assign(next, 'qtyStep', changes.qtyStep)
      assign(next, 'minQty', changes.minQty)
      assign(next, 'maxPerOrder', changes.maxPerOrder)
      assign(next, 'active', changes.active)
      assign(next, 'featured', changes.featured)
      assign(next, 'pickupOnly', changes.pickupOnly)
      assign(next, 'stockStatus', changes.stockStatus)
      assign(next, 'sku', changes.sku)
      assign(next, 'barcode', changes.barcode)
      assign(next, 'posName', changes.posName)
      assign(next, 'netAmount', changes.netAmount)
      assign(next, 'netUnit', changes.netUnit)
      assign(next, 'weightG', changes.weightG)
      assign(next, 'ingredients', changes.ingredients)
      assign(next, 'allergens', changes.allergens)
      assign(next, 'producer', changes.producer)
      assign(next, 'origin', changes.origin)
      assign(next, 'storage', changes.storage)
      assign(next, 'declarationChecked', changes.declarationChecked)
      assign(next, 'priceLocked', changes.priceLocked)
      assign(next, 'promotionFrom', changes.promotionFrom)
      assign(next, 'promotionTo', changes.promotionTo)
      if (changes.tags !== undefined) next.tags = cleanTags(changes.tags)
      if (changes.slug !== undefined) next.slug = resolveSlug(changes.slug, next.name)
      if (next.active && !current.active && next.slug.indexOf(DRAFT_SLUG) === 0) {
        if (next.categoryId === null) {
          throw invalid('categoryId', 'Artikal je iz kase i još nije sređen: upišite naziv za kupca i izaberite kategoriju, pa ga uključite.')
        }
        next.slug = await slugForDraft(tx, id, next.name, next.sku)
      }
      assertProductRules(next)
      if (changes.promotionPrice !== undefined) assertPromotion(next.promotionPrice, next.price)

      const fields = changedFields(current, next)
      if (fields.length === 0) return false

      const categoryName =
        next.categoryId === current.categoryId ? row.category_name : await lookupCategoryName(tx, next.categoryId)
      const tags: ProductTag[] = next.tags
      // nova potvrda ili izmenjen sastav upisuju ko je i kada gledao pakovanje
      const recheck = fields.some((f) => f === 'declarationChecked' || f === 'ingredients' || f === 'allergens')
      const declared = !next.declarationChecked ? 'none' : recheck ? 'now' : 'keep'
      await tx`
        update shop.products set
          slug = ${next.slug},
          sku = ${next.sku},
          barcode = ${next.barcode},
          name = ${next.name},
          pos_name = ${next.posName},
          brand = ${next.brand},
          category_id = ${next.categoryId},
          recommendation_category_id = ${next.recommendationCategoryId},
          description = ${next.description},
          price = ${next.price},
          compare_at_price = ${next.compareAtPrice},
          promotion_price = ${next.promotionPrice},
          unit = ${next.unit},
          qty_step = ${next.qtyStep},
          min_qty = ${next.minQty},
          max_per_order = ${next.maxPerOrder},
          active = ${next.active},
          featured = ${next.featured},
          pickup_only = ${next.pickupOnly},
          stock_status = ${next.stockStatus},
          search_text = ${searchTextFor(next, categoryName)},
          tags = ${tx.array(tags)}::text[],
          net_amount = ${next.netAmount},
          net_unit = ${next.netUnit},
          weight_g = ${next.weightG},
          ingredients = ${next.ingredients},
          allergens = ${next.allergens},
          producer = ${next.producer},
          origin = ${next.origin},
          storage = ${next.storage},
          price_locked = ${next.priceLocked},
          promotion_from = ${next.promotionFrom},
          promotion_to = ${next.promotionTo},
          declaration_checked_at = ${declared === 'keep' ? tx`declaration_checked_at` : declared === 'now' ? tx`now()` : null},
          declaration_checked_by = ${declared === 'keep' ? tx`declaration_checked_by` : declared === 'now' ? actor.displayName : null}
        where id = ${id}`

      const details: Record<string, unknown> = { fields, name: next.name }
      if (fields.indexOf('price') !== -1) details.price = { from: current.price, to: next.price }
      if (fields.includes('promotionPrice')) details.promotionPrice = { from: current.promotionPrice, to: next.promotionPrice }
      if (fields.indexOf('active') !== -1) details.active = next.active
      if (fields.indexOf('stockStatus') !== -1) details.stockStatus = next.stockStatus
      await logAudit(actor, { action: 'product.update', entity: 'product', entityId: id, details }, tx)
      return true
    })
  } catch (err) {
    throw mapWriteError(err)
  }

  if (changed) revalidateCatalog()
  const product = await getAdminProduct(id)
  if (!product) throw notFound('Proizvod nije pronađen. Možda je u međuvremenu obrisan.')
  return product
}

/** Artikal koji je iz kase stigao kao skriven nacrt: naziv sa kase, bez kategorije, privremena adresa. */
const DRAFT_SLUG = 'pezar-'

/** Čitljiva adresa po nazivu kada nacrt prvi put izlazi u prodavnicu. */
async function slugForDraft(tx: ShopTx, id: number, name: string, sku: string): Promise<string> {
  const slug = resolveSlug('', name)
  const taken = await tx<{ n: number }[]>`
    select 1 as n from shop.products where slug = ${slug} and id <> ${id}
    union all
    select 1 from shop.product_redirects where slug = ${slug} and product_id <> ${id}
    limit 1`
  return taken.length ? resolveSlug(`${slug.slice(0, PRODUCT_LIMITS.slugMax - 12)}-${sku.replace(/^0+/, '')}`, name) : slug
}

export async function bulkUpdateProducts(actor: AuditActor, input: BulkInput): Promise<BulkResult> {
  const ids = input.ids
  const changedIds = await withTransaction(async (tx) => {
    let rows: Array<{ id: number }> = []
    const details: Record<string, unknown> = { operation: input.action }
    switch (input.action) {
      case 'activate': {
        const drafts = await tx<{ name: string }[]>`
          select name from shop.products
          where id = any(${tx.array(ids)}::int[]) and not active and slug like ${DRAFT_SLUG + '%'}
          order by id`
        if (drafts.length) {
          throw new ShopError(
            'INVALID_INPUT',
            400,
            `Među izabranima su nesređeni artikli iz kase (${drafts.length}), na primer „${drafts[0].name}“. Otvorite svaki, sredite naziv, izaberite kategoriju i uključite ga.`,
          )
        }
        rows = await tx<{ id: number }[]>`
          update shop.products set active = true
          where id = any(${tx.array(ids)}::int[]) and not active
          returning id`
        break
      }
      case 'deactivate':
        rows = await tx<{ id: number }[]>`
          update shop.products set active = false
          where id = any(${tx.array(ids)}::int[]) and active
          returning id`
        break
      case 'feature':
        rows = await tx<{ id: number }[]>`
          update shop.products set featured = true
          where id = any(${tx.array(ids)}::int[]) and not featured
          returning id`
        break
      case 'unfeature':
        rows = await tx<{ id: number }[]>`
          update shop.products set featured = false
          where id = any(${tx.array(ids)}::int[]) and featured
          returning id`
        break
      case 'category': {
        const categoryName = await lookupCategoryName(tx, input.categoryId)
        rows = await tx<{ id: number }[]>`
          update shop.products set category_id = ${input.categoryId}
          where id = any(${tx.array(ids)}::int[]) and category_id is distinct from ${input.categoryId}
          returning id`
        await refreshSearchText(
          tx,
          rows.map((row) => Number(row.id)),
        )
        details.categoryId = input.categoryId
        details.categoryName = categoryName
        break
      }
      case 'stock':
        rows = await tx<{ id: number }[]>`
          update shop.products set stock_status = ${input.stockStatus}
          where id = any(${tx.array(ids)}::int[]) and stock_status <> ${input.stockStatus}
          returning id`
        details.stockStatus = input.stockStatus
        break
    }
    const changed = rows.map((row) => Number(row.id))
    if (changed.length) {
      details.count = changed.length
      details.ids = changed.slice(0, 100)
      await logAudit(actor, { action: 'product.bulk', entity: 'product', entityId: null, details }, tx)
    }
    return changed
  })
  if (changedIds.length) revalidateCatalog()
  return { updated: changedIds.length, ids: changedIds }
}

/* =================================================================== kategorije */

export async function listAdminCategories(db: ShopDb = getSql()): Promise<AdminCategory[]> {
  const rows = await db<CategoryRow[]>`
    select c.id, c.slug, c.name, c.description, c.icon, c.tone, c.position, c.active, c.updated_at,
      count(p.id)::int as product_count,
      (count(p.id) filter (where p.active))::int as active_product_count
    from shop.categories c
    left join shop.products p on p.category_id = c.id
    group by c.id
    order by c.position asc, c.name asc, c.id asc`
  return rows.map(toCategory)
}

export async function countUncategorizedProducts(db: ShopDb = getSql()): Promise<number> {
  const rows = await db<{ count: number }[]>`select count(*)::int as count from shop.products where category_id is null`
  return Number(rows[0]?.count) || 0
}

function findCategory(categories: AdminCategory[], id: number): AdminCategory | null {
  for (let i = 0; i < categories.length; i++) {
    if (categories[i].id === id) return categories[i]
  }
  return null
}

async function uniqueCategorySlug(tx: ShopTx, name: string): Promise<string> {
  let base = slugify(name, 56)
  if (!/^[a-z0-9-]{2,56}$/.test(base)) base = 'kategorija'
  const rows = await tx<{ slug: string }[]>`
    select slug from shop.categories where slug = ${base} or slug like ${`${base}-%`}`
  const taken = rows.map((row) => row.slug)
  if (taken.indexOf(base) === -1) return base
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`
    if (taken.indexOf(candidate) === -1) return candidate
  }
  throw new ShopError('CONFLICT', 409, 'Nije moguće napraviti jedinstvenu adresu kategorije. Promenite naziv.', {
    field: 'name',
  })
}

export async function createCategory(actor: AuditActor, input: CategoryCreateInput): Promise<CategoryMutationResult> {
  let id: number
  try {
    id = await withTransaction(async (tx) => {
      await advisoryLock(tx, CATEGORY_LOCK)
      const slug = await uniqueCategorySlug(tx, input.name)
      const positionRows = await tx<{ next: number }[]>`
        select (coalesce(max(position), 0) + 10)::int as next from shop.categories`
      const rows = await tx<{ id: number }[]>`
        insert into shop.categories (slug, name, description, icon, tone, position, active)
        values (
          ${slug}, ${input.name}, ${input.description ?? null}, ${input.icon ?? 'leaf'}, ${input.tone ?? 'leaf'},
          ${Number(positionRows[0]?.next) || 10}, ${input.active ?? true}
        )
        returning id`
      const newId = Number(rows[0].id)
      await logAudit(
        actor,
        { action: 'category.create', entity: 'category', entityId: newId, details: { name: input.name, slug } },
        tx,
      )
      return newId
    })
  } catch (err) {
    if (isUniqueViolation(err, 'categories_slug_key')) {
      throw new ShopError('CONFLICT', 409, 'Kategorija sa ovom adresom već postoji. Promenite naziv.', { field: 'name' })
    }
    throw err
  }
  revalidateCatalog()
  const categories = await listAdminCategories()
  return { category: findCategory(categories, id), categories }
}

async function moveCategory(tx: ShopTx, id: number, direction: 'up' | 'down'): Promise<boolean> {
  const rows = await tx<{ id: number }[]>`
    select id from shop.categories order by position asc, name asc, id asc for update`
  const ids = rows.map((row) => Number(row.id))
  const index = ids.indexOf(id)
  const target = direction === 'up' ? index - 1 : index + 1
  if (index === -1 || target < 0 || target >= ids.length) return false
  ids[index] = ids[target]
  ids[target] = id
  const positions = ids.map((_, i) => (i + 1) * 10)
  await tx`
    update shop.categories c
    set position = v.position
    from unnest(${tx.array(ids)}::int[], ${tx.array(positions)}::int[]) as v(id, position)
    where c.id = v.id and c.position is distinct from v.position`
  return true
}

export async function updateCategory(
  actor: AuditActor,
  id: number,
  patch: CategoryPatchInput,
): Promise<CategoryMutationResult> {
  const changed = await withTransaction(async (tx) => {
    await advisoryLock(tx, CATEGORY_LOCK)
    const rows = await tx<
      { id: number; name: string; description: string | null; icon: string; tone: string; active: boolean }[]
    >`select id, name, description, icon, tone, active from shop.categories where id = ${id} for update`
    const current = rows[0]
    if (!current) throw notFound('Kategorija nije pronađena. Možda je u međuvremenu obrisana.')

    let any = false
    if (patch.move) {
      const moved = await moveCategory(tx, id, patch.move)
      if (moved) {
        any = true
        await logAudit(
          actor,
          { action: 'category.move', entity: 'category', entityId: id, details: { direction: patch.move, name: current.name } },
          tx,
        )
      }
    }

    const next = {
      name: patch.name ?? current.name,
      description: patch.description !== undefined ? patch.description : current.description,
      icon: patch.icon ?? current.icon,
      tone: patch.tone ?? current.tone,
      active: patch.active ?? current.active,
    }
    const fields: string[] = []
    if (next.name !== current.name) fields.push('name')
    if (next.description !== current.description) fields.push('description')
    if (next.icon !== current.icon) fields.push('icon')
    if (next.tone !== current.tone) fields.push('tone')
    if (next.active !== current.active) fields.push('active')

    if (fields.length) {
      await tx`
        update shop.categories set
          name = ${next.name},
          description = ${next.description},
          icon = ${next.icon},
          tone = ${next.tone},
          active = ${next.active}
        where id = ${id}`
      if (fields.indexOf('name') !== -1) {
        const productRows = await tx<{ id: number }[]>`select id from shop.products where category_id = ${id}`
        await refreshSearchText(
          tx,
          productRows.map((row) => Number(row.id)),
        )
      }
      const details: Record<string, unknown> = { fields, name: next.name }
      if (fields.indexOf('active') !== -1) details.active = next.active
      await logAudit(actor, { action: 'category.update', entity: 'category', entityId: id, details }, tx)
      any = true
    }
    return any
  })
  if (changed) revalidateCatalog()
  const categories = await listAdminCategories()
  return { category: findCategory(categories, id), categories }
}

export async function deleteCategory(actor: AuditActor, id: number): Promise<CategoryMutationResult> {
  await withTransaction(async (tx) => {
    await advisoryLock(tx, CATEGORY_LOCK)
    const rows = await tx<{ id: number; name: string; slug: string }[]>`
      select id, name, slug from shop.categories where id = ${id} for update`
    const current = rows[0]
    if (!current) throw notFound('Kategorija nije pronađena. Možda je već obrisana.')
    const countRows = await tx<{ count: number }[]>`
      select count(*)::int as count from shop.products where category_id = ${id}`
    const count = Number(countRows[0]?.count) || 0
    if (count > 0) {
      throw new ShopError(
        'CONFLICT',
        409,
        `Kategorija nije prazna: u njoj ${plural(count, 'je', 'su', 'je')} ${count} ${plural(count, 'proizvod', 'proizvoda', 'proizvoda')}. Premestite ih u drugu kategoriju, pa je obrišite.`,
        { reason: 'not_empty', productCount: count },
      )
    }
    await tx`delete from shop.categories where id = ${id}`
    await logAudit(
      actor,
      { action: 'category.delete', entity: 'category', entityId: id, details: { name: current.name, slug: current.slug } },
      tx,
    )
  })
  revalidateCatalog()
  return { category: null, categories: await listAdminCategories() }
}
