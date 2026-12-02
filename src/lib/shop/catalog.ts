// Katalog i podešavanja za izlog (samo server). Javni podaci se keširaju (unstable_cache) i
// osvežavaju posle izmena u Kontrolnoj tabli preko revalidateCatalog()/revalidateSettings().
// Keširane vrednosti idu kroz JSON — zato bez Date objekata.
import { revalidateTag, unstable_cache } from 'next/cache'
import { getSql, type ShopDb } from './db'
import { comparisonPrice, effectivePrice } from './price-sql'
import { searchTokens, likePattern } from './search'
import type {
  CategoryTone,
  ProductListResult,
  ProductSort,
  PublicCategory,
  PublicProduct,
  PublicSettings,
  StockStatus,
  Unit,
} from './types'

export const CATALOG_TAG = 'shop-catalog'
export const SETTINGS_TAG = 'shop-settings'

export const PRODUCT_SORTS: ProductSort[] = ['popularno', 'novo', 'cena-rastuce', 'cena-opadajuce', 'naziv']
export const SORT_LABELS: Record<ProductSort, string> = {
  popularno: 'Najpopularnije',
  novo: 'Najnovije',
  'cena-rastuce': 'Cena: od najniže',
  'cena-opadajuce': 'Cena: od najviše',
  naziv: 'Naziv A–Š',
}

export function parseSort(value: string | null | undefined): ProductSort {
  return value && PRODUCT_SORTS.indexOf(value as ProductSort) >= 0 ? (value as ProductSort) : 'popularno'
}

export function revalidateCatalog(): void {
  revalidateTag(CATALOG_TAG)
}

export function revalidateSettings(): void {
  revalidateTag(SETTINGS_TAG)
}

// ---------- podešavanja ----------

export interface SettingsRow {
  store_open: boolean
  closed_message: string | null
  announcement: string | null
  min_order: number
  courier_enabled: boolean
  pickup_enabled: boolean
  delivery_fee: number | null
  free_delivery_over: number | null
  courier_name: string
  delivery_time_text: string | null
  order_cutoff_text: string | null
  seller_name: string | null
  seller_pib: string | null
  seller_mb: string | null
  seller_address: string | null
  seller_email: string | null
  seller_phone: string | null
  terms_version: string
}

export function rowToPublicSettings(row: SettingsRow): PublicSettings {
  return {
    storeOpen: row.store_open,
    closedMessage: row.closed_message,
    announcement: row.announcement,
    minOrder: Number(row.min_order),
    courierEnabled: row.courier_enabled,
    pickupEnabled: row.pickup_enabled,
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    freeDeliveryOver: row.free_delivery_over === null ? null : Number(row.free_delivery_over),
    courierName: row.courier_name,
    deliveryTimeText: row.delivery_time_text,
    orderCutoffText: row.order_cutoff_text,
    sellerName: row.seller_name,
    sellerPib: row.seller_pib,
    sellerMb: row.seller_mb,
    sellerAddress: row.seller_address,
    sellerEmail: row.seller_email,
    sellerPhone: row.seller_phone,
    termsVersion: row.terms_version,
  }
}

/** Sveže čitanje (bez keša) — za porudžbine i Kontrolnu tablu. Radi i unutar transakcije. */
export async function readSettings(db: ShopDb = getSql()): Promise<PublicSettings> {
  const rows = await db<SettingsRow[]>`
    select store_open, closed_message, announcement, min_order, courier_enabled, pickup_enabled,
           delivery_fee, free_delivery_over, courier_name, delivery_time_text, order_cutoff_text,
           seller_name, seller_pib, seller_mb, seller_address, seller_email, seller_phone, terms_version
    from shop.settings where id = true
  `
  if (!rows[0]) throw new Error('shop.settings nema red (migracija nije primenjena?)')
  return rowToPublicSettings(rows[0])
}

/** Podešavanja za izlog (keš 60 s). */
export const getPublicSettings = unstable_cache(async (): Promise<PublicSettings> => readSettings(), ['shop-settings-v1'], {
  revalidate: 60,
  tags: [SETTINGS_TAG],
})

// ---------- kategorije ----------

interface CategoryRow {
  id: number
  slug: string
  name: string
  description: string | null
  icon: string
  tone: string
  position: number
  product_count: number
}

function rowToCategory(row: CategoryRow): PublicCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    tone: row.tone as CategoryTone,
    position: row.position,
    productCount: row.product_count,
  }
}

