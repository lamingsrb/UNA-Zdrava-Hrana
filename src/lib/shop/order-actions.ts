// Radnje osoblja nad porudžbinom (samo server): koraci, pakovanje, zamene, ispravke podataka,
// račun, naplata otkupnine i povrat. Svaka radnja zaključava red porudžbine i upisuje istoriju.
import { withTransaction, type ShopTx } from './db'
import { ERROR_MESSAGES, ShopError } from './errors'
import { composeAddress, courierDisplayName, formatPhoneDisplay, formatQty, formatRsd, roundQty, roundRsd } from './format'
import { canTransition, isBackward, statusLabel } from './order-status'
import { deliveryPayerFor, getStaffOrder, loadOrderProducts } from './orders'
import { readSettings } from './catalog'
import { addressProblems, type StaffOrderAction } from './validation'
import type { DeliveryMethod, ItemStatus, OrderStatus, StaffOrderDetail, StaffUser, StockStatus, Unit } from './types'

/** Preko ove razlike između poručene i izmerene količine radnica mora izričito da potvrdi. */
export const WEIGHT_TOLERANCE = 0.15

const STATUS_TIMESTAMP: Partial<Record<OrderStatus, string>> = {
  u_pripremi: 'confirmed_at',
  spakovana: 'packed_at',
  poslata: 'shipped_at',
  isporucena: 'delivered_at',
  vracena: 'returned_at',
  otkazana: 'cancelled_at',
}

/** Porudžbina zaključana za izmenu. */
export interface LockedOrder {
  id: string
  code: number
  status: OrderStatus
  delivery_method: DeliveryMethod
  assigned_to: string | null
  assigned_name: string | null
}

/** staff = null: radnju je izveo sistem (npr. Pošta je javila da je paket uručen). */
export async function addEvent(
  tx: ShopTx,
  orderId: string,
  staff: StaffUser | null,
  event: { kind: string; fromStatus?: OrderStatus | null; toStatus?: OrderStatus | null; message?: string | null },
): Promise<void> {
  await tx`
    insert into shop.order_events (order_id, kind, from_status, to_status, message, actor_type, actor_id, actor_name)
    values (
      ${orderId}, ${event.kind}, ${event.fromStatus || null}, ${event.toStatus || null}, ${event.message || null},
      ${staff ? 'staff' : 'system'}, ${staff ? staff.id : null}, ${staff ? staff.displayName : null}
    )
  `
}

export async function lockOrder(tx: ShopTx, orderId: string): Promise<LockedOrder> {
  const rows = await tx<LockedOrder[]>`
    select o.id, o.code, o.status, o.delivery_method, o.assigned_to, s.display_name as assigned_name
    from shop.orders o
    left join shop.staff s on s.id = o.assigned_to
    where o.id = ${orderId}
    for update of o
  `
  if (!rows[0]) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')
  return rows[0]
}

/** Pre „Spakovano": sve stavke su označene, a roba na meru je izmerena (kupac plaća izmerenu težinu). */
async function assertPacked(tx: ShopTx, orderId: string): Promise<void> {
  const rows = await tx<{ ok_count: number; unpicked: number; unweighed: string | null }[]>`
    select count(*) filter (where status = 'ok')::int as ok_count,
           count(*) filter (where status = 'ok' and not picked)::int as unpicked,
           min(name) filter (where status = 'ok' and unit = 'kg' and packed_quantity is null) as unweighed
    from shop.order_items where order_id = ${orderId}
  `
  const check = rows[0]
  if (!check || check.ok_count === 0) {
    throw new ShopError('CONFLICT', 409, 'Nijedan artikal nije na stanju, otkažite porudžbinu i javite kupcu.')
  }
  if (check.unpicked > 0) {
    throw new ShopError(
      'CONFLICT',
      409,
      check.unpicked === 1 ? 'Još jedan artikal nije označen kao spakovan.' : `Još ${check.unpicked} artikala nije označeno kao spakovano.`,
      { unpicked: check.unpicked },
    )
  }
  if (check.unweighed) {
    throw new ShopError('CONFLICT', 409, `Upišite izmerenu težinu za „${check.unweighed}".`, { reason: 'weight' })
  }
}

