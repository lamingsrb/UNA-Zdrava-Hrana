// Statistika za Pregled Kontrolne table (/admin) i GET /api/admin/statistika.
// Samo čitanje. Sve granice perioda i grupisanja su po beogradskom vremenu (Europe/Belgrade).
// Bez 'use client': klijentske komponente uvoze odavde ISKLJUČIVO tipove (`import type`), jer modul
// vuče bazu. Konstante za klijent (periodi, nazivi) žive u src/components/admin/pregled/format.ts.
import { readSettings } from '@/lib/shop/catalog'
import { getSql, type ShopDb } from '@/lib/shop/db'
import type { CategoryTone, ClosedReason, DeliveryMethod, OrderStatus, Unit } from '@/lib/shop/types'

// ---------------------------------------------------------------- periodi

export type StatsPeriod = '7d' | '30d' | '90d' | '12m'
export type StatsBucket = 'day' | 'month'

export const STATS_PERIODS: readonly StatsPeriod[] = ['7d', '30d', '90d', '12m']
export const DEFAULT_STATS_PERIOD: StatsPeriod = '30d'
export const STATS_TIME_ZONE = 'Europe/Belgrade'

const PERIOD_DAYS: Record<StatsPeriod, number> = { '7d': 7, '30d': 30, '90d': 90, '12m': 0 }

export function isStatsPeriod(value: unknown): value is StatsPeriod {
  return typeof value === 'string' && STATS_PERIODS.indexOf(value as StatsPeriod) >= 0
}

/** Period iz query stringa: prazno = podrazumevani (30d); neispravna vrednost = null. */
export function parseStatsPeriod(value: string | string[] | null | undefined): StatsPeriod | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (raw === undefined || raw === null || raw === '') return DEFAULT_STATS_PERIOD
  return isStatsPeriod(raw) ? raw : null
}

// ---------------------------------------------------------------- tipovi odgovora

export interface KpiValue {
  /** null = nepoznato (npr. prosečna korpa bez porudžbina) — prikazuje se "—" */
  current: number | null
  previous: number | null
  /** relativna promena prema prethodnom periodu (0.12 = +12 %); null kada prethodni period nema podataka */
  delta: number | null
}

export interface CustomerKpi extends KpiValue {
  /** kupci kojima je ovo prva neotkazana porudžbina */
  newCount: number
  /** kupci koji su poručivali i pre ovog perioda */
  returningCount: number
}

export interface StatsKpis {
  revenue: KpiValue
  orders: KpiValue
  aov: KpiValue
  items: KpiValue
  customers: CustomerKpi
}

export interface StatsSeriesPoint {
  /** 'YYYY-MM-DD' — dan, ili prvi dan meseca za period 12m (beogradsko vreme) */
  key: string
  revenue: number
  orders: number
  /** komadi + broj stavki na meru (kg) */
  items: number
  customers: number
  /** isti deo prethodnog perioda, pomeren za dužinu perioda (N dana / 12 meseci) */
  prevRevenue: number
  prevOrders: number
}

/** Datumi 'YYYY-MM-DD' po Beogradu, uključivo (poslednji dan je delimičan — do trenutka upita). */
export interface StatsRange {
  from: string
  to: string
  previousFrom: string
  previousTo: string
}

export interface PipelineCounts {
  nova: number
  u_pripremi: number
  spakovana: number
  poslata: number
}

export interface TodayStats {
  orders: number
  revenue: number
  nova: number
  uPripremi: number
  spakovanaKurir: number
  spakovanaPreuzimanje: number
  /** predato kuriru, kupac još nije preuzeo */
  naPutu: number
}

/** Novac i poslovi koji čekaju vlasnika. */
export interface OwnerStats {
  /** isporučeno pouzećem, a novac još nije legao na račun */
  codOpen: number
  codOverdue: number
  codOverdueCount: number
  /** paketi koje Pošta nije primila ili se vraćaju */
  shipmentProblems: number
  claimsOpen: number
  claimsLate: number
  priceReviews: number
  productRequests: number
}

export interface TopProduct {
  /** id proizvoda, ili 'n:<naziv>' kada je proizvod u međuvremenu obrisan */
  key: string
  productId: number | null
  name: string
  slug: string | null
  imageId: string | null
  categoryIcon: string | null
  categoryTone: CategoryTone | null
  unit: Unit
  revenue: number
  /** komadi (kom) ili broj stavki (kg) — isto pravilo kao KPI "Prodato artikala" */
  units: number
  /** ukupna težina za artikle na meru */
  weightKg: number
  orders: number
}

export interface TopCategory {
  categoryId: number | null
  name: string
  icon: string | null
  tone: CategoryTone | null
  revenue: number
  orders: number
}

export interface TopCity {
  city: string
  orders: number
  revenue: number
}

export interface DeliverySplit {
  kurir: { orders: number; revenue: number }
  preuzimanje: { orders: number; revenue: number }
}

export interface RecentOrder {
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  /** ime i inicijal prezimena (npr. "Ana P.") */
  customer: string
  city: string | null
  total: number
  itemCount: number
  hasWeighted: boolean
  createdAt: string
}

