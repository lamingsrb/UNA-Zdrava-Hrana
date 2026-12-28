// Katalog Kontrolne table — zajednički tipovi, konstante i rad sa URL parametrima.
// Namerno bez 'use client' i bez serverskih importa: isti modul koriste API rute, serverske
// stranice i klijentski ekrani (pomoćne funkcije koje server zove ne smeju biti u 'use client' modulu).
import type { ProductTag } from '@/lib/shop/tags'
import type { CategoryTone, StockStatus, Unit, NetUnit } from '@/lib/shop/types'

export const ADMIN_PAGE_SIZE = 50
export const ADMIN_MAX_PAGE_SIZE = 100

export const PRODUCTS_PATH = '/admin/proizvodi'
export const NEW_PRODUCT_PATH = '/admin/proizvodi/novi'
export const QUICK_PHOTO_PATH = '/admin/proizvodi/fotografisanje'
export const CATALOG_IMPORT_PATH = '/admin/proizvodi/uvoz'
export const CATEGORIES_PATH = '/admin/kategorije'
export const PRODUCTS_API = '/api/admin/proizvodi'
export const CATEGORIES_API = '/api/admin/kategorije'

export function productEditPath(id: number): string {
  return `${PRODUCTS_PATH}/${id}`
}
export function productApiPath(id: number): string {
  return `${PRODUCTS_API}/${id}`
}
export function productImageApiPath(id: number): string {
  return `${PRODUCTS_API}/${id}/slika`
}
export function categoryApiPath(id: number): string {
  return `${CATEGORIES_API}/${id}`
}

/** Ograničenja polja — ista kao u bazi (db/migrations/0001_shop_init.sql) i u zod šemama na serveru. */
export const PRODUCT_LIMITS = {
  nameMin: 2,
  nameMax: 160,
  slugMin: 2,
  slugMax: 120,
  skuMax: 40,
  barcodeMax: 40,
  brandMax: 80,
  posNameMax: 160,
  descriptionMax: 4000,
  ingredientsMax: 3000,
  allergensMax: 600,
  producerMax: 300,
  originMax: 120,
  storageMax: 300,
  weightMaxG: 100000,
  priceMax: 10000000,
  qtyStepMax: 100,
  qtyMax: 1000,
} as const

export const CATEGORY_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  descriptionMax: 300,
} as const

export const SLUG_PATTERN = /^[a-z0-9-]{2,120}$/

/* ---------------------------------------------------------------- stanje zaliha */

export const STOCK_STATUSES = ['na_stanju', 'malo', 'nema'] as const satisfies readonly StockStatus[]

export const STOCK_LABELS: Record<StockStatus, string> = {
  na_stanju: 'Na stanju',
  malo: 'Malo na stanju',
  nema: 'Nema na stanju',
}

/** Kratke oznake za uske kontrole (kartice na telefonu, segmenti). */
export const STOCK_SHORT_LABELS: Record<StockStatus, string> = {
  na_stanju: 'Ima',
  malo: 'Malo',
  nema: 'Nema',
}

export function isStockStatus(value: unknown): value is StockStatus {
  return value === 'na_stanju' || value === 'malo' || value === 'nema'
}

export const UNITS = ['kom', 'kg'] as const satisfies readonly Unit[]

export const UNIT_LABELS: Record<Unit, string> = {
  kom: 'Komad',
  kg: 'Kilogram',
}

/**
 * Podrazumevane količine — iste kao kod uvoza iz kase:
 * kom → korak 1, najmanje 1, najviše 20 (50 kad je cena ispod 150 RSD); kg → korak 0,1, najmanje 0,1, najviše 5.
 */
export function defaultQuantities(unit: Unit, price: number | null): { qtyStep: number; minQty: number; maxPerOrder: number } {
  if (unit === 'kg') return { qtyStep: 0.1, minQty: 0.1, maxPerOrder: 5 }
  return { qtyStep: 1, minQty: 1, maxPerOrder: price !== null && price > 0 && price < 150 ? 50 : 20 }
}

/* ---------------------------------------------------------------- kategorije: ikonice i tonovi */