export async function changeStatus(
  tx: ShopTx,
  order: Pick<LockedOrder, 'id' | 'status' | 'delivery_method'>,
  to: OrderStatus,
  staff: StaffUser | null,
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
  if (!backward && to === 'spakovana') await assertPacked(tx, order.id)

  if (backward) {
    const leftColumn = STATUS_TIMESTAMP[from]
    await tx`
      update shop.orders
      set status = ${to}, updated_at = now()
        ${leftColumn ? tx`, ${tx(leftColumn)} = null` : tx``}
        ${to === 'nova' ? tx`, assigned_to = null` : tx``}
      where id = ${order.id}
    `
    if (from === 'poslata') {
      await tx`
        update shop.shipments set handed_over_at = null, handover_id = null
        where order_id = ${order.id} and state <> 'canceled'
      `
    }
  } else {
    const column = STATUS_TIMESTAMP[to]
    await tx`
      update shop.orders
      set status = ${to}, updated_at = now()
        ${column ? tx`, ${tx(column)} = now()` : tx``}
        ${to === 'u_pripremi' && staff ? tx`, assigned_to = ${staff.id}` : tx``}
        ${to === 'otkazana' ? tx`, cancel_reason = ${reason}` : tx``}
      where id = ${order.id}
    `
    if (to === 'poslata') {
      await tx`
        update shop.shipments set handed_over_at = coalesce(handed_over_at, now())
        where order_id = ${order.id} and state <> 'canceled'
      `
    }
  }
  await addEvent(tx, order.id, staff, {
    kind: 'status',
    fromStatus: from,
    toStatus: to,
    message: to === 'otkazana' ? reason : message || null,
  })
  order.status = to
}

function assertItemsOpen(order: LockedOrder): void {
  if (order.status !== 'nova' && order.status !== 'u_pripremi') {
    throw new ShopError('CONFLICT', 409, 'Artikli se menjaju samo dok je porudžbina u pripremi. Vratite korak ako treba ispravka.')
  }
}

function assertOwner(staff: StaffUser): void {
  if (staff.role !== 'admin') throw new ShopError('FORBIDDEN', 403, 'Ovo može samo vlasnik.')
}

interface LockedItem {
  id: string
  product_id: number | null
  name: string
  unit: Unit
  status: ItemStatus
  quantity: number
  position: number
}

async function loadItem(tx: ShopTx, orderId: string, itemId: string): Promise<LockedItem> {
  const rows = await tx<LockedItem[]>`
    select id, product_id, name, unit, status, quantity, position from shop.order_items where id = ${itemId} and order_id = ${orderId}
  `
  if (!rows[0]) throw new ShopError('NOT_FOUND', 404, 'Stavka nije pronađena u ovoj porudžbini.')
  return rows[0]
}

/** Dodaje artikal iz kataloga po ceni koja važi sada (zamena ili dopuna). */
async function insertItem(
  tx: ShopTx,
  order: LockedOrder,
  input: { productId: number; quantity: number; replaces: LockedItem | null },
): Promise<string> {
  const products = await loadOrderProducts(tx, [input.productId])
  const product = products[0]
  if (!product) throw new ShopError('INVALID_CART', 409, 'Izabrani artikal nije u ponudi.')
  if (order.delivery_method === 'kurir' && product.pickup_only) {
    throw new ShopError('PICKUP_ONLY_ITEMS', 409, `„${product.name}" može samo da se preuzme u radnji.`)
  }
  const quantity = roundQty(input.quantity)
  if (product.unit === 'kom' && !Number.isInteger(quantity)) {
    throw new ShopError('INVALID_INPUT', 400, 'Za ovaj artikal upišite ceo broj komada.')
  }
  const last = await tx<{ position: number }[]>`
    select coalesce(max(position), 0)::int as position from shop.order_items where order_id = ${order.id}
  `
  await tx`
    insert into shop.order_items (order_id, product_id, position, sku, barcode, name, pos_name, unit, unit_price, quantity, line_total, replaces_item_id)
    values (
      ${order.id}, ${product.id}, ${input.replaces ? input.replaces.position : (last[0] ? last[0].position : 0) + 1}, ${product.sku},
      ${product.barcode}, ${product.name}, ${product.pos_name}, ${product.unit}, ${Number(product.price)}, ${quantity},
      ${roundRsd(Number(product.price) * quantity)}, ${input.replaces ? input.replaces.id : null}
    )
  `
  return `${product.name}, ${formatQty(quantity, product.unit)}`
}

/** Šta se tačno promenilo, za istoriju: „Telefon: 064… → 065…". */
function describeChanges(pairs: [string, string | null, string | null][]): string {
  return pairs
    .filter((p) => (p[1] || '') !== (p[2] || ''))
    .map((p) => `${p[0]}: ${p[1] || 'prazno'} → ${p[2] || 'prazno'}`)
    .join('; ')
    .slice(0, 900)
}

