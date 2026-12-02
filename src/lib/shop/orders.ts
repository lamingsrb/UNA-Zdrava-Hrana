// Porudžbine (samo server): kreiranje iz korpe, praćenje za kupca i rad u Pultu / Kontrolnoj tabli.
// Cene i dostupnost se UVEK računaju ovde iz baze — klijent šalje samo ID i količinu.
import { advisoryLock, getSql, iso, isoRequired, withTransaction, type ShopDb, type ShopTx } from './db'
import { ERROR_MESSAGES, ShopError } from './errors'
import { sha256Hex, trackingToken, verifyTrackingToken } from './crypto'
import { courierDisplayName, formatQty, parseOrderCode, roundMoney, roundQty } from './format'
import { effectivePrice } from './price-sql'
import { ORDER_STATUSES, canTransition, isBackward } from './order-status'
import { readSettings } from './catalog'
import { likePattern } from './search'
import type { OrderInput, StaffOrderAction } from './validation'
import type {
  DeliveryMethod,
  ItemStatus,
  OrderEventView,
  OrderItemView,
  OrderStatus,
  PaymentMethod,
  PublicOrderView,
  StaffOrderCounts,
  StaffOrderDetail,
  StaffOrderListItem,
  StaffUser,
  Unit,
} from './types'

// ---------- redovi iz baze ----------

interface OrderRow {
  id: string
  code: number
  status: OrderStatus
  customer_id: string | null
  first_name: string
  last_name: string
  email: string | null
  phone: string
  delivery_method: DeliveryMethod
  address: string | null
  city: string | null
  postal_code: string | null
  note: string | null
  payment_method: PaymentMethod
  original_subtotal: number
  subtotal: number
  delivery_fee: number | null
  total: number
  item_count: number
  has_weighted: boolean
  courier_name: string | null
  tracking_number: string | null
  assigned_to: string | null
  internal_note: string | null
  cancel_reason: string | null
  created_at: Date
  updated_at: Date
  confirmed_at: Date | null
  packed_at: Date | null
  shipped_at: Date | null
  delivered_at: Date | null
  returned_at: Date | null
  cancelled_at: Date | null
}

interface StaffOrderRow extends OrderRow {
  assigned_to_name: string | null
  picked_count: number
  missing_count: number
}

interface ItemRow {
  id: string
  product_id: number | null
  position: number
  sku: string
  barcode: string | null
  name: string
  pos_name: string | null
  unit: Unit
  unit_price: number
  quantity: number
  packed_quantity: number | null
  line_total: number
  status: ItemStatus
  picked: boolean
  picked_at: Date | null
  image_id: string | null
}

interface EventRow {
  id: number
  kind: string
  from_status: OrderStatus | null
  to_status: OrderStatus | null
  message: string | null
  actor_type: 'customer' | 'staff' | 'system'
  actor_name: string | null
  created_at: Date
}

function orderColumns(sql: ShopDb) {
  return sql`
    o.id, o.code, o.status, o.customer_id, o.first_name, o.last_name, o.email, o.phone, o.delivery_method,
    o.address, o.city, o.postal_code, o.note, o.payment_method, o.original_subtotal, o.subtotal,
    o.delivery_fee, o.total, o.item_count, o.has_weighted, o.courier_name, o.tracking_number,
    o.assigned_to, o.internal_note, o.cancel_reason, o.created_at, o.updated_at, o.confirmed_at,
    o.packed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at
  `
}

function staffColumns(sql: ShopDb) {
  return sql`
    ${orderColumns(sql)},
    s.display_name as assigned_to_name,
    (select count(*)::int from shop.order_items i where i.order_id = o.id and i.status = 'ok' and i.picked) as picked_count,
    (select count(*)::int from shop.order_items i where i.order_id = o.id and i.status = 'nedostaje') as missing_count
  `
}

async function loadItems(db: ShopDb, orderId: string): Promise<ItemRow[]> {
  return db<ItemRow[]>`
    select i.id, i.product_id, i.position, i.sku, i.barcode, i.name, i.pos_name, i.unit, i.unit_price,
           i.quantity, i.packed_quantity, i.line_total, i.status, i.picked, i.picked_at, p.image_id
    from shop.order_items i
    left join shop.products p on p.id = i.product_id
    where i.order_id = ${orderId}
    order by i.position, i.id
  `
}