/** Ključevi ikonica koje CategoryIcon zna (components/shop/ui/CategoryIcon.tsx). */
export const CATEGORY_ICON_KEYS = [
  'leaf',
  'sprout',
  'wheat',
  'wheat-off',
  'nut',
  'candy',
  'cake',
  'honey',
  'coffee',
  'cup-soda',
  'droplets',
  'milk',
  'vegan',
  'soup',
  'pill',
  'dumbbell',
  'sparkles',
  'baby',
  'home',
] as const

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number]

export const CATEGORY_ICON_LABELS: Record<CategoryIconKey, string> = {
  leaf: 'List',
  sprout: 'Klica',
  wheat: 'Žito',
  'wheat-off': 'Bez glutena',
  nut: 'Orašasti plodovi',
  candy: 'Slatkiši',
  cake: 'Kolači',
  honey: 'Med',
  coffee: 'Kafa i čaj',
  'cup-soda': 'Napici',
  droplets: 'Ulja i sirupi',
  milk: 'Mleko',
  vegan: 'Vegansko',
  soup: 'Supe i začini',
  pill: 'Suplementi',
  dumbbell: 'Sport',
  sparkles: 'Kozmetika',
  baby: 'Za bebe',
  home: 'Za dom',
}

export function isCategoryIconKey(value: unknown): value is CategoryIconKey {
  return typeof value === 'string' && (CATEGORY_ICON_KEYS as readonly string[]).indexOf(value) !== -1
}

export const CATEGORY_TONE_KEYS = [
  'leaf',
  'honey',
  'rose',
  'amber',
  'sky',
  'violet',
  'orange',
  'lime',
  'teal',
  'stone',
] as const satisfies readonly CategoryTone[]

export const TONE_LABELS: Record<CategoryTone, string> = {
  leaf: 'Zelena',
  honey: 'Medena',
  rose: 'Ružičasta',
  amber: 'Ćilibar',
  sky: 'Plava',
  violet: 'Ljubičasta',
  orange: 'Narandžasta',
  lime: 'Limeta',
  teal: 'Tirkizna',
  stone: 'Kamena',
}

export function isCategoryTone(value: unknown): value is CategoryTone {
  return typeof value === 'string' && (CATEGORY_TONE_KEYS as readonly string[]).indexOf(value) !== -1
}

/** Tonovi za tamnu Kontrolnu tablu (klase moraju biti doslovne zbog Tailwind JIT-a). */
export const ADMIN_TONES: Record<CategoryTone, { tile: string; swatch: string; text: string }> = {
  leaf: { tile: 'bg-leaf-100 text-leaf-800 ring-leaf-300', swatch: 'bg-leaf-600', text: 'text-leaf-800' },
  honey: { tile: 'bg-honey-100 text-honey-800 ring-honey-300', swatch: 'bg-honey-400', text: 'text-honey-800' },
  rose: { tile: 'bg-rose-100 text-rose-700 ring-rose-300', swatch: 'bg-rose-500', text: 'text-rose-700' },
  amber: { tile: 'bg-amber-100 text-amber-800 ring-amber-300', swatch: 'bg-amber-500', text: 'text-amber-800' },
  sky: { tile: 'bg-sky-100 text-sky-800 ring-sky-300', swatch: 'bg-sky-500', text: 'text-sky-800' },
  violet: { tile: 'bg-violet-100 text-violet-800 ring-violet-300', swatch: 'bg-violet-500', text: 'text-violet-800' },
  orange: { tile: 'bg-orange-400/15 text-orange-200 ring-orange-400/30', swatch: 'bg-orange-400', text: 'text-orange-200' },
  lime: { tile: 'bg-lime-400/15 text-lime-200 ring-lime-400/30', swatch: 'bg-lime-400', text: 'text-lime-200' },
  teal: { tile: 'bg-teal-400/15 text-teal-200 ring-teal-400/30', swatch: 'bg-teal-400', text: 'text-teal-200' },
  stone: { tile: 'bg-stone-300/15 text-stone-200 ring-stone-300/30', swatch: 'bg-stone-400', text: 'text-stone-200' },
}

export function adminTone(tone: CategoryTone | null | undefined) {
  return ADMIN_TONES[tone && isCategoryTone(tone) ? tone : 'leaf']
}

/* ---------------------------------------------------------------- tipovi podataka */

