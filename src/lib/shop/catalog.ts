// Katalog i podešavanja za izlog (samo server). Javni podaci se keširaju (unstable_cache) i
// osvežavaju posle izmena u Kontrolnoj tabli preko revalidateCatalog()/revalidateSettings().
// Keširane vrednosti idu kroz JSON — zato bez Date objekata.
import { revalidateTag, unstable_cache } from 'next/cache'
import { cache } from 'react'
import { getSql, type ShopDb } from './db'
import { basePriceOf, netFromName } from './net-quantity'
import { comparisonPrice, effectivePrice, promotionUntil } from './price-sql'
import { likePattern, normalizeSearch, searchTokens } from './search'
import { TAG_EVIDENCE, isProductTag, provenTags, type ProductTag } from './tags'
import type {
  CategoryTone,
  ClosedReason,
  NetUnit,
  ProductDetail,
  ProductListResult,
  ProductSort,
  PublicCategory,
  PublicProduct,
  PublicSettings,
  StockStatus,
  Unit,
} from './types'
import { TERMS_VERSION } from './legal-version'

export const CATALOG_TAG = 'shop-catalog'
export const SETTINGS_TAG = 'shop-settings'

export const PRODUCT_SORTS: ProductSort[] = ['popularno', 'novo', 'cena-rastuce', 'cena-opadajuce', 'naziv']
export const SORT_LABELS: Record<ProductSort, string> = {
  popularno: 'Najtraženije',
  novo: 'Najnovije',
  'cena-rastuce': 'Cena: od najniže',
  'cena-opadajuce': 'Cena: od najviše',
  naziv: 'Naziv A–Ž',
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
  closed_reason: ClosedReason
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
}

export function rowToPublicSettings(row: SettingsRow): PublicSettings {
  return {
    storeOpen: row.store_open,
    closedReason: row.closed_reason,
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
    termsVersion: TERMS_VERSION,
  }
}

/** Sveže čitanje (bez keša) — za porudžbine i Kontrolnu tablu. Radi i unutar transakcije. */
export async function readSettings(db: ShopDb = getSql()): Promise<PublicSettings> {
  const rows = await db<SettingsRow[]>`
    select store_open, closed_reason, closed_message, announcement, min_order, courier_enabled, pickup_enabled,
           delivery_fee, free_delivery_over, courier_name, delivery_time_text, order_cutoff_text,
           seller_name, seller_pib, seller_mb, seller_address, seller_email, seller_phone
    from shop.settings where id = true
  `
  if (!rows[0]) throw new Error('shop.settings nema red (migracija nije primenjena?)')
  return rowToPublicSettings(rows[0])
}