/** Aktivne kategorije sa brojem aktivnih artikala (prazne se ne prikazuju u izlogu). */
export const getCategories = unstable_cache(
  async (): Promise<PublicCategory[]> => {
    const rows = await getSql()<CategoryRow[]>`
      select c.id, c.slug, c.name, c.description, c.icon, c.tone, c.position,
             (select count(*)::int from shop.products p where p.category_id = c.id and p.active) as product_count
      from shop.categories c
      where c.active
      order by c.position, c.name
    `
    return rows.map(rowToCategory).filter((c) => c.productCount > 0)
  },
  ['shop-categories-v1'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)

export async function getCategoryBySlug(slug: string): Promise<PublicCategory | null> {
  const all = await getCategories()
  for (let i = 0; i < all.length; i++) if (all[i].slug === slug) return all[i]
  return null
}

// ---------- artikli ----------

export interface ProductRow {
  id: number
  slug: string
  name: string
  brand: string | null
  description: string | null
  category_id: number | null
  category_slug: string | null
  category_name: string | null
  category_icon: string | null
  category_tone: string | null
  price: number
  compare_at_price: number | null
  unit: string
  qty_step: number
  min_qty: number
  max_per_order: number
  stock_status: string
  pickup_only: boolean
  featured: boolean
  image_id: string | null
  tags: string[] | null
}

export function rowToPublicProduct(row: ProductRow): PublicProduct {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    description: row.description,
    categoryId: row.category_id,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    categoryIcon: row.category_icon,
    categoryTone: (row.category_tone as CategoryTone | null) || null,
    price: Number(row.price),
    compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price),
    unit: row.unit as Unit,
    qtyStep: Number(row.qty_step),
    minQty: Number(row.min_qty),
    maxPerOrder: Number(row.max_per_order),
    stockStatus: row.stock_status as StockStatus,
    pickupOnly: row.pickup_only,
    featured: row.featured,
    imageId: row.image_id,
    tags: row.tags || [],
  }
}

/** Uslov "artikal je vidljiv u izlogu" (aktivan i kategorija nije sakrivena). */
function visibleWhere(sql: ShopDb) {
  return sql`p.active and (c.id is null or c.active)`
}

function productColumns(sql: ShopDb, fullDescription: boolean) {
  return sql`
    p.id, p.slug, p.name, p.brand,
    ${fullDescription ? sql`p.description` : sql`left(p.description, 220)`} as description,
    p.category_id, c.slug as category_slug, c.name as category_name, c.icon as category_icon, c.tone as category_tone,
    ${effectivePrice(sql)} as price, ${comparisonPrice(sql)} as compare_at_price, p.unit, p.qty_step, p.min_qty, p.max_per_order, p.stock_status,
    p.pickup_only, p.featured, p.image_id, p.tags
  `
}

export interface ListProductsParams {
  q?: string | null
  kategorija?: string | null
  sort?: ProductSort | null
  page?: number | null
  pageSize?: number | null
  offers?: boolean
}

async function queryProducts(params: ListProductsParams): Promise<ProductListResult> {
  const sql = getSql()
  const tokens = searchTokens(params.q)
  const sort: ProductSort = params.sort || 'popularno'
  const pageSize = Math.max(1, Math.min(60, Math.floor(params.pageSize || 24)))
  const page = Math.max(1, Math.min(500, Math.floor(params.page || 1)))
  const kategorija = params.kategorija ? String(params.kategorija).slice(0, 60) : null

  // Fragmenti se grade iznova za svaki upit (ne deli se isti fragment između dva upita).
  const buildWhere = () => {
    let where = visibleWhere(sql)
    if (params.offers) where = sql`${where} and p.stock_status <> 'nema' and ${comparisonPrice(sql)} > ${effectivePrice(sql)}`
    if (kategorija) where = sql`${where} and c.slug = ${kategorija}`
    for (let i = 0; i < tokens.length; i++) {
      where = sql`${where} and p.search_text ilike ${likePattern(tokens[i])}`
    }
    return where
  }

  const orderBy = (() => {
    switch (sort) {
      case 'novo':
        return sql`(p.stock_status = 'nema') asc, p.created_at desc, p.id desc`
      case 'cena-rastuce':
        return sql`(p.stock_status = 'nema') asc, ${effectivePrice(sql)} asc, p.id`
      case 'cena-opadajuce':
        return sql`(p.stock_status = 'nema') asc, ${effectivePrice(sql)} desc, p.id`
      case 'naziv':
        return sql`p.name asc, p.id`
      default:
        // uz pretragu: raniji pogodak u search_text (počinje nazivom) je relevantniji
        return tokens.length
          ? sql`(p.stock_status = 'nema') asc, position(${tokens[0]} in p.search_text) asc, p.popularity desc, p.id`
          : sql`(p.stock_status = 'nema') asc, p.featured desc, p.popularity desc, p.id`
    }
  })()

  const offset = (page - 1) * pageSize
  const [rows, countRows] = await Promise.all([
    sql<ProductRow[]>`
      select ${productColumns(sql, false)}
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where ${buildWhere()}
      order by ${orderBy}
      limit ${pageSize} offset ${offset}
    `,
    sql<{ total: number }[]>`
      select count(*)::int as total
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where ${buildWhere()}
    `,
  ])
  const total = countRows[0] ? countRows[0].total : 0
  return {
    items: rows.map(rowToPublicProduct),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  }
}