export interface AdminCategory {
  id: number
  slug: string
  name: string
  description: string | null
  icon: string
  tone: CategoryTone
  position: number
  active: boolean
  /** svi proizvodi u kategoriji, uključujući neaktivne */
  productCount: number
  activeProductCount: number
  updatedAt: string
}

export interface AdminProductListItem {
  id: number
  slug: string
  sku: string
  barcode: string | null
  name: string
  /** naziv iz kase — postoji samo kod uvezenih artikala */
  posName: string | null
  brand: string | null
  categoryId: number | null
  categoryName: string | null
  categoryIcon: string | null
  categoryTone: CategoryTone | null
  price: number
  compareAtPrice: number | null
  promotionPrice: number | null
  unit: Unit
  active: boolean
  featured: boolean
  stockStatus: StockStatus
  /** količina iz kase, osvežava se sa cenama */
  posStock: number | null
  imageId: string | null
  popularity: number
  updatedAt: string
}

export interface AdminProduct extends AdminProductListItem {
  recommendationCategoryId: number | null
  description: string | null
  qtyStep: number
  minQty: number
  maxPerOrder: number
  pickupOnly: boolean
  tags: ProductTag[]
  /** neto količina sa pakovanja, za cenu po kilogramu ili litru */
  netAmount: number | null
  netUnit: NetUnit | null
  /** masa sa pakovanjem, za kurira */
  weightG: number | null
  ingredients: string | null
  allergens: string | null
  producer: string | null
  origin: string | null
  storage: string | null
  /** neko je sastojke i alergene prepisao sa pakovanja */
  declarationChecked: boolean
  declarationCheckedBy: string | null
  declarationCheckedAt: string | null
  /** cena iz kase ne menja cenu na sajtu */
  priceLocked: boolean
  promotionFrom: string | null
  promotionTo: string | null
  createdAt: string
}

export interface AdminProductCounts {
  /** brojevi po statusu uz ostale aktivne filtere (fotografija, istaknuti) */
  status: { sve: number; aktivni: number; neaktivni: number }
  /** brojevi po fotografiji uz ostale aktivne filtere (status, istaknuti) */
  photo: { sve: number; sa: number; bez: number }
  /** istaknuti uz ostale aktivne filtere (status, fotografija) */
  featured: number
}

/** Pregled celog kataloga (bez filtera) — za pločice na vrhu liste. */
export interface CatalogOverview {
  total: number
  active: number
  activeWithPhoto: number
  activeWithoutPhoto: number
  uncategorized: number
  featured: number
  outOfStock: number
}

export interface AdminProductListResult {
  items: AdminProductListItem[]
  total: number
  page: number
  pageSize: number
  counts: AdminProductCounts
  overview: CatalogOverview
}

/** Telo POST /api/admin/proizvodi (sva polja) i PATCH /api/admin/proizvodi/[id] (bilo koji podskup). */
export interface ProductPayload {
  recommendationCategoryId: number | null
  name: string
  /** prazno = napravi iz naziva */
  slug: string
  brand: string | null
  categoryId: number | null
  description: string | null
  tags: ProductTag[]
  price: number
  compareAtPrice: number | null
  promotionPrice: number | null
  unit: Unit
  qtyStep: number
  minQty: number
  maxPerOrder: number
  active: boolean
  featured: boolean
  pickupOnly: boolean
  stockStatus: StockStatus
  sku: string
  barcode: string | null
  posName: string | null
  netAmount: number | null
  netUnit: NetUnit | null
  weightG: number | null
  ingredients: string | null
  allergens: string | null
  producer: string | null
  origin: string | null
  storage: string | null
  declarationChecked: boolean
  priceLocked: boolean
  /** GGGG-MM-DD, prvi i poslednji dan akcije */
  promotionFrom: string | null
  promotionTo: string | null
}

export type ProductPatchPayload = Partial<ProductPayload> & {
  /** updatedAt koji je klijent video; ako se razlikuje, server vraća 409 umesto da pregazi tuđu izmenu */
  expectedUpdatedAt?: string
}

export interface ProductImageResult {
  imageId: string | null
  updatedAt: string
}

export type BulkAction =
  | { action: 'activate' }
  | { action: 'deactivate' }
  | { action: 'feature' }
  | { action: 'unfeature' }
  | { action: 'category'; categoryId: number | null }
  | { action: 'stock'; stockStatus: StockStatus }