function rowToItem(row: ItemRow): OrderItemView {
  return {
    id: row.id,
    productId: row.product_id,
    position: row.position,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    posName: row.pos_name,
    unit: row.unit,
    unitPrice: Number(row.unit_price),
    quantity: Number(row.quantity),
    packedQuantity: row.packed_quantity === null ? null : Number(row.packed_quantity),
    lineTotal: Number(row.line_total),
    status: row.status,
    picked: row.picked,
    pickedAt: iso(row.picked_at),
    imageId: row.image_id,
  }
}

function rowToEvent(row: EventRow): OrderEventView {
  return {
    id: Number(row.id),
    kind: row.kind,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    message: row.message,
    actorType: row.actor_type,
    actorName: row.actor_name,
    createdAt: isoRequired(row.created_at),
  }
}

function rowToListItem(row: StaffOrderRow): StaffOrderListItem {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    deliveryMethod: row.delivery_method,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    city: row.city,
    total: Number(row.total),
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    itemCount: row.item_count,
    pickedCount: row.picked_count,
    missingCount: row.missing_count,
    hasWeighted: row.has_weighted,
    note: row.note,
    assignedToName: row.assigned_to_name,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  }
}

// ---------- kreiranje porudžbine ----------

export interface CreateOrderResult {
  code: number
  /** token za link praćenja: /prodavnica/porudzbina/{code}?t={token} */
  token: string
  total: number
  status: OrderStatus
  /** true = isti zahtev je već obrađen (ponovljen klik / mreža) */
  idempotent: boolean
}

/** Otisak sadržaja zahteva — isti idempotencyKey sa drugim sadržajem je greška. */
export function requestHash(input: OrderInput): string {
  const c = input.customer
  const items = input.items
    .map((i) => [i.productId, roundQty(i.quantity)])
    .sort((a, b) => a[0] - b[0])
  return sha256Hex(
    JSON.stringify({
      d: input.deliveryMethod,
      c: [c.firstName, c.lastName, c.email, c.phone, c.address, c.city, c.postalCode, c.note],
      i: items,
    }),
  )
}

interface OrderProductRow {
  id: number
  sku: string
  barcode: string | null
  name: string
  pos_name: string | null
  unit: Unit
  price: number
  min_qty: number
  max_per_order: number
  stock_status: string
  pickup_only: boolean
}

function isMultipleOf(value: number, step: number): boolean {
  const ratio = value / step
  return Math.abs(ratio - Math.round(ratio)) < 1e-6
}

/**
 * Već napravljena porudžbina za isti idempotencyKey i isti sadržaj (ponovljen zahtev posle loše mreže),
 * ili null. Ruta je proverava pre ograničenja broja porudžbina, da ponovljen zahtev ne troši kvotu.
 */
export async function findRepeatedOrder(input: OrderInput): Promise<CreateOrderResult | null> {
  const rows = await getSql()<{ id: string; code: number; status: OrderStatus; total: number; request_hash: string | null }[]>`
    select id, code, status, total, request_hash from shop.orders where request_key = ${input.idempotencyKey}
  `
  const row = rows[0]
  if (!row || row.request_hash !== requestHash(input)) return null
  return { code: row.code, token: trackingToken(row.id), total: Number(row.total), status: row.status, idempotent: true }
}

/**
 * Pravi porudžbinu u jednoj transakciji. Ruta pre poziva radi enforceRateLimit('order', ipHash, LIMITS.order).
 * Greške: STORE_CLOSED, DELIVERY_UNAVAILABLE, INVALID_CART {productIds|reason}, OUT_OF_STOCK {productIds},
 * PICKUP_ONLY_ITEMS {productIds}, PRICE_CHANGED {subtotal}, MIN_ORDER {minOrder}, IDEMPOTENCY_CONFLICT.
 */