/** Podešavanja za izlog (keš 60 s). */
export const getPublicSettings = unstable_cache(async (): Promise<PublicSettings> => readSettings(), ['shop-settings-v2'], {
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
  net_amount: number | null
  net_unit: string | null
  declaration_checked: boolean
}

export function rowToPublicProduct(row: ProductRow): PublicProduct {
  const unit = row.unit as Unit
  const net =
    row.net_amount !== null && row.net_unit !== null
      ? { amount: Number(row.net_amount), unit: row.net_unit as NetUnit }
      : unit === 'kom'
        ? netFromName(row.name)
        : null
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
    unit,
    qtyStep: Number(row.qty_step),
    minQty: Number(row.min_qty),
    maxPerOrder: Number(row.max_per_order),
    stockStatus: row.stock_status as StockStatus,
    pickupOnly: row.pickup_only,
    featured: row.featured,
    imageId: row.image_id,
    tags: provenTags(row.tags, normalizeSearch(row.name), row.declaration_checked),
    netAmount: net ? net.amount : null,
    netUnit: net ? net.unit : null,
    basePrice: basePriceOf(Number(row.price), unit, net),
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
    p.pickup_only, p.featured, p.image_id, p.tags, p.net_amount, p.net_unit,
    p.declaration_checked_at is not null as declaration_checked
  `
}

/** Artikal ima oznaku i ona je potvrđena (nazivom ili deklaracijom). */
function hasTag(sql: ShopDb, tag: ProductTag) {
  return sql`(${tag} = any(p.tags) and (p.declaration_checked_at is not null or p.search_text ~ ${TAG_EVIDENCE[tag]}))`
}

export interface ListProductsParams {
  q?: string | null
  kategorija?: string | null
  sort?: ProductSort | null
  page?: number | null
  pageSize?: number | null
  offers?: boolean
  /** samo roba koja se meri */
  loose?: boolean
  tag?: string | null
}

/** Reči od jednog slova ne sužavaju ništa, a „a" bi inače vratilo ceo katalog. */
function usefulTokens(q: string | null | undefined): string[] {
  return searchTokens(q).filter((t) => t.length > 1 || /^\d$/.test(t))
}

/**
 * Kad doslovna pretraga ne nađe ništa: prvo osnova reči („bademi" nalazi „badem"), pa sličnost
 * („bademm", „kinoha"). Vraća uslov i redosled.
 */
async function fuzzyIds(sql: ShopDb, tokens: string[]): Promise<number[]> {
  const stems = tokens.map((t) => (t.length >= 6 ? t.slice(0, -2) : t.length >= 4 ? t.slice(0, -1) : t))
  let where = visibleWhere(sql)
  stems.forEach((stem) => {
    where = sql`${where} and p.search_text like ${likePattern(stem)}`
  })
  const byStem = await sql<{ id: number }[]>`
    select p.id from shop.products p left join shop.categories c on c.id = p.category_id
    where ${where} order by p.popularity desc, p.id limit 60
  `
  if (byStem.length) return byStem.map((r) => r.id)
  const phrase = tokens.join(' ')
  const bySimilarity = await sql<{ id: number }[]>`
    select p.id from shop.products p left join shop.categories c on c.id = p.category_id
    where ${visibleWhere(sql)} and shop.word_similarity(${phrase}, p.search_text) > 0.42
    order by shop.word_similarity(${phrase}, p.search_text) desc, p.popularity desc, p.id limit 40
  `
  return bySimilarity.map((r) => r.id)
}

async function queryProducts(params: ListProductsParams): Promise<ProductListResult> {
  const sql = getSql()
  const tokens = usefulTokens(params.q)
  const asked = searchTokens(params.q).length > 0
  const sort: ProductSort = params.sort || 'popularno'
  const pageSize = Math.max(1, Math.min(60, Math.floor(params.pageSize || 24)))
  const page = Math.max(1, Math.min(500, Math.floor(params.page || 1)))
  const kategorija = params.kategorija ? String(params.kategorija).slice(0, 60) : null

  // Fragmenti se grade iznova za svaki upit (ne deli se isti fragment između dva upita).
  const buildWhere = () => {
    let where = visibleWhere(sql)
    if (params.offers) where = sql`${where} and p.stock_status <> 'nema' and ${comparisonPrice(sql)} > ${effectivePrice(sql)}`
    if (kategorija) where = sql`${where} and c.slug = ${kategorija}`
    if (params.loose) where = sql`${where} and p.unit = 'kg'`
    if (params.tag && isProductTag(params.tag)) where = sql`${where} and ${hasTag(sql, params.tag)}`
    if (asked && !tokens.length) where = sql`${where} and false`
    for (let i = 0; i < tokens.length; i++) {
      where = sql`${where} and p.search_text ilike ${likePattern(tokens[i])}`
    }
    return where
  }

  const orderBy = (() => {
    switch (sort) {
      case 'novo':
        return sql`(p.stock_status = 'nema') asc, coalesce(p.available_from, p.created_at) desc, p.popularity desc, p.id`
      case 'cena-rastuce':
        return sql`(p.stock_status = 'nema') asc, ${effectivePrice(sql)} asc, p.id`
      case 'cena-opadajuce':
        return sql`(p.stock_status = 'nema') asc, ${effectivePrice(sql)} desc, p.id`
      case 'naziv':
        return sql`p.name collate "sr-Latn-x-icu" asc, p.id`
      default:
        // uz pretragu: prvo nazivi koji počinju traženom rečju, pa cela reč bilo gde, pa deo reči
        return tokens.length
          ? sql`(p.stock_status = 'nema') asc,
                (p.search_text like ${`${tokens[0].replace(/[\\%_]/g, '')}%`}) desc,
                (' ' || p.search_text || ' ' like ${`% ${tokens[0].replace(/[\\%_]/g, '')} %`}) desc,
                (' ' || p.search_text like ${`% ${tokens[0].replace(/[\\%_]/g, '')}%`}) desc, p.popularity desc, p.id`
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
  if (total === 0 && tokens.length && page === 1 && !kategorija) {
    const ids = await fuzzyIds(sql, tokens)
    if (ids.length) {
      const near = await getProductsByIds(ids)
      const items = ids.map((id) => near.filter((p) => p.id === id)[0]).filter((p): p is PublicProduct => Boolean(p))
      return { items, total: items.length, page: 1, pageSize, pageCount: 1, similar: true }
    }
  }
  return {
    items: rows.map(rowToPublicProduct),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    similar: false,
  }
}

const listProductsCached = unstable_cache(
  async (kategorija: string | null, sort: ProductSort, page: number, pageSize: number, offers: boolean, loose: boolean, tag: string | null) =>
    queryProducts({ kategorija, sort, page, pageSize, offers, loose, tag }),
  ['shop-products-v3'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)

/** Lista artikala za izlog. Bez pretrage ide iz keša; sa pretragom direktno iz baze. */
export async function listProducts(params: ListProductsParams): Promise<ProductListResult> {
  const hasQuery = searchTokens(params.q).length > 0
  if (hasQuery) return queryProducts(params)
  // izmišljena kategorija ili oznaka ne sme da napravi nov zapis u kešu
  const known = params.kategorija ? await getCategoryBySlug(params.kategorija) : null
  if (params.kategorija && !known) return { items: [], total: 0, page: 1, pageSize: 24, pageCount: 1, similar: false }
  const pageSize = Math.max(1, Math.min(60, Math.floor(params.pageSize || 24)))
  const total = known ? known.productCount : 4000
  return listProductsCached(
    known ? known.slug : null,
    params.sort || 'popularno',
    Math.max(1, Math.min(Math.ceil(total / pageSize) + 1, Math.floor(params.page || 1))),
    pageSize,
    !!params.offers,
    !!params.loose,
    params.tag && isProductTag(params.tag) ? params.tag : null,
  )
}

interface ProductDetailRow extends ProductRow {
  barcode: string | null
  ingredients: string | null
  allergens: string | null
  producer: string | null
  origin: string | null
  storage: string | null
  promotion_until: string | null
}

/**
 * Strana proizvoda čita bazu direktno (jedan brz upit po ključu): keširana cena bi prvom posetiocu
 * posle promene u kasi pokazala staru.
 */
export const getProductBySlug = cache(async (slug: string): Promise<ProductDetail | null> => {
  const sql = getSql()
  const rows = await sql<ProductDetailRow[]>`
    select ${productColumns(sql, true)}, p.barcode, p.ingredients, p.allergens, p.producer, p.origin, p.storage,
           ${promotionUntil(sql)} as promotion_until
    from shop.products p
    left join shop.categories c on c.id = p.category_id
    where p.slug = ${slug.slice(0, 120)} and ${visibleWhere(sql)}
  `
  const row = rows[0]
  if (!row) return null
  return {
    ...rowToPublicProduct(row),
    barcode: row.barcode,
    ingredients: row.ingredients,
    allergens: row.allergens,
    producer: row.producer,
    origin: row.origin,
    storage: row.storage,
    declarationChecked: row.declaration_checked,
    promotionUntil: row.promotion_until,
  }
})

/** Nova adresa artikla kom je promenjen naziv u adresi; null ako stara nikad nije postojala. */
export async function findMovedSlug(slug: string): Promise<string | null> {
  const sql = getSql()
  const rows = await sql<{ slug: string }[]>`
    select p.slug from shop.product_redirects r
    join shop.products p on p.id = r.product_id
    left join shop.categories c on c.id = p.category_id
    where r.slug = ${slug.slice(0, 120)} and ${visibleWhere(sql)}
  `
  return rows[0] ? rows[0].slug : null
}

export interface ListFacets {
  /** artikala koji se mere */
  loose: number
  tags: { tag: ProductTag; count: number }[]
}

/** Koje filtere vredi ponuditi u kategoriji (ili u celoj ponudi). */
export const getFacets = unstable_cache(
  async (kategorija: string | null): Promise<ListFacets> => {
    const sql = getSql()
    const scope = kategorija ? sql`${visibleWhere(sql)} and c.slug = ${kategorija}` : visibleWhere(sql)
    const tags = Object.keys(TAG_EVIDENCE) as ProductTag[]
    const loose = await sql<{ n: number }[]>`
      select count(*)::int as n from shop.products p left join shop.categories c on c.id = p.category_id
      where ${scope} and p.unit = 'kg'
    `
    const counts = await Promise.all(
      tags.map(
        (tag) => sql<{ n: number }[]>`
          select count(*)::int as n from shop.products p left join shop.categories c on c.id = p.category_id
          where ${kategorija ? sql`${visibleWhere(sql)} and c.slug = ${kategorija}` : visibleWhere(sql)} and ${hasTag(sql, tag)}
        `,
      ),
    )
    return {
      loose: loose[0] ? loose[0].n : 0,
      tags: tags.map((tag, i) => ({ tag, count: counts[i][0] ? counts[i][0].n : 0 })).filter((t) => t.count > 0),
    }
  },
  ['shop-facets-v1'],
  { revalidate: 900, tags: [CATALOG_TAG] },
)

// ---------- police na početnoj ----------

/** Koliko artikala staje na jednu policu. */
const SHELF_SIZE = 14

export interface Shelf {
  key: string
  items: PublicProduct[]
}

/**
 * Izbor za početnu stranu. Čista popularnost iz kase stavlja napred kese i gumene bombone, pa svaka polica
 * ima svoje pravilo, najviše nekoliko artikala iz iste grupe i donju granicu cene.
 */
export const getShelves = unstable_cache(
  async (): Promise<Shelf[]> => {
    const sql = getSql()
    const base = () => sql`${visibleWhere(sql)} and p.stock_status <> 'nema' and ${effectivePrice(sql)} > 0`
    const like = (pattern: string) => sql`p.search_text ~ ${`(^| )(${pattern})`}`
    const unlike = (pattern: string) => sql`p.search_text !~ ${`(^| )(${pattern})`}`
    const rules: { key: string; where: ReturnType<typeof base>; perCategory: number }[] = [
      {
        key: 'najtrazenije',
        where: sql`${base()} and not p.pickup_only and (p.featured or (${effectivePrice(sql)} between 180 and 3000
          and c.slug in ('orasasti-plodovi-semenke', 'med-i-namazi', 'cajevi-i-kafa', 'brasno-zitarice-testenine',
                         'ulja-i-sirce', 'sportska-ishrana', 'suplementi-i-vitamini', 'sokovi-i-napici')
          and ${unlike('coca|cola|pepsi|fanta|sprite|schweppes|guarana|energ|ultra|sirce|kafa|kore|eurokrem|pivo|red bull|monster')}))`,
        perCategory: 3,
      },
      {
        key: 'na-meru',
        where: sql`${base()} and p.unit = 'kg' and ${unlike('zelatin|grisin|konzervans')}
          and c.slug in ('orasasti-plodovi-semenke', 'brasno-zitarice-testenine', 'cajevi-i-kafa', 'zacini-i-dodaci')`,
        perCategory: 4,
      },
      {
        key: 'dorucak',
        where: sql`${base()} and ${effectivePrice(sql)} >= 60
          and c.slug in ('brasno-zitarice-testenine', 'med-i-namazi', 'orasasti-plodovi-semenke', 'sokovi-i-napici',
                         'veganski-proizvodi', 'bez-glutena', 'cajevi-i-kafa')
          and ${like('ovsen|musli|granol|pahuljic|kinoa|kvinoa|cia |chia|puter od|urme|med |bademovo mleko|ovseno mleko|napitak od|dzem|tahan|kakao')}
          and ${unlike('kore|solja|sirce|galet|heljdini stapic|mleveni lan|bombon|sapun|keks')}`,
        perCategory: 4,
      },
      {
        key: 'cajevi-i-med',
        where: sql`${base()} and c.slug in ('cajevi-i-kafa', 'med-i-namazi') and ${effectivePrice(sql)} >= 120
          and ${unlike('eurokrem|cikorij')}`,
        perCategory: 8,
      },
      {
        key: 'kolaci',
        where: sql`${base()} and ${effectivePrice(sql)} >= 60
          and c.slug in ('za-torte-i-proslave', 'zacini-i-dodaci', 'orasasti-plodovi-semenke')
          and ${like('kore|slag|cokolada za|kakao|orah|jezgro|lesnik|badem|vanil|puding|fondan|perl|mrvic|ukras|kokosov|grozdje|cimet')}
          and ${unlike('muskatni|konzervans')}`,
        perCategory: 6,
      },
      {
        key: 'bez-secera',
        where: sql`${base()} and ${effectivePrice(sql)} >= 80 and ${unlike('cola|guarana|energ|zvak|guma')}
          and ${like('bez dodatog secer|bez dodatnog secer|bez secer|sugar ?free|no sugar|bez gluten|bezgluten|gluten ?free|glutenfree|protein')}`,
        perCategory: 4,
      },
      {
        key: 'akcije',
        where: sql`${base()} and ${comparisonPrice(sql)} > ${effectivePrice(sql)}`,
        perCategory: SHELF_SIZE,
      },
    ]
    const out: Shelf[] = []
    const used: number[] = []
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i]
      const rows = await sql<ProductRow[]>`
        select * from (
          select ${productColumns(sql, false)}, p.popularity,
                 row_number() over (partition by p.category_id order by p.featured desc, (p.image_id is not null) desc, p.popularity desc, p.id) as place
          from shop.products p
          left join shop.categories c on c.id = p.category_id
          where ${rule.where} ${used.length && rule.key !== 'akcije' ? sql`and p.id not in ${sql(used)}` : sql``}
        ) x
        where x.place <= ${rule.perCategory}
        order by x.featured desc, x.place, x.popularity desc, x.id
        limit ${SHELF_SIZE}
      `
      if (rows.length < (rule.key === 'akcije' ? 1 : 4)) continue
      rows.forEach((r) => used.push(r.id))
      out.push({ key: rule.key, items: rows.map(rowToPublicProduct) })
    }
    return out
  },
  ['shop-shelves-v1'],
  { revalidate: 900, tags: [CATALOG_TAG] },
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

const ADD_ON_MIN_PRICE = 100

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
  // Uz robu ide prava roba: ispod ove cene su kese, korneti i bombone na komad. Iz svake grupe po najtraženije.
  const rows = await sql<ProductRow[]>`
    select * from (
      select ${productColumns(sql, false)}, p.popularity, (${isCustom})::int as own,
             row_number() over (partition by p.category_id order by p.featured desc, (p.image_id is not null) desc, p.popularity desc, p.id) as place
      from shop.products p
      join shop.categories c on c.id = p.category_id
      where ${visibleWhere(sql)}
        and (${isCustom} or ${isSuggested})
        and p.id not in ${sql(ids)}
        and p.stock_status <> 'nema'
        and ${effectivePrice(sql)} >= ${ADD_ON_MIN_PRICE}
        and (not ${courier} or not p.pickup_only)
    ) x
    order by x.own desc, x.place, x.popularity desc, x.id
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
      limit 3
    `
    return rows.map(rowToPublicProduct)
  }
  const [lower, higher] = await Promise.all([read(true), read(false)])
  return { lower, higher }
}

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