export type BulkPayload = BulkAction & { ids: number[] }

export interface BulkResult {
  /** koliko proizvoda je stvarno promenjeno (već usklađeni se ne broje) */
  updated: number
  ids: number[]
}

export const BULK_MAX_IDS = 500

export interface CategoryPayload {
  name: string
  description: string | null
  icon: CategoryIconKey
  tone: CategoryTone
  active: boolean
}

export type CategoryPatchPayload = Partial<CategoryPayload> & { move?: 'up' | 'down' }

export interface CategoryMutationResult {
  category: AdminCategory | null
  categories: AdminCategory[]
}

/** GET /api/admin/kategorije */
export interface AdminCategoryListResult {
  categories: AdminCategory[]
  /** proizvodi bez kategorije (aktivni i neaktivni) */
  uncategorized: number
}

/* ---------------------------------------------------------------- upit liste (URL parametri) */

export type AdminStatusFilter = 'sve' | 'aktivni' | 'neaktivni'
export type AdminPhotoFilter = 'sve' | 'sa' | 'bez'
export type AdminProductSort = 'popularno' | 'naziv' | 'novo' | 'izmenjeno' | 'cena-rastuce' | 'cena-opadajuce'

export const ADMIN_SORTS: ReadonlyArray<{ value: AdminProductSort; label: string }> = [
  { value: 'popularno', label: 'Najprodavanije' },
  { value: 'naziv', label: 'Po nazivu' },
  { value: 'novo', label: 'Najnovije dodato' },
  { value: 'izmenjeno', label: 'Poslednje izmenjeno' },
  { value: 'cena-rastuce', label: 'Cena: od najniže' },
  { value: 'cena-opadajuce', label: 'Cena: od najviše' },
]

export interface AdminProductQuery {
  q: string
  /** id kategorije, 'bez' = bez kategorije, null = sve */
  category: number | 'bez' | null
  status: AdminStatusFilter
  photo: AdminPhotoFilter
  /** 'radnja' = ne šalje se kurirom */
  stock: StockStatus | 'radnja' | 'sve'
  featured: boolean
  offers?: boolean
  sort: AdminProductSort
  page: number
  pageSize: number
}

export const DEFAULT_PRODUCT_QUERY: AdminProductQuery = {
  q: '',
  category: null,
  status: 'sve',
  photo: 'sve',
  stock: 'sve',
  featured: false,
  sort: 'popularno',
  page: 1,
  pageSize: ADMIN_PAGE_SIZE,
}

export type QueryGetter = (key: string) => string | null | undefined

/** Čitač za Next `searchParams` objekat (vrednost može biti niz). */
export function searchParamsGetter(params: Record<string, string | string[] | undefined> | null | undefined): QueryGetter {
  return (key) => {
    const value = params ? params[key] : undefined
    if (Array.isArray(value)) return value[0]
    return value
  }
}

function isSort(value: unknown): value is AdminProductSort {
  for (let i = 0; i < ADMIN_SORTS.length; i++) {
    if (ADMIN_SORTS[i].value === value) return true
  }
  return false
}

/** Parametri: ?q= &kategorija=<id>|bez &status=aktivni|neaktivni &foto=sa|bez &stanje=na_stanju|malo|nema|radnja &istaknuto=1 &sort= &strana= &velicina= */
export function parseAdminProductQuery(get: QueryGetter): AdminProductQuery {
  const q = (get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 100)

  let category: AdminProductQuery['category'] = null
  const rawCategory = (get('kategorija') || '').trim()
  if (rawCategory === 'bez') category = 'bez'
  else if (/^\d{1,9}$/.test(rawCategory)) {
    const id = parseInt(rawCategory, 10)
    if (id > 0) category = id
  }

  const rawStatus = get('status')
  const status: AdminStatusFilter = rawStatus === 'aktivni' || rawStatus === 'neaktivni' ? rawStatus : 'sve'
  const rawPhoto = get('foto')
  const photo: AdminPhotoFilter = rawPhoto === 'sa' || rawPhoto === 'bez' ? rawPhoto : 'sve'
  const rawStock = get('stanje')
  const stock: AdminProductQuery['stock'] = rawStock === 'radnja' ? 'radnja' : STOCK_STATUSES.filter((s) => s === rawStock)[0] || 'sve'
  const featured = get('istaknuto') === '1'
  const rawSort = get('sort')
  const sort: AdminProductSort = isSort(rawSort) ? rawSort : 'popularno'

  const rawPage = (get('strana') || '').trim()
  const page = /^\d{1,6}$/.test(rawPage) ? Math.max(1, parseInt(rawPage, 10)) : 1
  const rawSize = (get('velicina') || '').trim()
  const pageSize = /^\d{1,3}$/.test(rawSize)
    ? Math.min(ADMIN_MAX_PAGE_SIZE, Math.max(10, parseInt(rawSize, 10)))
    : ADMIN_PAGE_SIZE

  return { q, category, status, photo, stock, featured, offers: get('akcije') === '1', sort, page, pageSize }
}