type DetailsAction = Extract<StaffOrderAction, { action: 'details' }>

async function editDetails(tx: ShopTx, order: LockedOrder, action: DetailsAction, staff: StaffUser): Promise<void> {
  if (order.status !== 'nova' && order.status !== 'u_pripremi' && order.status !== 'spakovana') {
    throw new ShopError('CONFLICT', 409, 'Podaci se menjaju samo dok paket nije predat kuriru.')
  }
  const kurir = action.deliveryMethod === 'kurir'
  if (kurir) {
    const problem = addressProblems(action)[0]
    if (problem) throw new ShopError('INVALID_INPUT', 400, problem.message, { field: problem.field })
  }
  const registered = await tx<{ id: string }[]>`
    select id from shop.shipments
    where order_id = ${order.id} and carrier = 'post_express' and state in ('queued', 'preparing', 'submitting', 'saved', 'review')
  `
  if (registered[0]) {
    throw new ShopError('CONFLICT', 409, 'Pošiljka je već upisana kod Pošte. Prvo je poništite u delu „Paket", pa ispravite podatke.')
  }
  const before = (
    await tx<
      {
        first_name: string
        last_name: string
        phone: string
        phone2: string | null
        address: string | null
        city: string | null
        postal_code: string | null
      }[]
    >`select first_name, last_name, phone, phone2, address, city, postal_code from shop.orders where id = ${order.id}`
  )[0]
  const address = kurir ? composeAddress(action.street, action.houseNumber, action.addressExtra) : null
  const methodChanged = action.deliveryMethod !== order.delivery_method
  const settings = await readSettings(tx)
  if (methodChanged && kurir) {
    const blocked = await tx<{ name: string }[]>`
      select i.name from shop.order_items i join shop.products p on p.id = i.product_id
      where i.order_id = ${order.id} and i.status = 'ok' and p.pickup_only limit 1
    `
    if (blocked[0]) throw new ShopError('PICKUP_ONLY_ITEMS', 409, `„${blocked[0].name}" ne može kurirom, samo u radnji.`)
  }
  const fee = kurir ? settings.deliveryFee : 0
  await tx`
    update shop.orders
    set first_name = ${action.firstName}, last_name = ${action.lastName}, phone = ${action.phone}, phone2 = ${action.phone2},
        delivery_method = ${action.deliveryMethod}, address = ${address},
        street = ${kurir ? action.street : null}, house_number = ${kurir ? action.houseNumber : null},
        address_extra = ${kurir ? action.addressExtra : null}, city = ${kurir ? action.city : null},
        postal_code = ${kurir ? action.postalCode : null},
        address_status = null, address_message = null, address_resolved = null, address_checked_at = null, updated_at = now()
        ${
          methodChanged
            ? tx`, delivery_fee = ${fee}, delivery_payer = ${deliveryPayerFor(action.deliveryMethod, fee)},
                 payment_method = ${kurir ? 'pouzece' : 'u_radnji'}, courier_name = ${kurir ? courierDisplayName(settings.courierName) : null}`
            : tx``
        }
    where id = ${order.id}
  `
  if (methodChanged) {
    if (!kurir) await tx`update shop.shipments set state = 'canceled' where order_id = ${order.id} and state <> 'canceled'`
    await tx`select shop.recalc_order(${order.id}::uuid)`
  }
  const changes = describeChanges([
    ['Ime', `${before.first_name} ${before.last_name}`, `${action.firstName} ${action.lastName}`],
    ['Telefon', formatPhoneDisplay(before.phone), formatPhoneDisplay(action.phone)],
    ['Drugi telefon', before.phone2 && formatPhoneDisplay(before.phone2), action.phone2 && formatPhoneDisplay(action.phone2)],
    ['Isporuka', order.delivery_method, action.deliveryMethod],
    ['Adresa', before.address, address],
    ['Mesto', before.city, kurir ? action.city : null],
    ['Poštanski broj', before.postal_code, kurir ? action.postalCode : null],
  ])
  if (changes) await addEvent(tx, order.id, staff, { kind: 'details', message: changes })
}

type ReturnAction = Extract<StaffOrderAction, { action: 'return_items' }>