export async function createOrder(
  input: OrderInput,
  ctx: { customerId: string | null; ipHash: string },
): Promise<CreateOrderResult> {
  const hash = requestHash(input)
  return withTransaction(async (tx) => {
    await advisoryLock(tx, `order:${input.idempotencyKey}`)

    const existing = await tx<{ id: string; code: number; status: OrderStatus; total: number; request_hash: string | null }[]>`
      select id, code, status, total, request_hash from shop.orders where request_key = ${input.idempotencyKey}
    `
    if (existing[0]) {
      if (existing[0].request_hash !== hash) {
        throw new ShopError('IDEMPOTENCY_CONFLICT', 409, ERROR_MESSAGES.IDEMPOTENCY_CONFLICT)
      }
      return {
        code: existing[0].code,
        token: trackingToken(existing[0].id),
        total: Number(existing[0].total),
        status: existing[0].status,
        idempotent: true,
      }
    }

    const settings = await readSettings(tx)
    if (!settings.storeOpen) {
      throw new ShopError('STORE_CLOSED', 409, settings.closedMessage || ERROR_MESSAGES.STORE_CLOSED)
    }
    const method = input.deliveryMethod
    const pickup = method === 'preuzimanje'
    if ((pickup && !settings.pickupEnabled) || (!pickup && !settings.courierEnabled)) {
      throw new ShopError('DELIVERY_UNAVAILABLE', 409, ERROR_MESSAGES.DELIVERY_UNAVAILABLE)
    }

    const ids: number[] = []
    for (let i = 0; i < input.items.length; i++) {
      const id = input.items[i].productId
      if (ids.indexOf(id) >= 0) {
        throw new ShopError('INVALID_CART', 400, 'Isti artikal se ponavlja u korpi. Osvežite stranicu.', {
          reason: 'duplicate',
          productIds: [id],
        })
      }
      ids.push(id)
    }

    const products = await tx<OrderProductRow[]>`
      select p.id, p.sku, p.barcode, p.name, p.pos_name, p.unit, ${effectivePrice(tx)} as price, p.min_qty, p.max_per_order,
             p.stock_status, p.pickup_only
      from shop.products p
      where p.id in ${tx(ids)}
        and p.active
        and (p.category_id is null or exists (
          select 1 from shop.categories c where c.id = p.category_id and c.active
        ))
    `
    const byId: Record<number, OrderProductRow> = {}
    products.forEach((p) => {
      byId[p.id] = p
    })

    const unavailable = ids.filter((id) => !byId[id])
    if (unavailable.length) {
      throw new ShopError('INVALID_CART', 409, ERROR_MESSAGES.INVALID_CART, { productIds: unavailable })
    }
    const soldOut = ids.filter((id) => byId[id].stock_status === 'nema')
    if (soldOut.length) {
      throw new ShopError('OUT_OF_STOCK', 409, ERROR_MESSAGES.OUT_OF_STOCK, { productIds: soldOut })
    }

    const lines: { product: OrderProductRow; quantity: number; lineTotal: number }[] = []
    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i]
      const p = byId[item.productId]
      const quantity = roundQty(item.quantity)
      const min = p.unit === 'kom' ? Math.max(1, Math.ceil(Number(p.min_qty) - 1e-9)) : Number(p.min_qty)
      const max = Number(p.max_per_order)
      // kg: dozvoljeno svakih 10 g (100 g, 250 g, 0,5 kg…); kom: cele komade
      const stepOk = p.unit === 'kom' ? Number.isInteger(quantity) : isMultipleOf(quantity, 0.01)
      if (!stepOk || quantity < min - 1e-9 || quantity > max + 1e-9) {
        throw new ShopError(
          'INVALID_CART',
          400,
          `Količina za „${p.name}" nije ispravna (od ${formatQty(min, p.unit)} do ${formatQty(max, p.unit)}).`,
          { reason: 'quantity', productIds: [p.id], min, max },
        )
      }
      lines.push({ product: p, quantity, lineTotal: roundMoney(Number(p.price) * quantity) })
    }

    if (!pickup) {
      const pickupOnly = ids.filter((id) => byId[id].pickup_only)
      if (pickupOnly.length) {
        throw new ShopError('PICKUP_ONLY_ITEMS', 409, ERROR_MESSAGES.PICKUP_ONLY_ITEMS, { productIds: pickupOnly })
      }
    }

    let subtotal = 0
    let hasWeighted = false
    lines.forEach((l) => {
      subtotal += l.lineTotal
      if (l.product.unit === 'kg') hasWeighted = true
    })
    subtotal = roundMoney(subtotal)

    if (input.expectedSubtotal !== undefined && Math.abs(input.expectedSubtotal - subtotal) > 0.01) {
      throw new ShopError('PRICE_CHANGED', 409, ERROR_MESSAGES.PRICE_CHANGED, { subtotal })
    }
    if (subtotal < settings.minOrder) {
      throw new ShopError(
        'MIN_ORDER',
        409,
        `Minimalan iznos porudžbine je ${settings.minOrder.toLocaleString('sr-Latn-RS')} RSD.`,
        { minOrder: settings.minOrder },
      )
    }

    // null = dostava po cenovniku kurirske službe (plaća se kuriru)
    let deliveryFee: number | null
    if (pickup) deliveryFee = 0
    else if (settings.freeDeliveryOver !== null && subtotal >= settings.freeDeliveryOver) deliveryFee = 0
    else deliveryFee = settings.deliveryFee
    const total = roundMoney(subtotal + (deliveryFee === null ? 0 : deliveryFee))
    // kasa šalje i ukupno sa dostavom: promena cene dostave posle obračuna ne sme da prođe neprimećeno
    if (input.expectedTotal !== undefined && Math.abs(input.expectedTotal - total) > 0.01) {
      throw new ShopError('PRICE_CHANGED', 409, ERROR_MESSAGES.PRICE_CHANGED, { subtotal, total })
    }

    const c = input.customer
    const inserted = await tx<{ id: string; code: number }[]>`
      insert into shop.orders (
        customer_id, first_name, last_name, email, phone, delivery_method, address, city, postal_code, note,
        payment_method, original_subtotal, subtotal, delivery_fee, total, item_count, has_weighted,
        terms_version, terms_accepted_at, request_key, request_hash, courier_name, ip_hash
      ) values (
        ${ctx.customerId}, ${c.firstName}, ${c.lastName}, ${c.email}, ${c.phone}, ${method},
        ${pickup ? null : c.address}, ${pickup ? null : c.city}, ${pickup ? null : c.postalCode}, ${c.note},
        ${pickup ? 'u_radnji' : 'pouzece'}, ${subtotal}, ${subtotal}, ${deliveryFee}, ${total}, ${lines.length},
        ${hasWeighted}, ${settings.termsVersion}, now(), ${input.idempotencyKey}, ${hash},
        ${pickup ? null : courierDisplayName(settings.courierName)}, ${ctx.ipHash}
      )
      returning id, code
    `
    const order = inserted[0]

    const itemRows = lines.map((l, index) => ({
      order_id: order.id,
      product_id: l.product.id,
      position: index + 1,
      sku: l.product.sku,
      barcode: l.product.barcode,
      name: l.product.name,
      pos_name: l.product.pos_name,
      unit: l.product.unit,
      unit_price: Number(l.product.price),
      quantity: l.quantity,
      line_total: l.lineTotal,
    }))
    await tx`
      insert into shop.order_items ${tx(
        itemRows,
        'order_id',
        'product_id',
        'position',
        'sku',
        'barcode',
        'name',
        'pos_name',
        'unit',
        'unit_price',
        'quantity',
        'line_total',
      )}
    `
    await tx`
      insert into shop.order_events (order_id, kind, from_status, to_status, message, actor_type, actor_id, actor_name)
      values (${order.id}, 'created', null, 'nova', null, 'customer', ${ctx.customerId}, ${`${c.firstName} ${c.lastName}`})
    `

    return { code: order.code, token: trackingToken(order.id), total, status: 'nova' as OrderStatus, idempotent: false }
  })
}

