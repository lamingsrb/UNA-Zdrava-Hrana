// Pomoć osoblju dok pakuje ili prima porudžbinu telefonom: pretraga artikala i poznati kupci (samo server).
import { getSql, type ShopDb } from './db'
import { effectivePrice } from './price-sql'
import { likePattern, searchTokens } from './search'
import type { CategoryTone, DeliveryMethod, KnownCustomer, StaffProduct, StockStatus, Unit } from './types'

interface StaffProductRow {
  id: number
  name: string
  pos_name: string | null
  sku: string
  barcode: string | null
  unit: Unit
  price: number
  min_qty: number
  qty_step: number
  stock_status: StockStatus
  pos_stock: number | null
  pickup_only: boolean
  image_id: string | null
  brand: string | null
  category_tone: string | null
  category_icon: string | null
}

const LIMIT = 24

function columns(sql: ShopDb) {
  return sql`
    p.id, p.name, p.pos_name, p.sku, p.barcode, p.unit, ${effectivePrice(sql)} as price, p.min_qty, p.qty_step, p.stock_status, p.pos_stock,
    p.pickup_only, p.image_id, p.brand, c.tone as category_tone, c.icon as category_icon
  `
}

function toStaffProduct(r: StaffProductRow): StaffProduct {
  return {
    id: r.id,
    name: r.name,
    posName: r.pos_name,
    sku: r.sku,
    barcode: r.barcode,
    unit: r.unit,
    price: Number(r.price),
    minQty: Number(r.min_qty),
    qtyStep: Number(r.qty_step),
    stockStatus: r.stock_status,
    posStock: r.pos_stock === null ? null : Number(r.pos_stock),
    pickupOnly: r.pickup_only,
    imageId: r.image_id,
    brand: r.brand,
    categoryTone: r.category_tone as CategoryTone | null,
    categoryIcon: r.category_icon,
  }
}

/** Skeniran barkod ili šifra daju tačan artikal; inače se traže sve upisane reči. */
export async function searchStaffProducts(query: string): Promise<StaffProduct[]> {
  const sql = getSql()
  const code = query.replace(/\s+/g, '')
  if (/^\d{4,14}$/.test(code)) {
    const exact = await sql<StaffProductRow[]>`
      select ${columns(sql)} from shop.products p left join shop.categories c on c.id = p.category_id
      where p.active and (c.id is null or c.active) and (p.barcode = ${code} or p.sku = ${code})
      order by p.popularity desc limit 5
    `
    if (exact.length) return exact.map(toStaffProduct)
  }
  const tokens = searchTokens(query)
  if (!tokens.length || (tokens.length === 1 && tokens[0].length < 2)) return []
  let where = sql`p.active and (c.id is null or c.active)`
  tokens.forEach((token) => {
    where = sql`${where} and p.search_text like ${likePattern(token)}`
  })
  const first = tokens[0].replace(/[\\%_]/g, '')
  const rows = await sql<StaffProductRow[]>`
    select ${columns(sql)} from shop.products p left join shop.categories c on c.id = p.category_id
    where ${where}
    order by (p.stock_status = 'nema'), (p.search_text like ${`${first}%`}) desc, p.popularity desc, p.id
    limit ${LIMIT}
  `
  return rows.map(toStaffProduct)
}

/** Predlozi za zamenu: ista kategorija i jedinica, na stanju, najsličniji naziv pa najbliža cena. */
export async function similarStaffProducts(productId: number): Promise<StaffProduct[]> {
  const sql = getSql()
  const rows = await sql<StaffProductRow[]>`
    select ${columns(sql)}
    from shop.products w
    join shop.products p on p.category_id = w.category_id and p.unit = w.unit and p.id <> w.id
    left join shop.categories c on c.id = p.category_id
    where w.id = ${productId} and p.active and c.active and p.stock_status <> 'nema'
    order by shop.similarity(p.name, w.name) desc, abs(p.price - w.price), p.id
    limit 8
  `
  return rows.map(toStaffProduct)
}

/** Ime i adresa iz poslednje porudžbine sa istog telefona, da se ne diktiraju ponovo. */
export async function findKnownCustomer(phone: string): Promise<KnownCustomer | null> {
  const rows = await getSql()<
    {
      code: number
      first_name: string
      last_name: string
      phone2: string | null
      street: string | null
      house_number: string | null
      address_extra: string | null
      city: string | null
      postal_code: string | null
      delivery_method: DeliveryMethod
      delivered: number
      returned: number
      cancelled: number
      open: number
    }[]
  >`
    with mine as (
      select * from shop.orders where phone = ${phone} and anonymized_at is null
    ), address as (
      select street, house_number, address_extra, city, postal_code from mine
      where delivery_method = 'kurir' and street is not null order by created_at desc limit 1
    )
    select m.code, m.first_name, m.last_name, m.phone2, m.delivery_method,
           a.street, a.house_number, a.address_extra, a.city, a.postal_code,
           (select count(*) filter (where status = 'isporucena')::int from mine) as delivered,
           (select count(*) filter (where status = 'vracena')::int from mine) as returned,
           (select count(*) filter (where status = 'otkazana')::int from mine) as cancelled,
           (select count(*) filter (where status in ('nova', 'u_pripremi', 'spakovana', 'poslata'))::int from mine) as open
    from mine m left join address a on true
    order by m.created_at desc limit 1
  `
  const r = rows[0]
  if (!r) return null
  return {
    firstName: r.first_name,
    lastName: r.last_name,
    phone2: r.phone2,
    street: r.street,
    houseNumber: r.house_number,
    addressExtra: r.address_extra,
    city: r.city,
    postalCode: r.postal_code,
    deliveryMethod: r.delivery_method,
    lastCode: r.code,
    history: { delivered: r.delivered, returned: r.returned, cancelled: r.cancelled, open: r.open },
  }
}