async function returnItems(tx: ShopTx, order: LockedOrder, action: ReturnAction, staff: StaffUser): Promise<void> {
  if (order.status !== 'poslata' && order.status !== 'isporucena') {
    throw new ShopError('CONFLICT', 409, 'Povrat se upisuje tek kad je porudžbina poslata ili preuzeta.')
  }
  const parts: string[] = []
  for (let i = 0; i < action.items.length; i++) {
    const wanted = action.items[i]
    const rows = await tx<{ name: string; unit: Unit; sent: number; returned: number }[]>`
      select name, unit, coalesce(packed_quantity, quantity) as sent, coalesce(returned_quantity, 0) as returned
      from shop.order_items where id = ${wanted.itemId} and order_id = ${order.id} and status = 'ok'
    `
    const item = rows[0]
    if (!item) throw new ShopError('NOT_FOUND', 404, 'Artikal nije bio u ovoj isporuci.')
    const total = roundQty(Number(item.returned) + wanted.quantity)
    if (total > Number(item.sent) + 1e-9) {
      throw new ShopError('INVALID_INPUT', 400, `Za „${item.name}" poslato je ${formatQty(Number(item.sent), item.unit)}, ne može da se vrati više.`)
    }
    await tx`update shop.order_items set returned_quantity = ${total} where id = ${wanted.itemId}`
    parts.push(`${item.name} ${formatQty(wanted.quantity, item.unit)}`)
  }
  const refund = roundRsd(action.refundAmount)
  await tx`
    update shop.orders set refund_amount = coalesce(refund_amount, 0) + ${refund}, updated_at = now() where id = ${order.id}
  `
  await tx`
    insert into shop.claims (order_id, kind, status, description, resolution, refund_amount, resolved_at, created_by, created_by_name)
    values (${order.id}, 'povrat', 'resena', ${`${parts.join(', ')}. Razlog: ${action.reason}`.slice(0, 2000)},
            ${refund > 0 ? `Vraćeno kupcu ${formatRsd(refund)}` : 'Bez vraćanja novca'}, ${refund}, now(), ${staff.id}, ${staff.displayName})
  `
  await addEvent(tx, order.id, staff, {
    kind: 'return',
    message: `Vraćeno: ${parts.join(', ')}${refund > 0 ? `, kupcu vraćeno ${formatRsd(refund)}` : ''}`.slice(0, 900),
  })
  const left = await tx<{ n: number }[]>`
    select count(*)::int as n from shop.order_items
    where order_id = ${order.id} and status = 'ok' and coalesce(returned_quantity, 0) < coalesce(packed_quantity, quantity)
  `
  if (left[0] && left[0].n === 0) await changeStatus(tx, order, 'vracena', staff, null, 'Vraćena je cela porudžbina')
}

const STOCK_TEXT: Record<StockStatus, string> = { na_stanju: 'ponovo na stanju', malo: 'ima još malo', nema: 'nema na stanju' }

export interface ActionResult {
  order: StaffOrderDetail
  /** izmenjeno je stanje artikla, pa izlog treba osvežiti */
  catalogChanged: boolean
}

/**
 * Jedna radnja radnice/vlasnika nad porudžbinom. Vraća svež detalj porudžbine.
 * Stavke se menjaju samo dok je porudžbina "nova" ili "u pripremi"; prva izmena stavke na novoj
 * porudžbini je automatski prebacuje u "u pripremi".
 */