// ---------- kupac: praćenje i istorija ----------

export async function getPublicOrder(code: number, token: string | null | undefined): Promise<PublicOrderView> {
  const sql = getSql()
  const rows = await sql<OrderRow[]>`select ${orderColumns(sql)} from shop.orders o where o.code = ${code}`
  const row = rows[0]
  if (!row || !verifyTrackingToken(row.id, token)) {
    throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena. Otvorite link iz potvrde porudžbine.')
  }
  const items = await loadItems(sql, row.id)
  return {
    code: row.code,
    status: row.status,
    deliveryMethod: row.delivery_method,
    paymentMethod: row.payment_method,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    postalCode: row.postal_code,
    note: row.note,
    originalSubtotal: Number(row.original_subtotal),
    subtotal: Number(row.subtotal),
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    total: Number(row.total),
    itemCount: row.item_count,
    hasWeighted: row.has_weighted,
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    createdAt: isoRequired(row.created_at),
    confirmedAt: iso(row.confirmed_at),
    packedAt: iso(row.packed_at),
    shippedAt: iso(row.shipped_at),
    deliveredAt: iso(row.delivered_at),
    cancelledAt: iso(row.cancelled_at),
    returnedAt: iso(row.returned_at),
    cancelReason: row.cancel_reason,
    items: items.map((i) => {
      const v = rowToItem(i)
      return {
        name: v.name,
        unit: v.unit,
        unitPrice: v.unitPrice,
        quantity: v.quantity,
        packedQuantity: v.packedQuantity,
        lineTotal: v.lineTotal,
        status: v.status,
        imageId: v.imageId,
      }
    }),
  }
}