const listProductsCached = unstable_cache(
  async (kategorija: string | null, sort: ProductSort, page: number, pageSize: number, offers: boolean) =>
    queryProducts({ kategorija, sort, page, pageSize, offers }),
  ['shop-products-v2'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)

/** Lista artikala za izlog. Bez pretrage ide iz keša; sa pretragom direktno iz baze. */
export async function listProducts(params: ListProductsParams): Promise<ProductListResult> {
  const hasQuery = searchTokens(params.q).length > 0
  if (hasQuery) return queryProducts(params)
  return listProductsCached(
    params.kategorija || null,
    params.sort || 'popularno',
    Math.max(1, Math.floor(params.page || 1)),
    Math.max(1, Math.min(60, Math.floor(params.pageSize || 24))),
    !!params.offers,
  )
}

export const getProductBySlug = unstable_cache(
  async (slug: string): Promise<PublicProduct | null> => {
    const sql = getSql()
    const rows = await sql<ProductRow[]>`
      select ${productColumns(sql, true)}
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where p.slug = ${slug.slice(0, 120)} and ${visibleWhere(sql)}
    `
    return rows[0] ? rowToPublicProduct(rows[0]) : null
  },
  ['shop-product-v1'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)

const COMPLEMENTS = new Map<string, readonly string[]>(Object.entries({
  'slatkisi-i-grickalice': ['cajevi-i-kafa', 'sokovi-i-napici'],
  'brasno-zitarice-testenine': ['zacini-i-dodaci', 'med-i-namazi', 'ulja-i-sirce'],
  'bez-glutena': ['ulja-i-sirce', 'zacini-i-dodaci'],
  'orasasti-plodovi-semenke': ['med-i-namazi', 'brasno-zitarice-testenine'],
  'cajevi-i-kafa': ['med-i-namazi', 'slatkisi-i-grickalice'],
  'sokovi-i-napici': ['slatkisi-i-grickalice', 'orasasti-plodovi-semenke'],
  'med-i-namazi': ['cajevi-i-kafa', 'brasno-zitarice-testenine'],
  'ulja-i-sirce': ['zacini-i-dodaci', 'brasno-zitarice-testenine'],
  'zacini-i-dodaci': ['ulja-i-sirce', 'gotova-hrana-i-konzerve'],
  'sportska-ishrana': ['sokovi-i-napici', 'orasasti-plodovi-semenke'],
  'veganski-proizvodi': ['brasno-zitarice-testenine', 'orasasti-plodovi-semenke'],
  'mlecni-i-rashladjeni': ['med-i-namazi', 'zacini-i-dodaci'],
  'gotova-hrana-i-konzerve': ['zacini-i-dodaci', 'ulja-i-sirce'],
  'za-torte-i-proslave': ['brasno-zitarice-testenine', 'zacini-i-dodaci'],
}))

type PairingSource = { category_slug: string | null; recommendation_category_id: number | null }

/** Explicit selections from the product editor come before the store's default category pairings. */
export async function getCartAddOns(ids: number[], courier: boolean): Promise<PublicProduct[]> {
  if (!ids.length) return []
  const sql = getSql()
  const seeds = await sql<PairingSource[]>`
    select c.slug as category_slug, p.recommendation_category_id
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where p.id in ${sql(ids)} and ${visibleWhere(sql)} and p.stock_status <> 'nema'
  `
  const custom = Array.from(new Set(seeds.flatMap(seed => seed.recommendation_category_id === null ? [] : [seed.recommendation_category_id])))
  const suggested = Array.from(new Set(seeds.flatMap(seed => seed.category_slug === null || seed.recommendation_category_id !== null
    ? []
    : COMPLEMENTS.get(seed.category_slug) ?? [])))
  if (custom.length === 0 && suggested.length === 0) return []

  const isCustom = custom.length ? sql`p.category_id in ${sql(custom)}` : sql`false`
  const isSuggested = suggested.length ? sql`c.slug in ${sql(suggested)}` : sql`false`
  const rows = await sql<ProductRow[]>`
    select ${productColumns(sql, false)}
    from shop.products p
    join shop.categories c on c.id = p.category_id
    where ${visibleWhere(sql)}
      and (${isCustom} or ${isSuggested})
      and p.id not in ${sql(ids)}
      and p.stock_status <> 'nema'
      and ${effectivePrice(sql)} > 0
      and (not ${courier} or not p.pickup_only)
    order by (case when ${isCustom} then 0 else 1 end), p.featured desc, (p.image_id is not null) desc, p.popularity desc, p.id
    limit 4
  `
  return rows.map(rowToPublicProduct)
}

export async function getPriceAlternatives(product: PublicProduct) {
  if (product.categoryId === null) return { lower: [], higher: [] }
  const sql = getSql()
  async function read(lower: boolean): Promise<PublicProduct[]> {
    const price = effectivePrice(sql)
    const comparison = lower ? sql`${price} < ${product.price}` : sql`${price} > ${product.price}`
    const direction = lower ? sql`desc` : sql`asc`
    const rows = await sql<ProductRow[]>`
      select ${productColumns(sql, false)}
      from shop.products p
      join shop.categories c on c.id = p.category_id
      where ${visibleWhere(sql)} and p.category_id = ${product.categoryId}
        and p.id <> ${product.id} and p.unit = ${product.unit}
        and p.stock_status <> 'nema' and ${price} > 0 and ${comparison}
        and (${product.pickupOnly} or not p.pickup_only)
      order by ${price} ${direction}, p.popularity desc, p.id
      limit 2
    `
    return rows.map(rowToPublicProduct)
  }
  const [lower, higher] = await Promise.all([read(true), read(false)])
  return { lower, higher }
}

/** Izdvojeni artikli za početnu stranu prodavnice (dopunjeno najpopularnijim). */
export const getFeaturedProducts = unstable_cache(
  async (limit: number = 12): Promise<PublicProduct[]> => {
    const sql = getSql()
    const n = Math.max(1, Math.min(48, Math.floor(limit)))
    const rows = await sql<ProductRow[]>`
      select ${productColumns(sql, false)}
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where ${visibleWhere(sql)} and p.stock_status <> 'nema'
      order by p.featured desc, (p.image_id is not null) desc, p.popularity desc, p.id
      limit ${n}
    `
    return rows.map(rowToPublicProduct)
  },
  ['shop-featured-v1'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)

/** Artikli po ID-u za korpu (samo vidljivi; nevidljivi = više nisu dostupni). Bez keša. */
export async function getProductsByIds(ids: number[]): Promise<PublicProduct[]> {
  const clean: number[] = []
  for (let i = 0; i < ids.length && clean.length < 50; i++) {
    const id = Math.floor(Number(ids[i]))
    if (id > 0 && clean.indexOf(id) < 0) clean.push(id)
  }
  if (!clean.length) return []
  const sql = getSql()
  const rows = await sql<ProductRow[]>`
    select ${productColumns(sql, false)}
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where p.id in ${sql(clean)} and ${visibleWhere(sql)}
  `
  return rows.map(rowToPublicProduct)
}

/** Svi vidljivi slugovi (sitemap). */
export const getSitemapEntries = unstable_cache(
  async (): Promise<{ products: { slug: string; updatedAt: string }[]; categories: string[] }> => {
    const sql = getSql()
    const [products, categories] = await Promise.all([
      sql<{ slug: string; updated_at: Date }[]>`
        select p.slug, p.updated_at
        from shop.products p
        left join shop.categories c on c.id = p.category_id
        where ${visibleWhere(sql)}
        order by p.id
      `,
      sql<{ slug: string }[]>`
        select c.slug from shop.categories c
        where c.active and exists (select 1 from shop.products p where p.category_id = c.id and p.active)
        order by c.position
      `,
    ])
    return {
      products: products.map((p) => ({ slug: p.slug, updatedAt: new Date(p.updated_at).toISOString() })),
      categories: categories.map((c) => c.slug),
    }
  },
  ['shop-sitemap-v1'],
  { revalidate: 3600, tags: [CATALOG_TAG] },
)