export async function applyStaffAction(orderId: string, action: StaffOrderAction, staff: StaffUser): Promise<ActionResult> {
  let catalogChanged = false
  await withTransaction(async (tx) => {
    const order = await lockOrder(tx, orderId)
    const touch = () => tx`update shop.orders set updated_at = now() where id = ${orderId}`
    const startWork = async () => {
      if (order.status === 'nova') await changeStatus(tx, order, 'u_pripremi', staff, null, 'Počelo pakovanje')
    }

    switch (action.action) {
      case 'set_status': {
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

      case 'item_picked': {
        assertItemsOpen(order)
        const item = await loadItem(tx, orderId, action.itemId)
        if (item.status !== 'ok' && action.picked) throw new ShopError('CONFLICT', 409, 'Stavka je označena da je nema na stanju.')
        await startWork()
        await tx`
          update shop.order_items
          set picked = ${action.picked}, picked_at = ${action.picked ? tx`now()` : null}, picked_by = ${action.picked ? staff.id : null}
          where id = ${item.id}
        `
        await touch()
        return
      }

      case 'item_missing': {
        assertItemsOpen(order)
        const item = await loadItem(tx, orderId, action.itemId)
        await startWork()
        if (action.missing) {
          await tx`
            update shop.order_items set status = 'nedostaje', picked = false, picked_at = null, picked_by = null where id = ${item.id}
          `
        } else {
          // vraćena stavka poništava svoju zamenu
          await tx`delete from shop.order_items where replaces_item_id = ${item.id}`
          await tx`update shop.order_items set status = 'ok' where id = ${item.id}`
        }
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, {
          kind: 'item_missing',
          message: action.missing ? `Nema na stanju: ${item.name}` : `Ponovo na stanju: ${item.name}`,
        })
        return
      }

      case 'item_weight': {
        assertItemsOpen(order)
        const item = await loadItem(tx, orderId, action.itemId)
        const ordered = Number(item.quantity)
        const packed = action.packedQuantity === null ? null : roundQty(action.packedQuantity)
        // posle zaokruživanja (npr. 0,0004 kg → 0) baza bi odbila red sa 500; ovo je greška unosa
        if (packed !== null && !(packed > 0)) throw new ShopError('INVALID_INPUT', 400, 'Upišite količinu veću od nule.')
        if (packed !== null && item.unit === 'kom') {
          if (!Number.isInteger(packed)) throw new ShopError('INVALID_INPUT', 400, 'Upišite ceo broj komada.')
          if (packed > ordered) throw new ShopError('INVALID_INPUT', 400, `Poručeno je ${formatQty(ordered, 'kom')}. Za više dodajte artikal.`)
        }
        if (packed !== null && item.unit === 'kg' && !action.confirmed && Math.abs(packed - ordered) > ordered * WEIGHT_TOLERANCE + 0.0005) {
          throw new ShopError(
            'CONFLICT',
            409,
            `Poručeno je ${formatQty(ordered, 'kg')}, a upisano ${formatQty(packed, 'kg')}. Proverite vagu pa potvrdite.`,
            { reason: 'weight_check', ordered, packed },
          )
        }
        await startWork()
        await tx`
          update shop.order_items
          set packed_quantity = ${packed}, line_total = round(unit_price * coalesce(${packed}::numeric, quantity))
          where id = ${item.id}
        `
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, {
          kind: 'item_weight',
          message:
            packed === null
              ? `Vraćena poručena količina: ${item.name}`
              : `${item.unit === 'kg' ? 'Izmereno' : 'Spakovano'}: ${item.name}, ${formatQty(packed, item.unit)} (poručeno ${formatQty(ordered, item.unit)})`,
        })
        return
      }

      case 'item_replace': {
        assertItemsOpen(order)
        const item = await loadItem(tx, orderId, action.itemId)
        if (item.product_id === action.productId) throw new ShopError('INVALID_INPUT', 400, 'Izaberite drugi artikal za zamenu.')
        await startWork()
        await tx`delete from shop.order_items where replaces_item_id = ${item.id}`
        await tx`
          update shop.order_items set status = 'nedostaje', picked = false, picked_at = null, picked_by = null where id = ${item.id}
        `
        const added = await insertItem(tx, order, { productId: action.productId, quantity: action.quantity, replaces: item })
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, { kind: 'item_replace', message: `Umesto „${item.name}" ide ${added}` })
        return
      }

      case 'item_add': {
        assertItemsOpen(order)
        await startWork()
        const added = await insertItem(tx, order, { productId: action.productId, quantity: action.quantity, replaces: null })
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, { kind: 'item_add', message: `Dodato: ${added}` })
        return
      }

      case 'item_stock': {
        const item = await loadItem(tx, orderId, action.itemId)
        if (item.product_id === null) throw new ShopError('NOT_FOUND', 404, 'Artikal više nije u katalogu.')
        await tx`update shop.products set stock_status = ${action.stockStatus} where id = ${item.product_id}`
        await tx`
          insert into shop.audit_log (actor_id, actor_name, action, entity, entity_id, details)
          values (${staff.id}, ${staff.displayName}, 'proizvod.stanje', 'product', ${String(item.product_id)},
                  ${tx.json({ naziv: item.name, stanje: action.stockStatus, izvor: `porudžbina ${order.code}` })})
        `
        await addEvent(tx, orderId, staff, { kind: 'item_stock', message: `U prodavnici: ${item.name}, ${STOCK_TEXT[action.stockStatus]}` })
        catalogChanged = true
        return
      }

      case 'details':
        await editDetails(tx, order, action, staff)
        return

      case 'delivery_fee': {
        assertOwner(staff)
        if (order.delivery_method !== 'kurir') throw new ShopError('CONFLICT', 409, 'Lično preuzimanje nema dostavu.')
        if (order.status === 'isporucena' || order.status === 'vracena' || order.status === 'otkazana') {
          throw new ShopError('CONFLICT', 409, 'Porudžbina je završena, dostava više ne može da se menja.')
        }
        const fee = action.deliveryFee === null ? null : roundRsd(action.deliveryFee)
        await tx`
          update shop.orders set delivery_fee = ${fee}, delivery_payer = ${deliveryPayerFor('kurir', fee)} where id = ${orderId}
        `
        await tx`select shop.recalc_order(${orderId}::uuid)`
        await addEvent(tx, orderId, staff, {
          kind: 'delivery_fee',
          message: fee === null ? 'Dostavu plaća kupac kuriru' : fee === 0 ? 'Dostava je na teret radnje' : `Dostava ${formatRsd(fee)}`,
        })
        return
      }

      case 'receipt':
        await tx`
          update shop.orders
          set receipt_at = ${action.done ? tx`coalesce(receipt_at, now())` : null},
              receipt_number = ${action.done ? action.receiptNumber : null}, updated_at = now()
          where id = ${orderId}
        `
        await addEvent(tx, orderId, staff, {
          kind: 'receipt',
          message: action.done ? `Račun iskucan${action.receiptNumber ? `, broj ${action.receiptNumber}` : ''}` : 'Poništena oznaka računa',
        })
        return

      case 'cod_paid': {
        assertOwner(staff)
        await tx`
          update shop.orders
          set cod_paid_amount = ${action.paidAt === null ? null : action.amount === null ? tx`total` : roundRsd(action.amount)},
              cod_paid_at = ${action.paidAt}, updated_at = now()
          where id = ${orderId}
        `
        await addEvent(tx, orderId, staff, {
          kind: 'cod',
          message: action.paidAt === null ? 'Poništena uplata otkupnine' : `Otkupnina uplaćena ${action.paidAt.split('-').reverse().join('.')}.`,
        })
        return
      }

      case 'restore': {
        assertOwner(staff)
        if (order.status !== 'otkazana' && order.status !== 'vracena') {
          throw new ShopError('CONFLICT', 409, 'Vraća se samo otkazana ili vraćena porudžbina.')
        }
        const last = await tx<{ from_status: OrderStatus | null }[]>`
          select from_status from shop.order_events
          where order_id = ${orderId} and kind = 'status' and to_status = ${order.status} order by id desc limit 1
        `
        const target = (last[0] && last[0].from_status) || 'nova'
        const column = STATUS_TIMESTAMP[order.status]
        await tx`
          update shop.orders
          set status = ${target}, cancel_reason = null, updated_at = now() ${column ? tx`, ${tx(column)} = null` : tx``}
          where id = ${orderId}
        `
        await addEvent(tx, orderId, staff, {
          kind: 'status',
          fromStatus: order.status,
          toStatus: target,
          message: `Vraćena u „${statusLabel(target, order.delivery_method)}": ${action.reason}`,
        })
        return
      }

      case 'return_items':
        await returnItems(tx, order, action, staff)
        return

      case 'courier': {
        await tx`
          update shop.orders
          set courier_name = ${action.courierName}, tracking_number = ${action.trackingNumber}, updated_at = now()
          where id = ${orderId}
        `
        await tx`
          update shop.shipments set tracking_number = ${action.trackingNumber}
          where order_id = ${orderId} and carrier = 'rucno' and state = 'saved'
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

      case 'note':
        await tx`update shop.orders set internal_note = ${action.internalNote}, updated_at = now() where id = ${orderId}`
        await addEvent(tx, orderId, staff, { kind: 'note', message: 'Izmenjena interna napomena' })
        return

      case 'assign': {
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

      case 'new_link':
        assertOwner(staff)
        await tx`update shop.orders set tracking_version = tracking_version + 1, updated_at = now() where id = ${orderId}`
        await addEvent(tx, orderId, staff, { kind: 'link', message: 'Poništen stari link za praćenje' })
        return

      case 'anonymize': {
        assertOwner(staff)
        const done = await tx<{ ok: boolean }[]>`select shop.anonymize_order(${orderId}::uuid) as ok`
        if (!done[0] || !done[0].ok) {
          throw new ShopError('CONFLICT', 409, 'Lični podaci se brišu tek kad je porudžbina završena, i to jednom.')
        }
        await addEvent(tx, orderId, staff, { kind: 'privacy', message: 'Obrisani lični podaci kupca' })
        return
      }
    }
  })

  const detail = await getStaffOrder(orderId)
  if (!detail) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')
  return { order: detail, catalogChanged }
}
