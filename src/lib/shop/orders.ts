// Porudžbine (samo server): kreiranje iz korpe ili telefonom, praćenje za kupca i liste za osoblje.
// Radnje osoblja nad porudžbinom su u order-actions.ts, a pošiljke u shipping.ts.
// Cene i dostupnost se UVEK računaju ovde iz baze — klijent šalje samo ID i količinu.
import { advisoryLock, getSql, iso, isoRequired, withTransaction, type ShopDb, type ShopTx } from './db'
import { ERROR_MESSAGES, ShopError } from './errors'
import { sha256Hex, trackingToken, verifyTrackingToken } from './crypto'
import { composeAddress, courierDisplayName, formatQty, itemsLabel, orderCodeLabel, parseOrderCode, roundQty, roundRsd } from './format'
import { effectivePrice } from './price-sql'
import { ORDER_STATUSES } from './order-status'
import { readSettings } from './catalog'
import { likePattern, normalizeSearch } from './search'
import type { OrderInput } from './validation'
import type {
  AddressStatus,
  CategoryTone,
  DeliveryMethod,
  DeliveryPayer,
  ItemStatus,
  OrderEventView,
  OrderItemView,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PublicOrderView,
  ShipmentEventView,
  ShipmentView,
  StaffOrderCounts,
  StaffOrderDetail,
  StaffOrderListItem,
  StaffUser,
  Substitution,
  Unit,
} from './types'
import { isPieceQuantity, pieceRules } from './piece-rules'
import { orderRefusal } from './store-status'

/** Posle ovoliko dana od završetka link za praćenje više ne pokazuje adresu, telefon i e-mail. */
const REDACT_AFTER_DAYS = 30

// ---------- redovi iz baze ----------

export interface OrderRow {
  id: string
  code: number
  status: OrderStatus
  customer_id: string | null
  first_name: string
  last_name: string
  email: string | null
  phone: string
  phone2: string | null
  delivery_method: DeliveryMethod
  address: string | null
  street: string | null
  house_number: string | null
  address_extra: string | null
  city: string | null
  postal_code: string | null
  note: string | null
  payment_method: PaymentMethod
  original_subtotal: number
  subtotal: number
  delivery_fee: number | null
  delivery_payer: DeliveryPayer | null
  total: number
  item_count: number
  has_weighted: boolean
  courier_name: string | null
  tracking_number: string | null
  tracking_version: number
  assigned_to: string | null
  internal_note: string | null
  cancel_reason: string | null
  substitution: Substitution
  source: OrderSource
  address_status: AddressStatus | null
  address_message: string | null
  receipt_number: string | null
  receipt_at: Date | null
  cod_paid_amount: number | null
  cod_paid_at: Date | string | null
  refund_amount: number | null
  possible_duplicate_of: number | null
  anonymized_at: Date | null
  created_at: Date
  updated_at: Date
  confirmed_at: Date | null
  packed_at: Date | null
  shipped_at: Date | null
  delivered_at: Date | null
  returned_at: Date | null
  cancelled_at: Date | null
}

/** Red pošiljke kako stiže iz to_jsonb (datumi su tekst, brojevi su brojevi). */
export interface ShipmentJson {
  id: string
  carrier: ShipmentView['carrier']
  state: ShipmentView['state']
  tracking_number: string | null
  weight_g: number
  parcels: number
  cod_amount: number
  goods_amount: number
  note: string | null
  postage: number | null
  error_code: string | null
  error_message: string | null
  has_label: boolean
  label_printed_at: string | null
  handover_id: number | null
  handed_over_at: string | null
  last_event_text: string | null
  last_event_place: string | null
  last_event_at: string | null
  returned: boolean
  created_at: string
}