export interface CustomerOrderSummary {
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  total: number
  deliveryFee: number | null
  itemCount: number
  createdAt: string
}

/** Porudžbine prijavljenog kupca (najnovije prvo). Praćenje ih otvara po sesiji, bez tokena. */
export async function listCustomerOrders(customerId: string, limit = 50): Promise<CustomerOrderSummary[]> {
  const rows = await getSql()<
    { id: string; code: number; status: OrderStatus; delivery_method: DeliveryMethod; total: number; delivery_fee: number | null; item_count: number; created_at: Date }[]
  >`
    select id, code, status, delivery_method, total, delivery_fee, item_count, created_at
    from shop.orders
    where customer_id = ${customerId}
    order by created_at desc
    limit ${Math.max(1, Math.min(200, Math.floor(limit)))}
  `
  return rows.map((r) => ({
    code: r.code,
    status: r.status,
    deliveryMethod: r.delivery_method,
    total: Number(r.total),
    deliveryFee: r.delivery_fee === null ? null : Number(r.delivery_fee),
    itemCount: r.item_count,
    createdAt: isoRequired(r.created_at),
  }))
}

// ---------- osoblje: liste i detalj ----------

export async function getOrderCounts(db: ShopDb = getSql()): Promise<StaffOrderCounts> {
  const rows = await db<{ status: OrderStatus; n: number }[]>`
    select status, count(*)::int as n from shop.orders group by status
  `
  const counts: StaffOrderCounts = {
    nova: 0,
    u_pripremi: 0,
    spakovana: 0,
    poslata: 0,
    isporucena: 0,
    vracena: 0,
    otkazana: 0,
    aktivne: 0,
  }
  rows.forEach((r) => {
    if (ORDER_STATUSES.indexOf(r.status) >= 0) counts[r.status] = r.n
  })
  counts.aktivne = counts.nova + counts.u_pripremi + counts.spakovana
  return counts
}

export interface StaffOrderQuery {
  statuses?: OrderStatus[] | null
  q?: string | null
  deliveryMethod?: DeliveryMethod | null
  /** ISO datum; samo porudžbine napravljene od tog trenutka */
  createdFrom?: string | null
  /** ISO datum; samo porudžbine napravljene pre tog trenutka */
  createdTo?: string | null
  order?: 'oldest' | 'newest'
  limit?: number
  offset?: number
}

/** Lista za Pult i Kontrolnu tablu + brojevi po statusima (za tabove i bedževe). */
export async function listStaffOrders(
  query: StaffOrderQuery = {},
): Promise<{ orders: StaffOrderListItem[]; counts: StaffOrderCounts }> {
  const sql = getSql()
  let where = sql`true`
  const statuses = (query.statuses || []).filter((s) => ORDER_STATUSES.indexOf(s) >= 0)
  if (statuses.length) where = sql`${where} and o.status in ${sql(statuses)}`
  if (query.deliveryMethod === 'kurir' || query.deliveryMethod === 'preuzimanje') {
    where = sql`${where} and o.delivery_method = ${query.deliveryMethod}`
  }
  if (query.createdFrom) where = sql`${where} and o.created_at >= ${new Date(query.createdFrom)}`
  if (query.createdTo) where = sql`${where} and o.created_at < ${new Date(query.createdTo)}`
  const text = (query.q || '').trim().slice(0, 80)
  if (text) {
    let cond = sql`(o.first_name || ' ' || o.last_name) ilike ${likePattern(text)}`
    const code = parseOrderCode(text)
    if (code !== null) cond = sql`${cond} or o.code = ${code}`
    const digits = text.replace(/\D/g, '').replace(/^0+/, '')
    if (digits.length >= 3) cond = sql`${cond} or o.phone like ${`%${digits}%`}`
    where = sql`${where} and (${cond})`
  }
  const limit = Math.max(1, Math.min(500, Math.floor(query.limit || 100)))
  const offset = Math.max(0, Math.floor(query.offset || 0))
  const direction = query.order === 'newest' ? sql`o.created_at desc` : sql`o.created_at asc`

  const [rows, counts] = await Promise.all([
    sql<StaffOrderRow[]>`
      select ${staffColumns(sql)}
      from shop.orders o
      left join shop.staff s on s.id = o.assigned_to
      where ${where}
      order by ${direction}, o.code
      limit ${limit} offset ${offset}
    `,
    getOrderCounts(sql),
  ])
  return { orders: rows.map(rowToListItem), counts }
}