export type StatsAlertKind =
  | 'nova_waiting'
  | 'packed_waiting'
  | 'store_closed'
  | 'seller_ids_missing'
  | 'no_delivery_method'

export interface StatsAlert {
  kind: StatsAlertKind
  count: number
  /** najstariji događaj (ISO) za upozorenja o čekanju */
  since: string | null
}

export interface CatalogStats {
  priceCaptureAt: string | null
  priceCaptureFresh: boolean
  activeOffers: number
  activeProducts: number
  inactiveProducts: number
  activeWithPhoto: number
  activeWithoutPhoto: number
  featured: number
  pickupOnly: number
  outOfStock: number
  activeCategories: number
  categoriesWithProducts: number
}

export interface TeamStats {
  /** aktivni pojedinačni nalozi radnica */
  workers: number
  /** radnice koje se još nisu prijavile i postavile svoju lozinku */
  workersPendingFirstLogin: number
}

export interface StatsSettings {
  storeOpen: boolean
  closedReason: ClosedReason
  closedMessage: string | null
  announcement: string | null
  courierEnabled: boolean
  pickupEnabled: boolean
  /** null = kupac plaća dostavu kuriru po cenovniku kurirske službe */
  deliveryFee: number | null
  freeDeliveryOver: number | null
  courierName: string
  hasPib: boolean
  hasMb: boolean
}

export type ReadinessKey = 'store_open' | 'seller_ids' | 'delivery' | 'photos' | 'workers' | 'announcement'

export interface ReadinessItem {
  key: ReadinessKey
  done: boolean
  /** neobavezne stavke se ne računaju u procenat */
  optional: boolean
}

export interface Readiness {
  items: ReadinessItem[]
  done: number
  total: number
  percent: number
}

export interface AdminStats {
  period: StatsPeriod
  bucket: StatsBucket
  generatedAt: string
  timeZone: string
  range: StatsRange
  kpis: StatsKpis
  /** otkazane i vraćene porudžbine u tekućem periodu (ne ulaze u poručeno) */
  cancelled: { cancelled: number; returned: number }
  /** deo poručenog koji je isporučen ili preuzet */
  delivered: number
  series: StatsSeriesPoint[]
  pipeline: PipelineCounts
  today: TodayStats
  owner: OwnerStats
  /** [dan u nedelji 0 = ponedeljak … 6 = nedelja][sat 0–23] = broj porudžbina u periodu */
  heatmap: number[][]
  topProducts: { byRevenue: TopProduct[]; byQuantity: TopProduct[] }
  topCategories: TopCategory[]
  topCities: TopCity[]
  delivery: DeliverySplit
  recentOrders: RecentOrder[]
  alerts: StatsAlert[]
  catalog: CatalogStats
  team: TeamStats
  settings: StatsSettings
  readiness: Readiness
  /** sve porudžbine ikada (bilo kog statusa) — 0 = prodavnica čeka prvu porudžbinu */
  allTimeOrders: number
}

// ---------------------------------------------------------------- pomoćne

const CATEGORY_TONES: readonly CategoryTone[] = [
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
]
const ORDER_STATUS_VALUES: readonly OrderStatus[] = [
  'nova',
  'u_pripremi',
  'spakovana',
  'poslata',
  'isporucena',
  'vracena',
  'otkazana',
]

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function money(value: unknown): number {
  return Math.round(num(value) * 100) / 100
}

function qty(value: unknown): number {
  return Math.round(num(value) * 1000) / 1000
}