interface StaffOrderRow extends OrderRow {
  assigned_to_name: string | null
  picked_count: number
  missing_count: number
  shipment: ShipmentJson | null
  tracking_url_template: string | null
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
  replaces_item_id: string | null
  returned_quantity: number | null
  category_tone: CategoryTone | null
  category_icon: string | null
  weight_g: number | null
  pos_stock: number | null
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
    o.id, o.code, o.status, o.customer_id, o.first_name, o.last_name, o.email, o.phone, o.phone2, o.delivery_method,
    o.address, o.street, o.house_number, o.address_extra, o.city, o.postal_code, o.note, o.payment_method,
    o.original_subtotal, o.subtotal, o.delivery_fee, o.delivery_payer, o.total, o.item_count, o.has_weighted,
    o.courier_name, o.tracking_number, o.tracking_version, o.assigned_to, o.internal_note, o.cancel_reason,
    o.substitution, o.source, o.address_status, o.address_message, o.receipt_number, o.receipt_at,
    o.cod_paid_amount, o.cod_paid_at, o.refund_amount, o.possible_duplicate_of, o.anonymized_at,
    o.created_at, o.updated_at, o.confirmed_at, o.packed_at, o.shipped_at, o.delivered_at, o.returned_at, o.cancelled_at
  `
}

function staffColumns(sql: ShopDb) {
  return sql`
    ${orderColumns(sql)},
    s.display_name as assigned_to_name,
    (select count(*)::int from shop.order_items i where i.order_id = o.id and i.status = 'ok' and i.picked) as picked_count,
    (select count(*)::int from shop.order_items i where i.order_id = o.id and i.status = 'nedostaje') as missing_count,
    (select to_jsonb(x) from (
       select sh.id, sh.carrier, sh.state, sh.tracking_number, sh.weight_g, sh.parcels, sh.cod_amount, sh.goods_amount,
              sh.note, sh.postage, sh.error_code, sh.error_message, sh.label is not null as has_label, sh.label_printed_at,
              sh.handover_id, sh.handed_over_at, sh.last_event_text, sh.last_event_place, sh.last_event_at, sh.returned, sh.created_at
       from shop.shipments sh
       where sh.order_id = o.id and sh.state <> 'canceled'
       order by (sh.state = 'failed'), sh.created_at desc
       limit 1
     ) x) as shipment,
    (select tracking_url_template from shop.shipping_settings where id) as tracking_url_template
  `
}

async function loadItems(db: ShopDb, orderId: string): Promise<ItemRow[]> {
  return db<ItemRow[]>`
    select i.id, i.product_id, i.position, i.sku, i.barcode, i.name, i.pos_name, i.unit, i.unit_price,
           i.quantity, i.packed_quantity, i.line_total, i.status, i.picked, i.picked_at, i.replaces_item_id,
           i.returned_quantity, p.image_id, p.weight_g, p.pos_stock, c.tone as category_tone, c.icon as category_icon
    from shop.order_items i
    left join shop.products p on p.id = i.product_id
    left join shop.categories c on c.id = p.category_id
    where i.order_id = ${orderId}
    order by i.position, i.id
  `
}

const num = (value: number | null): number | null => (value === null ? null : Number(value))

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
    packedQuantity: num(row.packed_quantity),
    lineTotal: Number(row.line_total),
    status: row.status,
    picked: row.picked,
    pickedAt: iso(row.picked_at),
    imageId: row.image_id,
    replacesItemId: row.replaces_item_id,
    returnedQuantity: num(row.returned_quantity),
    categoryTone: row.category_tone,
    categoryIcon: row.category_icon,
    posStock: num(row.pos_stock),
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

export function trackingLink(template: string | null, number: string | null): string | null {
  return template && number ? template.replace('{broj}', encodeURIComponent(number)) : null
}

export function toShipmentView(row: ShipmentJson | null, template: string | null): ShipmentView | null {
  if (!row) return null
  return {
    id: row.id,
    carrier: row.carrier,
    state: row.state,
    trackingNumber: row.tracking_number,
    trackingUrl: trackingLink(template, row.tracking_number),
    weightG: row.weight_g,
    parcels: row.parcels,
    codAmount: Number(row.cod_amount),
    goodsAmount: Number(row.goods_amount),
    note: row.note,
    postage: num(row.postage),
    errorCode: row.error_code,
    errorMessage: row.error_message,
    hasLabel: row.has_label,
    labelPrintedAt: iso(row.label_printed_at),
    handoverId: row.handover_id,
    handedOverAt: iso(row.handed_over_at),
    lastEventText: row.last_event_text,
    lastEventPlace: row.last_event_place,
    lastEventAt: iso(row.last_event_at),
    returned: row.returned,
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
    deliveryFee: num(row.delivery_fee),
    itemCount: row.item_count,
    pickedCount: row.picked_count,
    missingCount: row.missing_count,
    hasWeighted: row.has_weighted,
    note: row.note,
    assignedToName: row.assigned_to_name,
    assignedTo: row.assigned_to,
    source: row.source,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
    shippedAt: iso(row.shipped_at),
    receiptAt: iso(row.receipt_at),
    receiptNumber: row.receipt_number,
    shipment: toShipmentView(row.shipment, row.tracking_url_template),
  }
}

async function loadShipmentEvents(db: ShopDb, orderId: string): Promise<ShipmentEventView[]> {
  const rows = await db<{ code: string; description: string | null; place: string | null; occurred_at: Date }[]>`
    select e.code, e.description, e.place, e.occurred_at
    from shop.shipment_events e
    join shop.shipments sh on sh.id = e.shipment_id
    where sh.order_id = ${orderId} and sh.state <> 'canceled'
    order by e.occurred_at desc, e.id desc
    limit 40
  `
  return rows.map((r) => ({ code: r.code, description: r.description, place: r.place, at: isoRequired(r.occurred_at) }))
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
      c: [c.firstName, c.lastName, c.email, c.phone, c.phone2, c.street, c.houseNumber, c.addressExtra, c.city, c.postalCode, c.note],
      s: input.substitution,
      i: items,
    }),
  )
}

export interface OrderProductRow {
  id: number
  sku: string
  barcode: string | null
  name: string
  pos_name: string | null
  unit: Unit
  price: number
  qty_step: number
  min_qty: number
  max_per_order: number
  stock_status: string
  pickup_only: boolean
}

function isMultipleOf(value: number, step: number): boolean {
  const ratio = value / step
  return Math.abs(ratio - Math.round(ratio)) < 1e-6
}

/** Artikli koji su vidljivi u izlogu, sa cenom koja važi u ovom trenutku. */
export function loadOrderProducts(tx: ShopTx, ids: number[]): Promise<OrderProductRow[]> {
  return tx<OrderProductRow[]>`
    select p.id, p.sku, p.barcode, p.name, p.pos_name, p.unit, ${effectivePrice(tx)} as price, p.qty_step, p.min_qty, p.max_per_order,
           p.stock_status, p.pickup_only
    from shop.products p
    where p.id in ${tx(ids)}
      and p.active
      and (p.category_id is null or exists (
        select 1 from shop.categories c where c.id = p.category_id and c.active
      ))
  `
}

/**
 * Već napravljena porudžbina za isti idempotencyKey i isti sadržaj (ponovljen zahtev posle loše mreže),
 * ili null. Ruta je proverava pre ograničenja broja porudžbina, da ponovljen zahtev ne troši kvotu.
 */
export async function findRepeatedOrder(input: OrderInput): Promise<CreateOrderResult | null> {
  const rows = await getSql()<
    { id: string; code: number; status: OrderStatus; total: number; request_hash: string | null; tracking_version: number }[]
  >`
    select id, code, status, total, request_hash, tracking_version from shop.orders where request_key = ${input.idempotencyKey}
  `
  const row = rows[0]
  if (!row || row.request_hash !== requestHash(input)) return null
  return {
    code: row.code,
    token: trackingToken(row.id, row.tracking_version),
    total: Number(row.total),
    status: row.status,
    idempotent: true,
  }
}

/** Ko plaća prevoz za zadatu cenu dostave (null = kupac kuriru po njegovom cenovniku). */
export function deliveryPayerFor(method: DeliveryMethod, deliveryFee: number | null): DeliveryPayer | null {
  if (method === 'preuzimanje') return null
  if (deliveryFee === null) return 'kupac_kuriru'
  return deliveryFee === 0 ? 'radnja' : 'kupac_radnji'
}

/**
 * Pravi porudžbinu u jednoj transakciji. Ruta pre poziva ograničava broj zahteva.
 * ctx.staff postoji samo za telefonsku porudžbinu koju upisuje osoblje.
 * Greške: STORE_CLOSED, DELIVERY_UNAVAILABLE, INVALID_CART {productIds|reason}, OUT_OF_STOCK {productIds},
 * PICKUP_ONLY_ITEMS {productIds}, PRICE_CHANGED {subtotal}, MIN_ORDER {minOrder}, IDEMPOTENCY_CONFLICT.
 */
export async function createOrder(
  input: OrderInput,
  ctx: { customerId: string | null; ipHash: string | null; staff?: StaffUser | null },
): Promise<CreateOrderResult> {
  const hash = requestHash(input)
  const byPhone = Boolean(ctx.staff)
  return withTransaction(async (tx) => {
    await advisoryLock(tx, `order:${input.idempotencyKey}`)

    const existing = await tx<
      { id: string; code: number; status: OrderStatus; total: number; request_hash: string | null; tracking_version: number }[]
    >`
      select id, code, status, total, request_hash, tracking_version from shop.orders where request_key = ${input.idempotencyKey}
    `
    if (existing[0]) {
      if (existing[0].request_hash !== hash) {
        throw new ShopError('IDEMPOTENCY_CONFLICT', 409, ERROR_MESSAGES.IDEMPOTENCY_CONFLICT)
      }
      return {
        code: existing[0].code,
        token: trackingToken(existing[0].id, existing[0].tracking_version),
        total: Number(existing[0].total),
        status: existing[0].status,
        idempotent: true,
      }
    }

    const settings = await readSettings(tx)
    if (!settings.storeOpen && !byPhone) {
      throw new ShopError('STORE_CLOSED', 409, orderRefusal(settings))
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

    const products = await loadOrderProducts(tx, ids)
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
      // telefonom radnica sme da upiše i broj van koraka, kad se tako dogovori sa kupcem
      const pieces = p.unit === 'kom' ? pieceRules(byPhone ? 1 : Number(p.qty_step), Number(p.min_qty), Number(p.max_per_order)) : null
      const min = pieces ? pieces.min : Number(p.min_qty)
      const max = pieces ? pieces.max : Number(p.max_per_order)
      // kg: dozvoljeno svakih 10 g (100 g, 250 g, 0,5 kg…); kom: celi komadi, u koraku koji je vlasnik zadao
      const stepOk = pieces ? isPieceQuantity(quantity, pieces) : isMultipleOf(quantity, 0.01)
      if (!stepOk || quantity < min - 1e-9 || quantity > max + 1e-9) {
        throw new ShopError(
          'INVALID_CART',
          400,
          `Količina za „${p.name}" nije ispravna (od ${formatQty(min, p.unit)} do ${formatQty(max, p.unit)}${pieces && pieces.step > 1 ? `, po ${pieces.step}` : ''}).`,
          { reason: 'quantity', productIds: [p.id], min, max },
        )
      }
      lines.push({ product: p, quantity, lineTotal: roundRsd(Number(p.price) * quantity) })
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

    if (input.expectedSubtotal !== undefined && Math.abs(input.expectedSubtotal - subtotal) > 0.01) {
      throw new ShopError('PRICE_CHANGED', 409, ERROR_MESSAGES.PRICE_CHANGED, { subtotal })
    }
    if (subtotal < settings.minOrder && !byPhone) {
      throw new ShopError(
        'MIN_ORDER',
        409,
        `Minimalan iznos porudžbine je ${settings.minOrder.toLocaleString('sr-Latn-RS')} RSD.`,
        { minOrder: settings.minOrder },
      )
    }

    // null = dostava po cenovniku kurirske službe (plaća se kuriru); prag tada ne važi
    let deliveryFee: number | null
    if (pickup) deliveryFee = 0
    else if (settings.deliveryFee !== null && settings.freeDeliveryOver !== null && subtotal >= settings.freeDeliveryOver) deliveryFee = 0
    else deliveryFee = settings.deliveryFee === null ? null : roundRsd(settings.deliveryFee)
    const total = subtotal + (deliveryFee === null ? 0 : deliveryFee)
    // kasa šalje i ukupno sa dostavom: promena cene dostave posle obračuna ne sme da prođe neprimećeno
    if (input.expectedTotal !== undefined && Math.abs(input.expectedTotal - total) > 0.01) {
      throw new ShopError('PRICE_CHANGED', 409, ERROR_MESSAGES.PRICE_CHANGED, { subtotal, total })
    }

    const c = input.customer
    // ista korpa sa istog telefona u poslednjih pola sata: radnica to vidi pre pakovanja
    const twins = await tx<{ code: number }[]>`
      select o.code from shop.orders o
      where o.phone = ${c.phone} and o.created_at > now() - interval '30 minutes' and o.status <> 'otkazana'
        and (select count(*)::int from shop.order_items i where i.order_id = o.id and i.replaces_item_id is null) = ${lines.length}
        and not exists (
          select 1 from shop.order_items i
          where i.order_id = o.id and i.replaces_item_id is null and (i.product_id is null or i.product_id not in ${tx(ids)})
        )
      order by o.created_at desc limit 1
    `

    const inserted = await tx<{ id: string; code: number }[]>`
      insert into shop.orders (
        customer_id, first_name, last_name, email, phone, phone2, delivery_method, address, street, house_number,
        address_extra, city, postal_code, note, substitution, source,
        payment_method, original_subtotal, subtotal, delivery_fee, delivery_payer, total, item_count, has_weighted,
        terms_version, terms_accepted_at, request_key, request_hash, courier_name, ip_hash, possible_duplicate_of
      ) values (
        ${ctx.customerId}, ${c.firstName}, ${c.lastName}, ${c.email}, ${c.phone}, ${c.phone2}, ${method},
        ${pickup ? null : composeAddress(c.street, c.houseNumber, c.addressExtra)}, ${pickup ? null : c.street},
        ${pickup ? null : c.houseNumber}, ${pickup ? null : c.addressExtra}, ${pickup ? null : c.city},
        ${pickup ? null : c.postalCode}, ${c.note}, ${input.substitution}, ${byPhone ? 'telefon' : 'sajt'},
        ${pickup ? 'u_radnji' : 'pouzece'}, ${subtotal}, ${subtotal}, ${deliveryFee}, ${deliveryPayerFor(method, deliveryFee)},
        ${total}, ${lines.length}, ${hasWeighted}, ${settings.termsVersion}, now(), ${input.idempotencyKey}, ${hash},
        ${pickup ? null : courierDisplayName(settings.courierName)}, ${ctx.ipHash}, ${twins[0] ? twins[0].code : null}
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
    // ime kupca ne ide u istoriju: ona je samo za dopisivanje, a lični podaci moraju moći da se obrišu
    await tx`
      insert into shop.order_events (order_id, kind, from_status, to_status, message, actor_type, actor_id, actor_name)
      values (
        ${order.id}, 'created', null, 'nova', ${byPhone ? 'Upisana telefonom' : null},
        ${byPhone ? 'staff' : 'customer'}, ${ctx.staff ? ctx.staff.id : ctx.customerId}, ${ctx.staff ? ctx.staff.displayName : null}
      )
    `
    if (!byPhone) {
      const where = pickup ? 'lično preuzimanje' : `dostava, ${c.city}`
      await tx`
        insert into shop.notifications (kind, dedupe_key, title, body, url)
        values (
          'nova_porudzbina', ${`nova:${order.id}`},
          ${`Nova porudžbina ${orderCodeLabel(order.code)}: ${total.toLocaleString('sr-Latn-RS')} RSD`},
          ${`${itemsLabel(lines.length)}, ${where}. Otvorite Pult i preuzmite je u rad.`},
          ${`/pult/porudzbina/${order.code}`}
        )
        on conflict (dedupe_key) do nothing
      `
    }

    return { code: order.code, token: trackingToken(order.id), total, status: 'nova' as OrderStatus, idempotent: false }
  })
}

// ---------- kupac: praćenje, otkazivanje i istorija ----------

async function findTracked(db: ShopDb, code: number, token: string | null | undefined): Promise<OrderRow> {
  const rows = await db<OrderRow[]>`select ${orderColumns(db)} from shop.orders o where o.code = ${code}`
  const row = rows[0]
  if (!row || row.anonymized_at || !verifyTrackingToken(row.id, token, row.tracking_version)) {
    throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena. Otvorite link iz potvrde porudžbine.')
  }
  return row
}

export async function getPublicOrder(code: number, token: string | null | undefined): Promise<PublicOrderView> {
  const sql = getSql()
  const row = await findTracked(sql, code, token)
  const [items, shipmentEvents, template] = await Promise.all([
    loadItems(sql, row.id),
    loadShipmentEvents(sql, row.id),
    sql<{ tracking_url_template: string | null }[]>`select tracking_url_template from shop.shipping_settings where id`,
  ])
  const finished = row.delivered_at || row.returned_at || row.cancelled_at
  const redacted = Boolean(finished && Date.now() - new Date(finished).getTime() > REDACT_AFTER_DAYS * 86400000)
  return {
    code: row.code,
    status: row.status,
    deliveryMethod: row.delivery_method,
    paymentMethod: row.payment_method,
    firstName: row.first_name,
    lastName: redacted ? '' : row.last_name,
    phone: redacted ? '' : row.phone,
    email: redacted ? null : row.email,
    address: redacted ? null : row.address,
    city: row.city,
    postalCode: redacted ? null : row.postal_code,
    note: redacted ? null : row.note,
    originalSubtotal: Number(row.original_subtotal),
    subtotal: Number(row.subtotal),
    deliveryFee: num(row.delivery_fee),
    total: Number(row.total),
    itemCount: row.item_count,
    hasWeighted: row.has_weighted,
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    trackingUrl: trackingLink(template[0] ? template[0].tracking_url_template : null, row.tracking_number),
    shipmentEvents,
    deliveryPayer: row.delivery_payer,
    substitution: row.substitution,
    canCancel: row.status === 'nova',
    redacted,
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
        productId: v.productId,
        name: v.name,
        unit: v.unit,
        unitPrice: v.unitPrice,
        quantity: v.quantity,
        packedQuantity: v.packedQuantity,
        lineTotal: v.lineTotal,
        status: v.status,
        imageId: v.imageId,
        categoryTone: v.categoryTone,
        categoryIcon: v.categoryIcon,
      }
    }),
  }
}

/** Kupac otkazuje sam, dok porudžbinu još niko nije preuzeo u rad. */
export async function cancelByCustomer(code: number, token: string | null | undefined): Promise<void> {
  await withTransaction(async (tx) => {
    const found = await findTracked(tx, code, token)
    const locked = await tx<{ status: OrderStatus }[]>`select status from shop.orders where id = ${found.id} for update`
    const status = locked[0] ? locked[0].status : found.status
    if (status === 'otkazana') return
    if (status !== 'nova') {
      throw new ShopError('CONFLICT', 409, 'Porudžbina je već u pripremi. Pozovite nas da je otkažemo.', { status })
    }
    await tx`
      update shop.orders
      set status = 'otkazana', cancelled_at = now(), updated_at = now(), cancel_reason = 'Otkazali ste je sami.'
      where id = ${found.id}
    `
    await tx`
      insert into shop.order_events (order_id, kind, from_status, to_status, message, actor_type)
      values (${found.id}, 'status', 'nova', 'otkazana', 'Kupac je otkazao porudžbinu', 'customer')
    `
    await tx`
      insert into shop.notifications (kind, dedupe_key, title, body, url)
      values ('otkazana', ${`otkazana:${found.id}`}, ${`Kupac je otkazao ${orderCodeLabel(code)}`},
              'Ako je nešto već spakovano, vratite na policu.', ${`/pult/porudzbina/${code}`})
      on conflict (dedupe_key) do nothing
    `
  })
}

export interface CustomerOrderSummary {
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  total: number
  deliveryFee: number | null
  itemCount: number
  createdAt: string
  /** za „Poruči ponovo": artikli koji su i dalje u ponudi */
  lines: { productId: number; quantity: number }[]
  itemNames: string[]
}

/** Porudžbine prijavljenog kupca (najnovije prvo). Praćenje ih otvara po sesiji, bez tokena. */
export async function listCustomerOrders(customerId: string, limit = 50): Promise<CustomerOrderSummary[]> {
  const rows = await getSql()<
    {
      code: number
      status: OrderStatus
      delivery_method: DeliveryMethod
      total: number
      delivery_fee: number | null
      item_count: number
      created_at: Date
      lines: { productId: number; quantity: number; name: string }[] | null
    }[]
  >`
    select o.code, o.status, o.delivery_method, o.total, o.delivery_fee, o.item_count, o.created_at,
           (select jsonb_agg(jsonb_build_object('productId', i.product_id, 'quantity', i.quantity, 'name', i.name) order by i.position)
            from shop.order_items i
            where i.order_id = o.id and i.product_id is not null and i.replaces_item_id is null) as lines
    from shop.orders o
    where o.customer_id = ${customerId}
    order by o.created_at desc
    limit ${Math.max(1, Math.min(200, Math.floor(limit)))}
  `
  return rows.map((r) => ({
    code: r.code,
    status: r.status,
    deliveryMethod: r.delivery_method,
    total: Number(r.total),
    deliveryFee: num(r.delivery_fee),
    itemCount: r.item_count,
    createdAt: isoRequired(r.created_at),
    lines: (r.lines || []).map((l) => ({ productId: l.productId, quantity: Number(l.quantity) })),
    itemNames: (r.lines || []).map((l) => l.name),
  }))
}

// ---------- osoblje: liste i detalj ----------

export async function getOrderCounts(db: ShopDb = getSql()): Promise<StaffOrderCounts> {
  const rows = await db<{ status: OrderStatus; n: number; courier: number }[]>`
    select status, count(*)::int as n, count(*) filter (where delivery_method = 'kurir')::int as courier
    from shop.orders group by status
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
    zaKurira: 0,
  }
  rows.forEach((r) => {
    if (ORDER_STATUSES.indexOf(r.status) >= 0) counts[r.status] = r.n
    if (r.status === 'spakovana') counts.zaKurira = r.courier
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
  /** radnice vide završene porudžbine samo ovoliko dana unazad (aktivne uvek) */
  finishedWithinDays?: number | null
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
  if (query.finishedWithinDays) {
    where = sql`${where} and (o.status in ('nova', 'u_pripremi', 'spakovana', 'poslata')
      or o.updated_at > now() - make_interval(days => ${Math.floor(query.finishedWithinDays)}::int))`
  }
  const text = (query.q || '').trim().slice(0, 80)
  if (text) {
    // „Djordjevic" nalazi i „Đorđević": poredi se bez kvačica
    const plain = normalizeSearch(text)
    let cond = sql`translate(replace(replace(lower(o.first_name || ' ' || o.last_name), 'đ', 'dj'), 'dž', 'dz'), 'čćšž', 'ccsz')
                   like ${likePattern(plain || text.toLowerCase())}`
    const code = parseOrderCode(text)
    if (code !== null) cond = sql`${cond} or o.code = ${code}`
    const digits = text.replace(/\D/g, '').replace(/^(00381|381|0)/, '')
    if (digits.length >= 3) cond = sql`${cond} or o.phone like ${`%${digits}%`} or o.phone2 like ${`%${digits}%`}`
    if (text.length >= 6) cond = sql`${cond} or o.tracking_number = ${text.toUpperCase()}`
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

/** Cela porudžbina za radnicu/vlasnika (stavke, istorija, ranije porudžbine istog telefona, pošiljka). */
export async function getStaffOrder(orderId: string, db: ShopDb = getSql()): Promise<StaffOrderDetail | null> {
  const rows = await db<(StaffOrderRow & { free_over: number | null; h_delivered: number; h_returned: number; h_cancelled: number; h_open: number })[]>`
    select ${staffColumns(db)},
           (select free_delivery_over from shop.settings where id) as free_over,
           h.delivered as h_delivered, h.returned as h_returned, h.cancelled as h_cancelled, h.open as h_open
    from shop.orders o
    left join shop.staff s on s.id = o.assigned_to
    left join lateral (
      select count(*) filter (where o2.status = 'isporucena')::int as delivered,
             count(*) filter (where o2.status = 'vracena')::int as returned,
             count(*) filter (where o2.status = 'otkazana')::int as cancelled,
             count(*) filter (where o2.status in ('nova', 'u_pripremi', 'spakovana', 'poslata'))::int as open
      from shop.orders o2 where o2.phone = o.phone and o.phone <> '' and o2.id <> o.id
    ) h on true
    where o.id = ${orderId}
  `
  const row = rows[0]
  if (!row) return null
  const [items, events, shipmentEvents] = await Promise.all([
    loadItems(db, orderId),
    db<EventRow[]>`
      select id, kind, from_status, to_status, message, actor_type, actor_name, created_at
      from shop.order_events where order_id = ${orderId}
      order by created_at, id
    `,
    loadShipmentEvents(db, orderId),
  ])
  const live = items.filter((i) => i.status === 'ok')
  const subtotal = Number(row.subtotal)
  const freeOver = num(row.free_over)
  return {
    ...rowToListItem(row),
    customerId: row.customer_id,
    email: row.email,
    address: row.address,
    postalCode: row.postal_code,
    paymentMethod: row.payment_method,
    originalSubtotal: Number(row.original_subtotal),
    subtotal,
    courierName: row.courier_name,
    trackingNumber: row.tracking_number,
    internalNote: row.internal_note,
    cancelReason: row.cancel_reason,
    street: row.street,
    houseNumber: row.house_number,
    addressExtra: row.address_extra,
    phone2: row.phone2,
    substitution: row.substitution,
    deliveryPayer: row.delivery_payer,
    addressStatus: row.address_status,
    addressMessage: row.address_message,
    codPaidAmount: num(row.cod_paid_amount),
    codPaidAt: row.cod_paid_at ? isoRequired(row.cod_paid_at).slice(0, 10) : null,
    refundAmount: num(row.refund_amount),
    possibleDuplicateOf: row.possible_duplicate_of,
    belowFreeDelivery:
      row.delivery_payer === 'radnja' && freeOver !== null && subtotal < freeOver && Number(row.original_subtotal) >= freeOver
        ? freeOver
        : null,
    anonymized: Boolean(row.anonymized_at),
    confirmedAt: iso(row.confirmed_at),
    packedAt: iso(row.packed_at),
    deliveredAt: iso(row.delivered_at),
    returnedAt: iso(row.returned_at),
    cancelledAt: iso(row.cancelled_at),
    history: { delivered: row.h_delivered, returned: row.h_returned, cancelled: row.h_cancelled, open: row.h_open },
    items: items.map(rowToItem),
    events: events.map(rowToEvent),
    shipmentEvents,
    estimatedWeightG: estimateWeight(live),
    customerLink: `/prodavnica/porudzbina/${row.code}?t=${encodeURIComponent(trackingToken(row.id, row.tracking_version))}`,
  }
}

/** Roba na meru daje svoju masu; komadi samo kad je masa upisana. Ako nešto fali, procena je null. */
function estimateWeight(items: ItemRow[]): number | null {
  let grams = 0
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const quantity = Number(item.packed_quantity === null ? item.quantity : item.packed_quantity)
    if (item.unit === 'kg') grams += quantity * 1000
    else if (item.weight_g !== null) grams += quantity * item.weight_g
    else return null
  }
  return items.length ? Math.round(grams) : null
}

/** Pronalazi ID porudžbine po kodu (UNA-1001) — za pretragu u Pultu/Kontrolnoj tabli. */
export async function findOrderIdByCode(code: number): Promise<string | null> {
  const rows = await getSql()<{ id: string }[]>`select id from shop.orders where code = ${code}`
  return rows[0] ? rows[0].id : null
}