/** Cela porudžbina za radnicu/vlasnika (stavke, istorija, broj ranijih porudžbina istog telefona). */
export async function getStaffOrder(orderId: string, db: ShopDb = getSql()): Promise<StaffOrderDetail | null> {
  const rows = await db<(StaffOrderRow & { previous_orders: number })[]>`
    select ${staffColumns(db)},
           (select count(*)::int from shop.orders o2 where o2.phone = o.phone and o2.id <> o.id) as previous_orders
    from shop.orders o
    left join shop.staff s on s.id = o.assigned_to
    where o.id = ${orderId}
  `
  const row = rows[0]
  if (!row) return null
  const [items, events] = await Promise.all([
    loadItems(db, orderId),
    db<EventRow[]>`
      select id, kind, from_status, to_status, message, actor_type, actor_name, created_at
      from shop.order_events where order_id = ${orderId}
      order by created_at, id
    `,
  ])
  return {
    ...rowToListItem(row),
    customerId: row.customer_id,
    email: row.email,
    address: row.address,
    postalCode: row.postal_code,
    paymentMethod: row.payment_method,
    originalSubtotal: Number(row.original_subtotal),
    subtotal: Number(row.subtotal),
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    internalNote: row.internal_note,
    cancelReason: row.cancel_reason,
    assignedTo: row.assigned_to,
    confirmedAt: iso(row.confirmed_at),
    packedAt: iso(row.packed_at),
    shippedAt: iso(row.shipped_at),
    deliveredAt: iso(row.delivered_at),
    returnedAt: iso(row.returned_at),
    cancelledAt: iso(row.cancelled_at),
    previousOrders: row.previous_orders,
    items: items.map(rowToItem),
    events: events.map(rowToEvent),
  }
}

/** Pronalazi ID porudžbine po kodu (UNA-1001) — za pretragu u Pultu/Kontrolnoj tabli. */
export async function findOrderIdByCode(code: number): Promise<string | null> {
  const rows = await getSql()<{ id: string }[]>`select id from shop.orders where code = ${code}`
  return rows[0] ? rows[0].id : null
}

// ---------- osoblje: radnje nad porudžbinom ----------

const STATUS_TIMESTAMP: Partial<Record<OrderStatus, string>> = {
  u_pripremi: 'confirmed_at',
  spakovana: 'packed_at',
  poslata: 'shipped_at',
  isporucena: 'delivered_at',
  vracena: 'returned_at',
  otkazana: 'cancelled_at',
}

async function addEvent(
  tx: ShopTx,
  orderId: string,
  staff: StaffUser,
  event: { kind: string; fromStatus?: OrderStatus | null; toStatus?: OrderStatus | null; message?: string | null },
): Promise<void> {
  await tx`
    insert into shop.order_events (order_id, kind, from_status, to_status, message, actor_type, actor_id, actor_name)
    values (
      ${orderId}, ${event.kind}, ${event.fromStatus || null}, ${event.toStatus || null}, ${event.message || null},
      'staff', ${staff.id}, ${staff.displayName}
    )
  `
}