function toIso(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function toTone(value: unknown): CategoryTone | null {
  return typeof value === 'string' && CATEGORY_TONES.indexOf(value as CategoryTone) >= 0
    ? (value as CategoryTone)
    : null
}

function toStatus(value: unknown): OrderStatus {
  return typeof value === 'string' && ORDER_STATUS_VALUES.indexOf(value as OrderStatus) >= 0
    ? (value as OrderStatus)
    : 'nova'
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function kpi(current: number | null, previous: number | null): KpiValue {
  const delta =
    current !== null && previous !== null && previous > 0 ? Math.round(((current - previous) / previous) * 10000) / 10000 : null
  return { current, previous, delta }
}

function shortName(first: unknown, last: unknown): string {
  const f = typeof first === 'string' ? first.trim() : ''
  const l = typeof last === 'string' ? last.trim() : ''
  const initial = l ? `${l.charAt(0).toUpperCase()}.` : ''
  return [f, initial].filter(Boolean).join(' ') || 'Kupac'
}

function jsonArray(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value as Record<string, unknown>[]
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      return Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * CTE "b" sa granicama perioda. Tekući period počinje u ponoć prvog dana (za 12m: prvog dana
 * meseca pre 11 meseci) po Beogradu i traje do sada; prethodni je iste dužine i završava se u isto
 * doba pre N dana / 12 meseci, pa je poređenje fer i usred dana. Fragment se gradi iznova za svaki upit.
 */
function boundsSql(sql: ShopDb, period: StatsPeriod) {
  if (period === '12m') {
    return sql`
      select
        'month'::text as unit,
        interval '1 month' as step,
        interval '12 months' as shift,
        (date_trunc('month', now() at time zone 'Europe/Belgrade') - interval '11 months')::date as first_bucket,
        date_trunc('month', now() at time zone 'Europe/Belgrade')::date as last_bucket,
        (date_trunc('month', now() at time zone 'Europe/Belgrade') - interval '11 months') at time zone 'Europe/Belgrade' as cur_start,
        (date_trunc('month', now() at time zone 'Europe/Belgrade') - interval '23 months') at time zone 'Europe/Belgrade' as prev_start,
        ((now() at time zone 'Europe/Belgrade') - interval '12 months') at time zone 'Europe/Belgrade' as prev_end
    `
  }
  const days = PERIOD_DAYS[period]
  return sql`
    select
      'day'::text as unit,
      interval '1 day' as step,
      make_interval(days => ${days}::int) as shift,
      ((now() at time zone 'Europe/Belgrade')::date - ${days - 1}::int) as first_bucket,
      (now() at time zone 'Europe/Belgrade')::date as last_bucket,
      ((now() at time zone 'Europe/Belgrade')::date - ${days - 1}::int)::timestamp at time zone 'Europe/Belgrade' as cur_start,
      ((now() at time zone 'Europe/Belgrade')::date - ${2 * days - 1}::int)::timestamp at time zone 'Europe/Belgrade' as prev_start,
      ((now() at time zone 'Europe/Belgrade') - make_interval(days => ${days}::int)) at time zone 'Europe/Belgrade' as prev_end
  `
}

// ---------------------------------------------------------------- upiti

interface TotalsRow {
  range_from: string
  range_to: string
  prev_from: string
  prev_to: string
  revenue_cur: number
  revenue_prev: number
  orders_cur: number
  orders_prev: number
  items_cur: number
  items_prev: number
  customers_cur: number
  customers_prev: number
  customers_new: number
  cancelled_cur: number
  returned_cur: number
  delivered_cur: number
  series: unknown
}

/** KPI tekućeg i prethodnog perioda + serija po danima/mesecima (prazni intervali = 0). */
async function queryTotals(sql: ShopDb, period: StatsPeriod): Promise<TotalsRow | undefined> {
  const rows = await sql<TotalsRow[]>`
    with b as (${boundsSql(sql, period)}),
    o as (
      select
        o.id,
        o.subtotal,
        o.status,
        o.created_at >= b.cur_start as is_cur,
        o.status not in ('otkazana', 'vracena') as valid,
        coalesce('p:' || nullif(regexp_replace(o.phone, '[^0-9]', '', 'g'), ''), o.customer_id::text, o.id::text) as who,
        (case
          when o.created_at >= b.cur_start then date_trunc(b.unit, o.created_at at time zone 'Europe/Belgrade')
          else date_trunc(b.unit, (o.created_at at time zone 'Europe/Belgrade') + b.shift)
        end)::date as bucket
      from shop.orders o
      cross join b
      where o.created_at >= b.cur_start
         or (o.created_at >= b.prev_start and o.created_at < b.prev_end)
    ),
    it as (
      select i.order_id,
             sum(case when i.unit = 'kom' then coalesce(i.packed_quantity, i.quantity) else 1 end) as items
      from shop.order_items i
      join o on o.id = i.order_id and o.valid
      where i.status <> 'nedostaje'
      group by i.order_id
    ),
    ox as (
      select o.*, coalesce(it.items, 0) as items
      from o
      left join it on it.order_id = o.id
    ),
    buckets as (
      select g::date as bucket
      from b, generate_series(b.first_bucket::timestamp, b.last_bucket::timestamp, b.step) g
    ),
    series as (
      select
        to_char(k.bucket, 'YYYY-MM-DD') as key,
        coalesce(sum(ox.subtotal) filter (where ox.is_cur and ox.valid), 0)::float8 as revenue,
        (count(ox.id) filter (where ox.is_cur and ox.valid))::int as orders,
        coalesce(sum(ox.items) filter (where ox.is_cur and ox.valid), 0)::float8 as items,
        (count(distinct ox.who) filter (where ox.is_cur and ox.valid))::int as customers,
        coalesce(sum(ox.subtotal) filter (where not ox.is_cur and ox.valid), 0)::float8 as prev_revenue,
        (count(ox.id) filter (where not ox.is_cur and ox.valid))::int as prev_orders
      from buckets k
      left join ox on ox.bucket = k.bucket
      group by k.bucket
    ),
    cur_who as (
      select distinct who from o where is_cur and valid
    ),
    earlier as (
      select distinct coalesce('p:' || nullif(regexp_replace(p.phone, '[^0-9]', '', 'g'), ''), p.customer_id::text, p.id::text) as who
      from shop.orders p
      cross join b
      where p.created_at < b.cur_start and p.status not in ('otkazana', 'vracena')
    )
    select
      to_char(b.first_bucket, 'YYYY-MM-DD') as range_from,
      to_char((now() at time zone 'Europe/Belgrade')::date, 'YYYY-MM-DD') as range_to,
      to_char((b.prev_start at time zone 'Europe/Belgrade')::date, 'YYYY-MM-DD') as prev_from,
      to_char((b.prev_end at time zone 'Europe/Belgrade')::date, 'YYYY-MM-DD') as prev_to,
      (select coalesce(sum(subtotal), 0) from o where is_cur and valid)::float8 as revenue_cur,
      (select coalesce(sum(subtotal), 0) from o where not is_cur and valid)::float8 as revenue_prev,
      (select count(*) from o where is_cur and valid)::int as orders_cur,
      (select count(*) from o where not is_cur and valid)::int as orders_prev,
      (select coalesce(sum(items), 0) from ox where is_cur and valid)::float8 as items_cur,
      (select coalesce(sum(items), 0) from ox where not is_cur and valid)::float8 as items_prev,
      (select count(*) from cur_who)::int as customers_cur,
      (select count(distinct who) from o where not is_cur and valid)::int as customers_prev,
      (select count(*) from cur_who c where not exists (select 1 from earlier e where e.who = c.who))::int as customers_new,
      (select count(*) from o where is_cur and status = 'otkazana')::int as cancelled_cur,
      (select count(*) from o where is_cur and status = 'vracena')::int as returned_cur,
      (select coalesce(sum(subtotal), 0) from o where is_cur and status = 'isporucena')::float8 as delivered_cur,
      coalesce((select json_agg(s order by s.key) from series s), '[]'::json) as series
    from b
  `
  return rows[0]
}

interface TopProductRow {
  key: string
  product_id: number | null
  name: string
  slug: string | null
  image_id: string | null
  category_icon: string | null
  category_tone: string | null
  unit: string
  revenue: number
  units: number
  weight_kg: number
  orders: number
  rev_rank: number
  qty_rank: number
}

/** Najprodavaniji proizvodi tekućeg perioda; obrisan proizvod se grupiše po nazivu iz stavke. */
async function queryTopProducts(sql: ShopDb, period: StatsPeriod): Promise<TopProductRow[]> {
  const rows = await sql<TopProductRow[]>`
    with b as (${boundsSql(sql, period)}),
    li as (
      select
        coalesce(i.product_id::text, 'n:' || lower(btrim(i.name))) as k,
        i.product_id,
        i.name,
        i.unit,
        i.line_total,
        i.order_id,
        coalesce(i.packed_quantity, i.quantity) as qty
      from shop.order_items i
      join shop.orders o on o.id = i.order_id
      cross join b
      where o.created_at >= b.cur_start
        and o.status not in ('otkazana', 'vracena')
        and i.status <> 'nedostaje'
    ),
    agg as (
      select
        k,
        max(product_id) as product_id,
        mode() within group (order by name) as item_name,
        mode() within group (order by unit) as unit,
        sum(line_total) as revenue,
        sum(case when unit = 'kom' then qty else 1 end) as units,
        sum(case when unit = 'kg' then qty else 0 end) as weight_kg,
        count(distinct order_id) as orders
      from li
      group by k
    ),
    ranked as (
      select
        agg.*,
        row_number() over (order by agg.revenue desc, agg.units desc, agg.k) as rev_rank,
        row_number() over (order by agg.units desc, agg.revenue desc, agg.k) as qty_rank
      from agg
    )
    select
      r.k as key,
      r.product_id,
      coalesce(p.name, r.item_name) as name,
      p.slug,
      p.image_id::text as image_id,
      c.icon as category_icon,
      c.tone as category_tone,
      r.unit,
      r.revenue::float8 as revenue,
      r.units::float8 as units,
      r.weight_kg::float8 as weight_kg,
      r.orders::int as orders,
      r.rev_rank::int as rev_rank,
      r.qty_rank::int as qty_rank
    from ranked r
    left join shop.products p on p.id = r.product_id
    left join shop.categories c on c.id = p.category_id
    where r.rev_rank <= 8 or r.qty_rank <= 8
  `
  return Array.from(rows)
}

interface BreakdownRow {
  categories: unknown
  cities: unknown
  delivery: unknown
  heatmap: unknown
}

/** Kategorije, gradovi (kurir), način dostave i toplotna mapa (dan × sat) za tekući period. */
async function queryBreakdowns(sql: ShopDb, period: StatsPeriod): Promise<BreakdownRow | undefined> {
  const rows = await sql<BreakdownRow[]>`
    with b as (${boundsSql(sql, period)}),
    o as (
      select o.id, o.subtotal, o.delivery_method, o.city, o.created_at
      from shop.orders o
      cross join b
      where o.created_at >= b.cur_start and o.status not in ('otkazana', 'vracena')
    )
    select
      coalesce((
        select json_agg(t order by t.revenue desc, t.name)
        from (
          select
            c.id as category_id,
            coalesce(c.name, 'Bez kategorije') as name,
            c.icon,
            c.tone,
            sum(i.line_total)::float8 as revenue,
            count(distinct i.order_id)::int as orders
          from shop.order_items i
          join o on o.id = i.order_id
          left join shop.products p on p.id = i.product_id
          left join shop.categories c on c.id = p.category_id
          where i.status <> 'nedostaje'
          group by c.id, c.name, c.icon, c.tone
          order by revenue desc
          limit 6
        ) t
      ), '[]'::json) as categories,
      coalesce((
        select json_agg(t order by t.orders desc, t.revenue desc)
        from (
          select
            mode() within group (order by btrim(o.city)) as city,
            count(*)::int as orders,
            coalesce(sum(o.subtotal), 0)::float8 as revenue
          from o
          where o.delivery_method = 'kurir' and btrim(coalesce(o.city, '')) <> ''
          group by translate(lower(btrim(o.city)), 'čćšžđ', 'ccszd')
          order by orders desc, revenue desc
          limit 6
        ) t
      ), '[]'::json) as cities,
      coalesce((
        select json_agg(t)
        from (
          select o.delivery_method as method, count(*)::int as orders, coalesce(sum(o.subtotal), 0)::float8 as revenue
          from o
          group by o.delivery_method
        ) t
      ), '[]'::json) as delivery,
      coalesce((
        select json_agg(t)
        from (
          select
            extract(isodow from o.created_at at time zone 'Europe/Belgrade')::int as dow,
            extract(hour from o.created_at at time zone 'Europe/Belgrade')::int as hour,
            count(*)::int as n
          from o
          group by 1, 2
        ) t
      ), '[]'::json) as heatmap
  `
  return rows[0]
}

interface OperationsRow {
  nova: number
  u_pripremi: number
  spakovana: number
  spakovana_kurir: number
  spakovana_preuzimanje: number
  poslata: number
  today_orders: number
  today_revenue: number
  cod_open: number
  cod_overdue: number
  cod_overdue_count: number
  shipment_problems: number
  claims_open: number
  claims_late: number
  price_reviews: number
  product_requests: number
  nova_stale: number
  nova_stale_since: Date | null
  packed_stale: number
  packed_stale_since: Date | null
  all_orders: number
  recent: unknown
}

/** Trenutno stanje: porudžbine u obradi, današnji dan, porudžbine koje predugo čekaju, poslednjih 8. */
async function queryOperations(sql: ShopDb): Promise<OperationsRow | undefined> {
  const rows = await sql<OperationsRow[]>`
    with t as (
      select ((now() at time zone 'Europe/Belgrade')::date)::timestamp at time zone 'Europe/Belgrade' as today_start,
             now() - make_interval(days => (select cod_due_days from shop.shipping_settings where id)) as cod_limit
    )
    select
      (count(*) filter (where o.status = 'nova'))::int as nova,
      (count(*) filter (where o.status = 'u_pripremi'))::int as u_pripremi,
      (count(*) filter (where o.status = 'spakovana'))::int as spakovana,
      (count(*) filter (where o.status = 'spakovana' and o.delivery_method = 'kurir'))::int as spakovana_kurir,
      (count(*) filter (where o.status = 'spakovana' and o.delivery_method = 'preuzimanje'))::int as spakovana_preuzimanje,
      (count(*) filter (where o.status = 'poslata'))::int as poslata,
      (count(*) filter (where o.created_at >= t.today_start and o.status not in ('otkazana', 'vracena')))::int as today_orders,
      coalesce(sum(o.subtotal) filter (where o.created_at >= t.today_start and o.status not in ('otkazana', 'vracena')), 0)::float8 as today_revenue,
      coalesce(sum(o.total) filter (where o.status = 'isporucena' and o.payment_method = 'pouzece' and o.cod_paid_at is null), 0)::float8 as cod_open,
      coalesce(sum(o.total) filter (
        where o.status = 'isporucena' and o.payment_method = 'pouzece' and o.cod_paid_at is null and o.delivered_at < t.cod_limit
      ), 0)::float8 as cod_overdue,
      (count(*) filter (
        where o.status = 'isporucena' and o.payment_method = 'pouzece' and o.cod_paid_at is null and o.delivered_at < t.cod_limit
      ))::int as cod_overdue_count,
      (select count(*) from shop.shipments s join shop.orders so on so.id = s.order_id
        where so.status in ('spakovana', 'poslata') and (s.state in ('failed', 'review') or (s.returned and so.status = 'poslata')))::int as shipment_problems,
      (select count(*) from shop.claims where status in ('otvorena', 'odgovoreno'))::int as claims_open,
      (select count(*) from shop.claims
        where (status = 'otvorena' and received_at < now() - interval '8 days')
           or (status = 'odgovoreno' and received_at < now() - interval '15 days'))::int as claims_late,
      (select count(*) from shop.price_reviews r join shop.products p on p.id = r.product_id
        where r.dismissed_at is null and r.pos_price <> p.price)::int as price_reviews,
      (select count(distinct product_id) from shop.product_requests where handled_at is null)::int as product_requests,
      (count(*) filter (where o.status = 'nova' and o.created_at < now() - interval '30 minutes'))::int as nova_stale,
      min(o.created_at) filter (where o.status = 'nova' and o.created_at < now() - interval '30 minutes') as nova_stale_since,
      (count(*) filter (
        where o.status = 'spakovana' and o.delivery_method = 'kurir'
          and coalesce(o.packed_at, o.updated_at) < now() - interval '24 hours'
      ))::int as packed_stale,
      min(coalesce(o.packed_at, o.updated_at)) filter (
        where o.status = 'spakovana' and o.delivery_method = 'kurir'
          and coalesce(o.packed_at, o.updated_at) < now() - interval '24 hours'
      ) as packed_stale_since,
      count(o.id)::int as all_orders,
      coalesce((
        select json_agg(r order by r.created_at desc, r.code desc)
        from (
          select x.code, x.status, x.delivery_method, x.first_name, x.last_name, x.city, x.total,
                 x.item_count, x.has_weighted, x.created_at
          from shop.orders x
          order by x.created_at desc, x.code desc
          limit 8
        ) r
      ), '[]'::json) as recent
    from t
    left join shop.orders o on true
  `
  return rows[0]
}

interface CatalogRow {
  price_capture_at: Date | null
  price_capture_fresh: boolean | null
  active_offers: number
  active_products: number
  inactive_products: number
  active_without_photo: number
  featured: number
  pickup_only: number
  out_of_stock: number
  active_categories: number
  categories_with_products: number
  workers: number
  workers_pending: number
}

/** Brojevi kataloga i tima za "Spremnost prodavnice" i stanje pred lansiranje. */
async function queryCatalog(sql: ShopDb): Promise<CatalogRow | undefined> {
  const rows = await sql<CatalogRow[]>`
    select
      (select last_capture_at from shop.pezar_price_sync where singleton) as price_capture_at,
      (select last_capture_at between now() - interval '150 minutes' and now() + interval '1 minute'
        from shop.pezar_price_sync where singleton) as price_capture_fresh,
      (select count(*) from shop.products p left join shop.categories c on c.id = p.category_id
        where p.active and (c.id is null or c.active) and p.stock_status <> 'nema'
          and (p.promotion_price < p.price or p.compare_at_price > p.price))::int as active_offers,
      (select count(*) from shop.products p where p.active)::int as active_products,
      (select count(*) from shop.products p where not p.active)::int as inactive_products,
      (select count(*) from shop.products p where p.active and p.image_id is null)::int as active_without_photo,
      (select count(*) from shop.products p where p.active and p.featured)::int as featured,
      (select count(*) from shop.products p where p.active and p.pickup_only)::int as pickup_only,
      (select count(*) from shop.products p where p.active and p.stock_status = 'nema')::int as out_of_stock,
      (select count(*) from shop.categories c where c.active)::int as active_categories,
      (select count(*) from shop.categories c
        where c.active and exists (select 1 from shop.products p where p.category_id = c.id and p.active))::int as categories_with_products,
      (select count(*) from shop.staff s where s.active and s.role = 'worker')::int as workers,
      (select count(*) from shop.staff s where s.active and s.role = 'worker' and s.must_change_password)::int as workers_pending
  `
  return rows[0]
}

// ---------------------------------------------------------------- sklapanje odgovora

function buildSeries(value: unknown): StatsSeriesPoint[] {
  return jsonArray(value).map((row) => ({
    key: String(row.key),
    revenue: money(row.revenue),
    orders: num(row.orders),
    items: qty(row.items),
    customers: num(row.customers),
    prevRevenue: money(row.prev_revenue),
    prevOrders: num(row.prev_orders),
  }))
}

function buildHeatmap(value: unknown): number[][] {
  const grid: number[][] = []
  for (let day = 0; day < 7; day++) {
    const row: number[] = []
    for (let hour = 0; hour < 24; hour++) row.push(0)
    grid.push(row)
  }
  for (const cell of jsonArray(value)) {
    const day = num(cell.dow) - 1
    const hour = num(cell.hour)
    if (day >= 0 && day < 7 && hour >= 0 && hour < 24) grid[day][hour] = num(cell.n)
  }
  return grid
}

function toTopProduct(row: TopProductRow): TopProduct {
  return {
    key: String(row.key),
    productId: row.product_id === null || row.product_id === undefined ? null : num(row.product_id),
    name: String(row.name || 'Proizvod'),
    slug: textOrNull(row.slug),
    imageId: textOrNull(row.image_id),
    categoryIcon: textOrNull(row.category_icon),
    categoryTone: toTone(row.category_tone),
    unit: row.unit === 'kg' ? 'kg' : 'kom',
    revenue: money(row.revenue),
    units: qty(row.units),
    weightKg: qty(row.weight_kg),
    orders: num(row.orders),
  }
}

function buildDelivery(value: unknown): DeliverySplit {
  const split: DeliverySplit = { kurir: { orders: 0, revenue: 0 }, preuzimanje: { orders: 0, revenue: 0 } }
  for (const row of jsonArray(value)) {
    const target = row.method === 'kurir' ? split.kurir : row.method === 'preuzimanje' ? split.preuzimanje : null
    if (!target) continue
    target.orders = num(row.orders)
    target.revenue = money(row.revenue)
  }
  return split
}

function buildRecent(value: unknown): RecentOrder[] {
  const out: RecentOrder[] = []
  for (const row of jsonArray(value)) {
    const createdAt = toIso(row.created_at)
    if (!createdAt) continue
    out.push({
      code: num(row.code),
      status: toStatus(row.status),
      deliveryMethod: row.delivery_method === 'preuzimanje' ? 'preuzimanje' : 'kurir',
      customer: shortName(row.first_name, row.last_name),
      city: textOrNull(row.city),
      total: money(row.total),
      itemCount: num(row.item_count),
      hasWeighted: row.has_weighted === true,
      createdAt,
    })
  }
  return out
}

/** Sve za Pregled u jednom objektu. Upiti idu paralelno (pool ih reda po potrebi). */
export async function getAdminStats(period: StatsPeriod, db: ShopDb = getSql()): Promise<AdminStats> {
  const [totals, products, breakdowns, ops, catalogRow, publicSettings] = await Promise.all([
    queryTotals(db, period),
    queryTopProducts(db, period),
    queryBreakdowns(db, period),
    queryOperations(db),
    queryCatalog(db),
    readSettings(db),
  ])

  const ordersCur = totals ? num(totals.orders_cur) : 0
  const ordersPrev = totals ? num(totals.orders_prev) : 0
  const revenueCur = totals ? money(totals.revenue_cur) : 0
  const revenuePrev = totals ? money(totals.revenue_prev) : 0
  const customersCur = totals ? num(totals.customers_cur) : 0
  const customersNew = totals ? Math.min(customersCur, num(totals.customers_new)) : 0
  const aovCur = ordersCur > 0 ? money(revenueCur / ordersCur) : null
  const aovPrev = ordersPrev > 0 ? money(revenuePrev / ordersPrev) : null

  const kpis: StatsKpis = {
    revenue: kpi(revenueCur, revenuePrev),
    orders: kpi(ordersCur, ordersPrev),
    aov: kpi(aovCur, aovPrev),
    items: kpi(totals ? qty(totals.items_cur) : 0, totals ? qty(totals.items_prev) : 0),
    customers: {
      ...kpi(customersCur, totals ? num(totals.customers_prev) : 0),
      newCount: customersNew,
      returningCount: Math.max(0, customersCur - customersNew),
    },
  }

  const byRevenue = products
    .filter((row) => num(row.rev_rank) <= 8 && num(row.revenue) > 0)
    .sort((a, b) => num(a.rev_rank) - num(b.rev_rank))
    .map(toTopProduct)
  const byQuantity = products
    .filter((row) => num(row.qty_rank) <= 8 && num(row.units) > 0)
    .sort((a, b) => num(a.qty_rank) - num(b.qty_rank))
    .map(toTopProduct)

  const topCategories: TopCategory[] = jsonArray(breakdowns ? breakdowns.categories : null).map((row) => ({
    categoryId: row.category_id === null || row.category_id === undefined ? null : num(row.category_id),
    name: String(row.name || 'Bez kategorije'),
    icon: textOrNull(row.icon),
    tone: toTone(row.tone),
    revenue: money(row.revenue),
    orders: num(row.orders),
  }))
  const topCities: TopCity[] = jsonArray(breakdowns ? breakdowns.cities : null)
    .map((row) => ({ city: String(row.city || '').trim(), orders: num(row.orders), revenue: money(row.revenue) }))
    .filter((row) => row.city !== '')

  const settings: StatsSettings = {
    storeOpen: publicSettings.storeOpen,
    closedReason: publicSettings.closedReason,
    closedMessage: textOrNull(publicSettings.closedMessage),
    announcement: textOrNull(publicSettings.announcement),
    courierEnabled: publicSettings.courierEnabled,
    pickupEnabled: publicSettings.pickupEnabled,
    deliveryFee: publicSettings.deliveryFee === null ? null : money(publicSettings.deliveryFee),
    freeDeliveryOver: publicSettings.freeDeliveryOver === null ? null : money(publicSettings.freeDeliveryOver),
    courierName: publicSettings.courierName,
    hasPib: Boolean(textOrNull(publicSettings.sellerPib)),
    hasMb: Boolean(textOrNull(publicSettings.sellerMb)),
  }

  const activeProducts = catalogRow ? num(catalogRow.active_products) : 0
  const activeWithoutPhoto = catalogRow ? num(catalogRow.active_without_photo) : 0
  const catalog: CatalogStats = {
    priceCaptureAt: catalogRow?.price_capture_at ? new Date(catalogRow.price_capture_at).toISOString() : null,
    priceCaptureFresh: catalogRow?.price_capture_fresh === true,
    activeOffers: catalogRow ? num(catalogRow.active_offers) : 0,
    activeProducts,
    inactiveProducts: catalogRow ? num(catalogRow.inactive_products) : 0,
    activeWithPhoto: Math.max(0, activeProducts - activeWithoutPhoto),
    activeWithoutPhoto,
    featured: catalogRow ? num(catalogRow.featured) : 0,
    pickupOnly: catalogRow ? num(catalogRow.pickup_only) : 0,
    outOfStock: catalogRow ? num(catalogRow.out_of_stock) : 0,
    activeCategories: catalogRow ? num(catalogRow.active_categories) : 0,
    categoriesWithProducts: catalogRow ? num(catalogRow.categories_with_products) : 0,
  }
  const team: TeamStats = {
    workers: catalogRow ? num(catalogRow.workers) : 0,
    workersPendingFirstLogin: catalogRow ? num(catalogRow.workers_pending) : 0,
  }

  const readinessItems: ReadinessItem[] = [
    { key: 'store_open', done: settings.storeOpen, optional: false },
    { key: 'seller_ids', done: settings.hasPib && settings.hasMb, optional: false },
    { key: 'delivery', done: settings.courierEnabled || settings.pickupEnabled, optional: false },
    { key: 'photos', done: activeProducts > 0 && activeWithoutPhoto === 0, optional: false },
    { key: 'workers', done: team.workers > 0, optional: false },
    { key: 'announcement', done: settings.announcement !== null, optional: true },
  ]
  const required = readinessItems.filter((item) => !item.optional)
  const readyCount = required.filter((item) => item.done).length
  const readiness: Readiness = {
    items: readinessItems,
    done: readyCount,
    total: required.length,
    percent: required.length ? Math.round((readyCount / required.length) * 100) : 0,
  }

  const alerts: StatsAlert[] = []
  if (ops && num(ops.nova_stale) > 0) {
    alerts.push({ kind: 'nova_waiting', count: num(ops.nova_stale), since: toIso(ops.nova_stale_since) })
  }
  if (ops && num(ops.packed_stale) > 0) {
    alerts.push({ kind: 'packed_waiting', count: num(ops.packed_stale), since: toIso(ops.packed_stale_since) })
  }
  if (!settings.storeOpen) alerts.push({ kind: 'store_closed', count: 1, since: null })
  if (!settings.courierEnabled && !settings.pickupEnabled) {
    alerts.push({ kind: 'no_delivery_method', count: 1, since: null })
  }
  if (!settings.hasPib || !settings.hasMb) alerts.push({ kind: 'seller_ids_missing', count: 1, since: null })

  return {
    period,
    bucket: period === '12m' ? 'month' : 'day',
    generatedAt: new Date().toISOString(),
    timeZone: STATS_TIME_ZONE,
    range: {
      from: totals ? String(totals.range_from) : '',
      to: totals ? String(totals.range_to) : '',
      previousFrom: totals ? String(totals.prev_from) : '',
      previousTo: totals ? String(totals.prev_to) : '',
    },
    kpis,
    cancelled: {
      cancelled: totals ? num(totals.cancelled_cur) : 0,
      returned: totals ? num(totals.returned_cur) : 0,
    },
    delivered: totals ? money(totals.delivered_cur) : 0,
    series: buildSeries(totals ? totals.series : null),
    pipeline: {
      nova: ops ? num(ops.nova) : 0,
      u_pripremi: ops ? num(ops.u_pripremi) : 0,
      spakovana: ops ? num(ops.spakovana) : 0,
      poslata: ops ? num(ops.poslata) : 0,
    },
    today: {
      orders: ops ? num(ops.today_orders) : 0,
      revenue: ops ? money(ops.today_revenue) : 0,
      nova: ops ? num(ops.nova) : 0,
      uPripremi: ops ? num(ops.u_pripremi) : 0,
      spakovanaKurir: ops ? num(ops.spakovana_kurir) : 0,
      spakovanaPreuzimanje: ops ? num(ops.spakovana_preuzimanje) : 0,
      naPutu: ops ? num(ops.poslata) : 0,
    },
    owner: {
      codOpen: ops ? Math.round(num(ops.cod_open)) : 0,
      codOverdue: ops ? Math.round(num(ops.cod_overdue)) : 0,
      codOverdueCount: ops ? num(ops.cod_overdue_count) : 0,
      shipmentProblems: ops ? num(ops.shipment_problems) : 0,
      claimsOpen: ops ? num(ops.claims_open) : 0,
      claimsLate: ops ? num(ops.claims_late) : 0,
      priceReviews: ops ? num(ops.price_reviews) : 0,
      productRequests: ops ? num(ops.product_requests) : 0,
    },
    heatmap: buildHeatmap(breakdowns ? breakdowns.heatmap : null),
    topProducts: { byRevenue, byQuantity },
    topCategories,
    topCities,
    delivery: buildDelivery(breakdowns ? breakdowns.delivery : null),
    recentOrders: buildRecent(ops ? ops.recent : null),
    alerts,
    catalog,
    team,
    settings,
    readiness,
    allTimeOrders: ops ? num(ops.all_orders) : 0,
  }
}