/** Upit -> query string (bez "?"), podrazumevane vrednosti se izostavljaju. */
export function adminProductQueryString(query: Partial<AdminProductQuery>): string {
  const params = new URLSearchParams()
  const q = (query.q || '').trim()
  if (q) params.set('q', q)
  if (query.category === 'bez') params.set('kategorija', 'bez')
  else if (typeof query.category === 'number') params.set('kategorija', String(query.category))
  if (query.status && query.status !== 'sve') params.set('status', query.status)
  if (query.photo && query.photo !== 'sve') params.set('foto', query.photo)
  if (query.stock && query.stock !== 'sve') params.set('stanje', query.stock)
  if (query.offers) params.set('akcije', '1')
  if (query.featured) params.set('istaknuto', '1')
  if (query.sort && query.sort !== 'popularno') params.set('sort', query.sort)
  if (query.page && query.page > 1) params.set('strana', String(query.page))
  if (query.pageSize && query.pageSize !== ADMIN_PAGE_SIZE) params.set('velicina', String(query.pageSize))
  return params.toString()
}

export function withQueryString(path: string, qs: string): string {
  return qs ? `${path}?${qs}` : path
}

/** Da li je bilo koji filter (osim sortiranja i strane) aktivan. */
export function hasActiveFilters(query: AdminProductQuery): boolean {
  return Boolean(query.q) || query.category !== null || query.status !== 'sve' || query.photo !== 'sve' || query.stock !== 'sve' || query.featured || Boolean(query.offers)
}

/* ---------------------------------------------------------------- brojevi u formama */

/** Opcija za polja količine: tačka je uvek decimalni zarez. */
export const QUANTITY_INPUT = { thousands: false } as const

/**
 * Čita broj koji je osoblje otkucalo: "1.250,50", "1250,5", "1 250", "12.5".
 * Tačka sa tačno tri cifre posle nje tumači se kao razdvajač hiljada ("1.250" = 1250), ali ne kada
 * broj počinje nulom ("0.500" = 0,5) ni u poljima količine (options.thousands === false).
 */
export function parseDecimalInput(raw: string, options: { thousands?: boolean } = {}): number | null {
  let value = raw.replace(/\s+/g, '').replace(/rsd$/i, '').replace(/din\.?$/i, '')
  if (!value) return null
  const hasComma = value.indexOf(',') !== -1
  const hasDot = value.indexOf('.') !== -1
  if (hasComma && hasDot) {
    value = value.replace(/\./g, '').replace(',', '.')
  } else if (hasComma) {
    value = value.replace(',', '.')
  } else if (hasDot && options.thousands !== false && /^[1-9]\d{0,2}(\.\d{3})+$/.test(value)) {
    value = value.replace(/\./g, '')
  }
  if (!/^-?\d+(\.\d+)?$/.test(value)) return null
  const parsed = parseFloat(value)
  return isFinite(parsed) ? parsed : null
}

/** Broj za polje forme: "1250", "1250,5", "0,1" (bez razdvajača hiljada, srpski decimalni zarez). */
export function formatDecimalInput(value: number | null | undefined, maxDecimals = 2): string {
  if (value === null || value === undefined || !isFinite(value)) return ''
  const factor = Math.pow(10, maxDecimals)
  const rounded = Math.round(value * factor) / factor
  return String(rounded).replace('.', ',')
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals)
  return Math.round(value * factor) / factor
}