async function changeStatus(
  tx: ShopTx,
  order: { id: string; status: OrderStatus; delivery_method: DeliveryMethod },
  to: OrderStatus,
  staff: StaffUser,
  reason: string | null,
  message?: string | null,
): Promise<void> {
  const from = order.status
  if (!canTransition(from, to, order.delivery_method)) {
    throw new ShopError('INVALID_TRANSITION', 409, ERROR_MESSAGES.INVALID_TRANSITION, { from, to })
  }
  if (to === 'otkazana' && !reason) {
    throw new ShopError('INVALID_INPUT', 400, 'Upišite razlog otkazivanja (kupac će ga videti).', { field: 'reason' })
  }
  const backward = isBackward(from, to, order.delivery_method)

  if (!backward && to === 'spakovana') {
    const check = await tx<{ ok_count: number; unpicked: number }[]>`
      select count(*) filter (where status = 'ok')::int as ok_count,
             count(*) filter (where status = 'ok' and not picked)::int as unpicked
      from shop.order_items where order_id = ${order.id}
    `
    const okCount = check[0] ? check[0].ok_count : 0
    const unpicked = check[0] ? check[0].unpicked : 0
    if (okCount === 0) {
      throw new ShopError('CONFLICT', 409, 'Nijedan artikal nije na stanju — otkažite porudžbinu i javite kupcu.')
    }
    if (unpicked > 0) {
      throw new ShopError(
        'CONFLICT',
        409,
        unpicked === 1
          ? 'Još jedan artikal nije označen kao spakovan.'
          : `Još ${unpicked} artikala nije označeno kao spakovano.`,
        { unpicked },
      )
    }
  }

  if (backward) {
    const leftColumn = STATUS_TIMESTAMP[from]
    await tx`
      update shop.orders
      set status = ${to}, updated_at = now() ${leftColumn ? tx`, ${tx(leftColumn)} = null` : tx``}
      where id = ${order.id}
    `
  } else {
    const column = STATUS_TIMESTAMP[to]
    await tx`
      update shop.orders
      set status = ${to}, updated_at = now()
        ${column ? tx`, ${tx(column)} = now()` : tx``}
        ${to === 'u_pripremi' ? tx`, assigned_to = coalesce(assigned_to, ${staff.id}::uuid)` : tx``}
        ${to === 'otkazana' ? tx`, cancel_reason = ${reason}` : tx``}
      where id = ${order.id}
    `
  }
  await addEvent(tx, order.id, staff, {
    kind: 'status',
    fromStatus: from,
    toStatus: to,
    message: to === 'otkazana' ? reason : message || null,
  })
  order.status = to
}

/**
 * Jedna radnja radnice/vlasnika nad porudžbinom (zaključava red porudžbine).
 * Vraća svež detalj porudžbine. Stavke se menjaju samo dok je porudžbina "nova" ili "u pripremi";
 * prva izmena stavke na novoj porudžbini je automatski prebacuje u "u pripremi".
 */
export async function applyStaffAction(
  orderId: string,
  action: StaffOrderAction,
  staff: StaffUser,
): Promise<StaffOrderDetail> {
  await withTransaction(async (tx) => {
    const rows = await tx<
      {
        id: string
        status: OrderStatus
        delivery_method: DeliveryMethod
        assigned_to: string | null
        assigned_name: string | null
      }[]
    >`
      select o.id, o.status, o.delivery_method, o.assigned_to, s.display_name as assigned_name
      from shop.orders o
      left join shop.staff s on s.id = o.assigned_to
      where o.id = ${orderId}
      for update of o
    `
    const order = rows[0]
    if (!order) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')

    if (action.action === 'set_status') {
      if (action.to === order.status) {
        // „Preuzmi" porudžbine koju je u međuvremenu preuzela druga radnica nije uspeh
        if (action.to === 'u_pripremi' && order.assigned_to && order.assigned_to !== staff.id) {
          throw new ShopError('CONFLICT', 409, `Ovu porudžbinu je već preuzela ${order.assigned_name || 'druga radnica'}.`, {
            status: order.status,
          })
        }
        return // ponovljen klik — već je u tom statusu
      }
      // ekran šalje status koji prikazuje: ako ga je neko u međuvremenu promenio, klik „napred" ne sme da
      // postane korak nazad (npr. poslata → spakovana) niti lažan uspeh
      if (action.from !== undefined && action.from !== order.status) {
        throw new ShopError('CONFLICT', 409, 'Porudžbinu je u međuvremenu promenio neko drugi. Proverite novo stanje.', {
          status: order.status,
        })
      }
      await changeStatus(tx, order, action.to, staff, action.reason)
      return
    }

    if (action.action === 'item_picked' || action.action === 'item_missing' || action.action === 'item_weight') {
      if (order.status !== 'nova' && order.status !== 'u_pripremi') {
        throw new ShopError(
          'CONFLICT',
          409,
          'Artikli se menjaju samo dok je porudžbina u pripremi. Vratite korak ako treba ispravka.',
        )
      }
      const itemRows = await tx<{ id: string; name: string; unit: Unit; status: ItemStatus }[]>`
        select id, name, unit, status from shop.order_items where id = ${action.itemId} and order_id = ${orderId}
      `
      const item = itemRows[0]
      if (!item) throw new ShopError('NOT_FOUND', 404, 'Stavka nije pronađena u ovoj porudžbini.')
      if (order.status === 'nova') {
        await changeStatus(tx, order, 'u_pripremi', staff, null, 'Počelo pakovanje')
      }

      if (action.action === 'item_picked') {
        if (item.status !== 'ok' && action.picked) {
          throw new ShopError('CONFLICT', 409, 'Stavka je označena da je nema na stanju.')
        }
        if (action.picked) {
          await tx`
            update shop.order_items set picked = true, picked_at = now(), picked_by = ${staff.id}
            where id = ${item.id}
          `
        } else {
          await tx`update shop.order_items set picked = false, picked_at = null, picked_by = null where id = ${item.id}`
        }
        await tx`update shop.orders set updated_at = now() where id = ${orderId}`
        return
      }

      if (action.action === 'item_missing') {
        if (action.missing) {
          await tx`
            update shop.order_items
            set status = 'nedostaje', picked = false, picked_at = null, picked_by = null
            where id = ${item.id}
          `
        } else {
          await tx`update shop.order_items set status = 'ok' where id = ${item.id}`
        }
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, {
          kind: 'item_missing',
          message: action.missing ? `Nema na stanju: ${item.name}` : `Ponovo na stanju: ${item.name}`,
        })
        return
      }

      // item_weight — samo artikli na meru
      if (item.unit !== 'kg') {
        throw new ShopError('INVALID_INPUT', 400, 'Težina se upisuje samo za artikle na meru (kg).')
      }
      const packed = action.packedQuantity === null ? null : roundQty(action.packedQuantity)
      // posle zaokruživanja (npr. 0,0004 kg → 0) baza bi odbila red sa 500; ovo je greška unosa
      if (packed !== null && !(packed > 0)) {
        throw new ShopError('INVALID_INPUT', 400, 'Upišite težinu veću od nule.')
      }
      await tx`
        update shop.order_items
        set packed_quantity = ${packed},
            line_total = round(unit_price * coalesce(${packed}::numeric, quantity), 2)
        where id = ${item.id}
      `
      await tx`select shop.recalc_order(${orderId}::uuid)`
      await addEvent(tx, orderId, staff, {
        kind: 'item_weight',
        message:
          packed === null
            ? `Vraćena poručena količina: ${item.name}`
            : `Izmereno: ${item.name} — ${formatQty(packed, 'kg')}`,
      })
      return
    }

    if (action.action === 'courier') {
      await tx`
        update shop.orders
        set courier_name = ${action.courierName}, tracking_number = ${action.trackingNumber}, updated_at = now()
        where id = ${orderId}
      `
      const parts: string[] = []
      if (action.courierName) parts.push(`Kurir: ${action.courierName}`)
      if (action.trackingNumber) parts.push(`broj pošiljke ${action.trackingNumber}`)
      await addEvent(tx, orderId, staff, {
        kind: 'courier',
        message: parts.length ? parts.join(', ') : 'Obrisani podaci o pošiljci',
      })
      return
    }

    if (action.action === 'note') {
      await tx`update shop.orders set internal_note = ${action.internalNote}, updated_at = now() where id = ${orderId}`
      await addEvent(tx, orderId, staff, { kind: 'note', message: 'Izmenjena interna napomena' })
      return
    }

    if (action.action === 'assign') {
      if (action.staffId === null) {
        await tx`update shop.orders set assigned_to = null, updated_at = now() where id = ${orderId}`
        await addEvent(tx, orderId, staff, { kind: 'assign', message: 'Uklonjeno zaduženje' })
        return
      }
      const members = await tx<{ id: string; display_name: string }[]>`
        select id, display_name from shop.staff where id = ${action.staffId} and active
      `
      if (!members[0]) throw new ShopError('INVALID_INPUT', 400, 'Izabrani član tima ne postoji ili nije aktivan.')
      await tx`update shop.orders set assigned_to = ${members[0].id}, updated_at = now() where id = ${orderId}`
      await addEvent(tx, orderId, staff, { kind: 'assign', message: `Zadužena: ${members[0].display_name}` })
      return
    }
  })

  const detail = await getStaffOrder(orderId)
  if (!detail) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')
  return detail
}
