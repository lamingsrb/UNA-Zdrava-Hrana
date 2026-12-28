// Slanje (samo server): podešavanja kurira, pošiljke, predaja kuriru, otkupnina i kretanje paketa.
// Sa Poštinim servisom ne razgovara aplikacija nego posrednik (bridge.ts, posrednik/), jer kontejner
// prodavnice nema izlaz na internet. Bez veze sa Poštom sve radi ručno: broj pošiljke upisuje radnica.
import { getSql, iso, isoRequired, isUniqueViolation, withTransaction, type ShopDb, type ShopTx } from './db'
import { ShopError } from './errors'
import { belgradeDay, courierDisplayName, formatRsd, formatWeight, orderCodeLabel } from './format'
import { addEvent, changeStatus, lockOrder } from './order-actions'
import { getStaffOrder, listStaffOrders, trackingLink } from './orders'
import { countPushDevices } from './push'
import type { ShippingSettingsInput } from './validation'
import type { Carrier, ShipmentState, StaffOrderDetail, StaffOrderListItem, StaffUser } from './types'

// ---------- podešavanja ----------

export interface ShippingSettings {
  carrier: Carrier
  trackingUrlTemplate: string | null
  defaultWeightG: number
  maxWeightG: number
  contentText: string
  senderName: string | null
  senderContact: string | null
  senderPhone: string | null
  senderStreet: string | null
  senderNumber: string | null
  senderPostal: string | null
  senderCity: string | null
  codAccount: string | null
  paymentCode: string
  courierPickup: boolean
  codDueDays: number
  notifyNewOrders: boolean
  updatedAt: string
}

interface ShippingSettingsRow {
  carrier: Carrier
  tracking_url_template: string | null
  default_weight_g: number
  max_weight_g: number
  content_text: string
  sender_name: string | null
  sender_contact: string | null
  sender_phone: string | null
  sender_street: string | null
  sender_number: string | null
  sender_postal: string | null
  sender_city: string | null
  cod_account: string | null
  payment_code: string
  courier_pickup: boolean
  cod_due_days: number
  notify_new_orders: boolean
  updated_at: Date
}

export async function readShippingSettings(db: ShopDb = getSql()): Promise<ShippingSettings> {
  const rows = await db<ShippingSettingsRow[]>`
    select carrier, tracking_url_template, default_weight_g, max_weight_g, content_text, sender_name, sender_contact,
           sender_phone, sender_street, sender_number, sender_postal, sender_city, cod_account, payment_code,
           courier_pickup, cod_due_days, notify_new_orders, updated_at
    from shop.shipping_settings where id
  `
  const row = rows[0]
  if (!row) throw new Error('shop.shipping_settings nema red (migracija nije primenjena?)')
  return {
    carrier: row.carrier,
    trackingUrlTemplate: row.tracking_url_template,
    defaultWeightG: row.default_weight_g,
    maxWeightG: row.max_weight_g,
    contentText: row.content_text,
    senderName: row.sender_name,
    senderContact: row.sender_contact,
    senderPhone: row.sender_phone,
    senderStreet: row.sender_street,
    senderNumber: row.sender_number,
    senderPostal: row.sender_postal,
    senderCity: row.sender_city,
    codAccount: row.cod_account,
    paymentCode: row.payment_code,
    courierPickup: row.courier_pickup,
    codDueDays: row.cod_due_days,
    notifyNewOrders: row.notify_new_orders,
    updatedAt: isoRequired(row.updated_at),
  }
}

/** Šta još nedostaje da bi Pošta mogla da primi pošiljku (prazno = može). */
export function missingForPost(s: ShippingSettings): string[] {
  const out: string[] = []
  if (!s.senderName) out.push('naziv pošiljaoca')
  if (!s.senderPhone) out.push('telefon pošiljaoca')
  if (!s.senderStreet || !s.senderNumber || !s.senderPostal || !s.senderCity) out.push('adresa radnje')
  if (!s.codAccount) out.push('račun za otkupninu')
  return out
}

export async function updateShippingSettings(input: ShippingSettingsInput, staff: StaffUser): Promise<ShippingSettings> {
  return withTransaction(async (tx) => {
    const before = await readShippingSettings(tx)
    const next: ShippingSettings = { ...before, ...input }
    if (input.carrier === 'post_express') {
      const missing = missingForPost(next)
      if (missing.length) {
        throw new ShopError('INVALID_INPUT', 400, `Pre uključivanja Pošte upišite: ${missing.join(', ')}.`, { missing })
      }
    }
    await tx`
      update shop.shipping_settings
      set carrier = ${input.carrier}, tracking_url_template = ${input.trackingUrlTemplate}, default_weight_g = ${input.defaultWeightG},
          max_weight_g = ${input.maxWeightG}, content_text = ${input.contentText}, sender_name = ${input.senderName},
          sender_contact = ${input.senderContact}, sender_phone = ${input.senderPhone}, sender_street = ${input.senderStreet},
          sender_number = ${input.senderNumber}, sender_postal = ${input.senderPostal}, sender_city = ${input.senderCity},
          cod_account = ${input.codAccount}, payment_code = ${input.paymentCode}, courier_pickup = ${input.courierPickup},
          cod_due_days = ${input.codDueDays}, notify_new_orders = ${input.notifyNewOrders}, updated_at = now(), updated_by = ${staff.id}
      where id
    `
    const changed: Record<string, { pre: string; posle: string }> = {}
    const keys = Object.keys(input) as (keyof ShippingSettingsInput)[]
    keys.forEach((key) => {
      if (before[key] !== input[key]) changed[key] = { pre: String(before[key] ?? ''), posle: String(input[key] ?? '') }
    })
    if (Object.keys(changed).length) {
      await tx`
        insert into shop.audit_log (actor_id, actor_name, action, entity, entity_id, details)
        values (${staff.id}, ${staff.displayName}, 'slanje.podesavanja', 'settings', 'slanje', ${tx.json(changed)})
      `
    }
    return readShippingSettings(tx)
  })
}

export type IntegrationName = 'posta' | 'obavestenja' | 'posrednik'

export interface IntegrationState {
  state: 'nije_povezano' | 'povezano' | 'greska'
  message: string | null
  checkedAt: string | null
}

const OFFLINE: IntegrationState = { state: 'nije_povezano', message: null, checkedAt: null }

/** Stanje veza kako ih je javio posrednik; bez javljanja duže od 10 minuta veza se računa kao prekinuta. */
export async function readIntegrations(db: ShopDb = getSql()): Promise<Record<IntegrationName, IntegrationState>> {
  const rows = await db<{ name: IntegrationName; state: IntegrationState['state']; message: string | null; checked_at: Date }[]>`
    select name, state, message, checked_at from shop.integration_state
  `
  const out: Record<IntegrationName, IntegrationState> = { posta: OFFLINE, obavestenja: OFFLINE, posrednik: OFFLINE }
  rows.forEach((r) => {
    const silent = Date.now() - new Date(r.checked_at).getTime() > 10 * 60000
    out[r.name] = {
      state: silent && r.state === 'povezano' ? 'greska' : r.state,
      message: silent && r.state === 'povezano' ? 'Posrednik se ne javlja duže od 10 minuta.' : r.message,
      checkedAt: iso(r.checked_at),
    }
  })
  // obaveštenja: dovoljan je jedan prijavljen telefon, a šalje ih posrednik
  const devices = await countPushDevices()
  if (devices > 0 && out.posrednik.state === 'povezano') {
    out.obavestenja = { state: 'povezano', message: `Prijavljenih uređaja: ${devices}`, checkedAt: out.posrednik.checkedAt }
  } else if (out.obavestenja.state !== 'povezano') {
    out.obavestenja = {
      state: devices > 0 ? 'greska' : 'nije_povezano',
      message: devices > 0 ? 'Uređaji su prijavljeni, ali posrednik ne radi.' : 'Nijedan telefon još nije prijavljen.',
      checkedAt: out.obavestenja.checkedAt,
    }
  }
  return out
}

// ---------- pošiljka ----------

interface ShipmentRow {
  id: string
  order_id: string
  carrier: Carrier
  state: ShipmentState
  tracking_number: string | null
  handed_over_at: Date | null
}

async function lockShipment(tx: ShopTx, shipmentId: string): Promise<ShipmentRow> {
  const rows = await tx<ShipmentRow[]>`
    select id, order_id, carrier, state, tracking_number, handed_over_at from shop.shipments where id = ${shipmentId} for update
  `
  if (!rows[0]) throw new ShopError('NOT_FOUND', 404, 'Pošiljka nije pronađena.')
  return rows[0]
}

/** Poštini brojevi se pišu velikim slovima bez razmaka; ostale kurire ne prepravljamo osim razmaka. */
function cleanNumber(value: string | null): string | null {
  if (!value) return null
  const compact = value.replace(/\s+/g, '').toUpperCase()
  return compact || null
}

async function externalId(tx: ShopTx, orderId: string, code: number): Promise<string> {
  const rows = await tx<{ n: number }[]>`
    select count(*)::int as n from shop.shipments
    where order_id = ${orderId} and carrier = 'post_express' and (manifest_id is not null or state in ('saved', 'review', 'canceled'))
  `
  const used = rows[0] ? rows[0].n : 0
  return used === 0 ? `UNA-${code}` : `UNA-${code}-${used + 1}`
}

export interface NewShipment {
  orderId: string
  weightG: number
  parcels: number
  note: string | null
  trackingNumber: string | null
}

async function insertShipment(tx: ShopTx, input: NewShipment, staff: StaffUser): Promise<string> {
  const order = await lockOrder(tx, input.orderId)
  const label = orderCodeLabel(order.code)
  if (order.delivery_method !== 'kurir') throw new ShopError('CONFLICT', 409, `${label} je za lično preuzimanje, bez kurira.`)
  if (order.status !== 'spakovana' && order.status !== 'poslata') {
    throw new ShopError('CONFLICT', 409, `${label} još nije spakovana. Prvo označite „Spakovano", pa napravite paket.`)
  }
  const settings = await readShippingSettings(tx)
  if (input.weightG / input.parcels > settings.maxWeightG) {
    throw new ShopError('INVALID_INPUT', 400, `Jedan paket može do ${formatWeight(settings.maxWeightG)}. Podelite porudžbinu na više paketa.`)
  }
  const money = (
    await tx<{ total: number; subtotal: number; payment_method: string }[]>`
      select total, subtotal, payment_method from shop.orders where id = ${order.id}
    `
  )[0]
  const cod = money.payment_method === 'pouzece' ? Math.round(Number(money.total)) : 0
  const number = cleanNumber(input.trackingNumber)
  const byPost = settings.carrier === 'post_express' && !number
  if (byPost && input.parcels > 1) {
    throw new ShopError('INVALID_INPUT', 400, 'Preko Pošte za sada ide jedan paket po porudžbini. Za više paketa upišite broj ručno.')
  }
  try {
    const rows = await tx<{ id: string }[]>`
      insert into shop.shipments (
        order_id, carrier, state, external_id, tracking_number, weight_g, parcels, cod_amount, goods_amount, note,
        handed_over_at, created_by, created_by_name
      ) values (
        ${order.id}, ${byPost ? 'post_express' : 'rucno'}, ${byPost ? 'queued' : 'saved'}, ${await externalId(tx, order.id, order.code)},
        ${number}, ${input.weightG}, ${input.parcels}, ${cod}, ${Math.round(Number(money.subtotal))}, ${input.note},
        ${order.status === 'poslata' ? tx`now()` : null}, ${staff.id}, ${staff.displayName}
      )
      returning id
    `
    await tx`
      update shop.orders
      set tracking_number = ${number}, updated_at = now()
        ${byPost ? tx`, courier_name = 'Post Express'` : tx``}
      where id = ${order.id}
    `
    await addEvent(tx, order.id, staff, {
      kind: 'shipment',
      message: `Paket: ${formatWeight(input.weightG)}${input.parcels > 1 ? `, ${input.parcels} paketa` : ''}${
        cod ? `, otkupnina ${formatRsd(cod)}` : ''
      }${number ? `, broj ${number}` : byPost ? ', prijava kod Pošte' : ''}`,
    })
    return rows[0].id
  } catch (err) {
    if (isUniqueViolation(err, 'shipments_one_live_idx')) {
      throw new ShopError('CONFLICT', 409, `${label} već ima paket. Poništite ga ako pravite nov.`)
    }
    if (isUniqueViolation(err, 'shipments_number_idx')) throw duplicateNumber()
    throw err
  }
}

function duplicateNumber(): ShopError {
  return new ShopError('CONFLICT', 409, 'Ovaj broj pošiljke je već upisan na drugoj porudžbini.', { field: 'trackingNumber' })
}

async function freshOrder(orderId: string): Promise<StaffOrderDetail> {
  const order = await getStaffOrder(orderId)
  if (!order) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')
  return order
}

export async function createShipment(input: NewShipment, staff: StaffUser): Promise<StaffOrderDetail> {
  await withTransaction((tx) => insertShipment(tx, input, staff))
  return freshOrder(input.orderId)
}

export type ShipmentAction =
  | { action: 'number'; trackingNumber: string | null }
  | { action: 'retry' }
  | { action: 'cancel' }

export async function applyShipmentAction(shipmentId: string, action: ShipmentAction, staff: StaffUser): Promise<StaffOrderDetail> {
  const orderId = await withTransaction(async (tx) => {
    const owner = await tx<{ order_id: string }[]>`select order_id from shop.shipments where id = ${shipmentId}`
    if (!owner[0]) throw new ShopError('NOT_FOUND', 404, 'Pošiljka nije pronađena.')
    // porudžbina se uvek zaključava pre pošiljke, isto kao u ostalim radnjama
    const order = await lockOrder(tx, owner[0].order_id)
    const shipment = await lockShipment(tx, shipmentId)

    if (action.action === 'number') {
      if (shipment.carrier !== 'rucno') throw new ShopError('CONFLICT', 409, 'Broj ove pošiljke dodeljuje Pošta.')
      if (order.status !== 'spakovana' && order.status !== 'poslata') {
        throw new ShopError('CONFLICT', 409, 'Broj pošiljke se menja samo dok porudžbina nije završena.')
      }
      const number = cleanNumber(action.trackingNumber)
      try {
        await tx`update shop.shipments set tracking_number = ${number} where id = ${shipmentId}`
      } catch (err) {
        if (isUniqueViolation(err, 'shipments_number_idx')) throw duplicateNumber()
        throw err
      }
      await tx`update shop.orders set tracking_number = ${number}, updated_at = now() where id = ${order.id}`
      await addEvent(tx, order.id, staff, { kind: 'shipment', message: number ? `Broj pošiljke ${number}` : 'Obrisan broj pošiljke' })
      return order.id
    }

    if (action.action === 'retry') {
      if (shipment.state !== 'failed' && shipment.state !== 'review') {
        throw new ShopError('CONFLICT', 409, 'Ponavlja se samo pošiljka koju Pošta nije primila.')
      }
      // iznos i masa se uzimaju iznova: porudžbina je u međuvremenu možda ispravljena
      await tx`
        update shop.shipments sh
        set state = 'queued', error_code = null, error_message = null, claimed_at = null,
            cod_amount = case when o.payment_method = 'pouzece' then round(o.total) else 0 end, goods_amount = round(o.subtotal)
        from shop.orders o where o.id = sh.order_id and sh.id = ${shipmentId}
      `
      await addEvent(tx, order.id, staff, { kind: 'shipment', message: 'Ponovo poslato Pošti' })
      return order.id
    }

    if (shipment.handed_over_at) throw new ShopError('CONFLICT', 409, 'Paket je već predat kuriru i ne može da se poništi.')
    if (shipment.state === 'preparing' || shipment.state === 'submitting') {
      throw new ShopError('CONFLICT', 409, 'Pošta upravo obrađuje ovu pošiljku. Sačekajte minut.')
    }
    await tx`update shop.shipments set state = 'canceled' where id = ${shipmentId}`
    await tx`update shop.orders set tracking_number = null, updated_at = now() where id = ${order.id}`
    await addEvent(tx, order.id, staff, {
      kind: 'shipment',
      message: shipment.tracking_number ? `Poništen paket ${shipment.tracking_number}` : 'Poništen paket',
    })
    return order.id
  })
  return freshOrder(orderId)
}

// ---------- predaja kuriru ----------

export interface HandoverView {
  id: number
  courierName: string | null
  parcels: number
  codTotal: number
  createdByName: string | null
  createdAt: string
}

export interface HandoverRow {
  code: number
  name: string
  city: string | null
  address: string | null
  postalCode: string | null
  phone: string
  trackingNumber: string | null
  weightG: number
  parcels: number
  codAmount: number
}

/** Svi izabrani paketi prelaze u „Poslata" i dobijaju jedan spisak za potpis kurira. */
export async function handOver(orderIds: string[], courierName: string | null, staff: StaffUser): Promise<number> {
  return withTransaction(async (tx) => {
    const settings = await readShippingSettings(tx)
    const shop = (await tx<{ courier_name: string }[]>`select courier_name from shop.settings where id`)[0]
    const courier = courierName || (settings.carrier === 'post_express' ? 'Post Express' : courierDisplayName(shop && shop.courier_name))
    const created = await tx<{ id: number }[]>`
      insert into shop.handovers (courier_name, created_by, created_by_name) values (${courier}, ${staff.id}, ${staff.displayName}) returning id
    `
    const handoverId = created[0].id
    // uvek istim redom, da dve istovremene predaje ne čekaju jedna drugu
    const ordered = Array.from(new Set(orderIds)).sort()
    for (let i = 0; i < ordered.length; i++) {
      const order = await lockOrder(tx, ordered[i])
      const label = orderCodeLabel(order.code)
      if (order.delivery_method !== 'kurir') throw new ShopError('CONFLICT', 409, `${label} je za lično preuzimanje.`)
      if (order.status !== 'spakovana') {
        throw new ShopError('CONFLICT', 409, `${label} više nije u koraku „Spakovana". Osvežite spisak.`, { code: order.code })
      }
      const live = await tx<{ id: string; state: string }[]>`
        select id, state from shop.shipments
        where order_id = ${order.id} and state <> 'canceled' order by (state = 'failed'), created_at desc limit 1
      `
      let shipmentId = live[0] && live[0].state === 'saved' ? live[0].id : null
      if (live[0] && !shipmentId) {
        throw new ShopError('CONFLICT', 409, `${label}: Pošta još nije primila pošiljku. Rešite to ili je izostavite iz predaje.`, {
          code: order.code,
        })
      }
      if (!shipmentId) {
        if (settings.carrier === 'post_express') {
          throw new ShopError('CONFLICT', 409, `${label} nema paket. Upišite masu i napravite adresnicu pre predaje.`, { code: order.code })
        }
        shipmentId = await insertShipment(
          tx,
          { orderId: order.id, weightG: settings.defaultWeightG, parcels: 1, note: null, trackingNumber: null },
          staff,
        )
      }
      await changeStatus(tx, order, 'poslata', staff, null, courier ? `Predato: ${courier}` : null)
      await tx`update shop.shipments set handover_id = ${handoverId}, handed_over_at = now() where id = ${shipmentId}`
    }
    await tx`
      update shop.handovers h
      set parcels = t.parcels, cod_total = t.cod
      from (select coalesce(sum(parcels), 0)::int as parcels, coalesce(sum(cod_amount), 0) as cod from shop.shipments where handover_id = ${handoverId}) t
      where h.id = ${handoverId}
    `
    return handoverId
  })
}

function toHandover(r: { id: number; courier_name: string | null; parcels: number; cod_total: number; created_by_name: string | null; created_at: Date }): HandoverView {
  return {
    id: r.id,
    courierName: r.courier_name,
    parcels: r.parcels,
    codTotal: Number(r.cod_total),
    createdByName: r.created_by_name,
    createdAt: isoRequired(r.created_at),
  }
}

export async function listHandovers(limit = 20, db: ShopDb = getSql()): Promise<HandoverView[]> {
  const rows = await db<Parameters<typeof toHandover>[0][]>`
    select id, courier_name, parcels, cod_total, created_by_name, created_at from shop.handovers
    where parcels > 0 order by id desc limit ${limit}
  `
  return rows.map(toHandover)
}

export async function getHandover(id: number): Promise<{ handover: HandoverView; rows: HandoverRow[]; labels: PostLabel[] } | null> {
  const sql = getSql()
  const heads = await sql<Parameters<typeof toHandover>[0][]>`
    select id, courier_name, parcels, cod_total, created_by_name, created_at from shop.handovers where id = ${id}
  `
  if (!heads[0]) return null
  const rows = await sql<
    {
      code: number
      first_name: string
      last_name: string
      city: string | null
      address: string | null
      postal_code: string | null
      phone: string
      tracking_number: string | null
      weight_g: number
      parcels: number
      cod_amount: number
      label: PostLabel | null
    }[]
  >`
    select o.code, o.first_name, o.last_name, o.city, o.address, o.postal_code, o.phone,
           sh.tracking_number, sh.weight_g, sh.parcels, sh.cod_amount, sh.label
    from shop.shipments sh join shop.orders o on o.id = sh.order_id
    where sh.handover_id = ${id} order by o.code
  `
  return {
    handover: toHandover(heads[0]),
    rows: rows.map((r) => ({
      code: r.code,
      name: `${r.first_name} ${r.last_name}`,
      city: r.city,
      address: r.address,
      postalCode: r.postal_code,
      phone: r.phone,
      trackingNumber: r.tracking_number,
      weightG: r.weight_g,
      parcels: r.parcels,
      codAmount: Number(r.cod_amount),
    })),
    labels: rows.filter((r) => r.label).map((r) => r.label as PostLabel),
  }
}

// ---------- adresnice ----------

export interface PostLabelParty {
  name: string
  phone: string
  contact: string
  street: string
  city: string
  office: string
  pak: string
}

/** Podaci za adresnicu koje je potvrdila Pošta (iznosi u parama, masa u gramima). */
export interface PostLabel {
  number: string
  reference: string
  service: string
  sender: PostLabelParty
  recipient: PostLabelParty
  services: string[]
  weightGrams: number
  valuePara: number
  codPara: number
  account: string
  paymentCode: string
  model: string
  paymentReference: string
  content: string
  /** POF radnja po ugovoru, POG radnja gotovinom, PRG kupac gotovinom */
  payer: 'POF' | 'POG' | 'PRG'
  postagePara: number
  note: string
  date: string
}

export interface ManualLabel {
  code: number
  name: string
  phone: string
  phone2: string | null
  address: string | null
  postalCode: string | null
  city: string | null
  trackingNumber: string | null
  weightG: number
  parcels: number
  codAmount: number
  note: string | null
}

export interface LabelSheet {
  post: PostLabel[]
  manual: ManualLabel[]
  sender: ShippingSettings
  /** pošiljke kojima se posle štampe upisuje da je adresnica odštampana */
  shipmentIds: string[]
}

/** Adresnice za izabrane porudžbine: Poštine kad je pošiljka upisana, inače jednostavne ručne. */
export async function loadLabels(orderIds: string[]): Promise<LabelSheet> {
  const sql = getSql()
  const settings = await readShippingSettings()
  if (!orderIds.length) return { post: [], manual: [], sender: settings, shipmentIds: [] }
  const rows = await sql<
    {
      code: number
      first_name: string
      last_name: string
      phone: string
      phone2: string | null
      address: string | null
      postal_code: string | null
      city: string | null
      total: number
      payment_method: string
      tracking_number: string | null
      weight_g: number | null
      parcels: number | null
      cod_amount: number | null
      note: string | null
      label: PostLabel | null
      shipment_id: string | null
    }[]
  >`
    select o.code, o.first_name, o.last_name, o.phone, o.phone2, o.address, o.postal_code, o.city, o.total, o.payment_method,
           sh.id as shipment_id, sh.tracking_number, sh.weight_g, sh.parcels, sh.cod_amount, sh.note, sh.label
    from shop.orders o
    left join shop.shipments sh on sh.order_id = o.id and sh.state = 'saved'
    where o.id in ${sql(orderIds.slice(0, 100))} and o.delivery_method = 'kurir' and o.status in ('spakovana', 'poslata')
    order by o.code
  `
  const post: PostLabel[] = []
  const manual: ManualLabel[] = []
  rows.forEach((r) => {
    if (r.label) post.push(r.label)
    else {
      manual.push({
        code: r.code,
        name: `${r.first_name} ${r.last_name}`,
        phone: r.phone,
        phone2: r.phone2,
        address: r.address,
        postalCode: r.postal_code,
        city: r.city,
        trackingNumber: r.tracking_number,
        weightG: r.weight_g === null ? settings.defaultWeightG : r.weight_g,
        parcels: r.parcels === null ? 1 : r.parcels,
        codAmount: r.cod_amount === null ? (r.payment_method === 'pouzece' ? Math.round(Number(r.total)) : 0) : Number(r.cod_amount),
        note: r.note,
      })
    }
  })
  const shipmentIds = rows.map((r) => r.shipment_id).filter((id): id is string => id !== null)
  return { post, manual, sender: settings, shipmentIds }
}

export async function markLabelsPrinted(shipmentIds: string[]): Promise<void> {
  const sql = getSql()
  await sql`update shop.shipments set label_printed_at = now() where id in ${sql(shipmentIds)} and state = 'saved'`
}

// ---------- otkupnina ----------

export interface CodRow {
  id: string
  code: number
  name: string
  city: string | null
  amount: number
  trackingNumber: string | null
  trackingUrl: string | null
  deliveredAt: string
  days: number
  overdue: boolean
  paidAt: string | null
  paidAmount: number | null
}

export interface CodOverview {
  open: CodRow[]
  openTotal: number
  overdueTotal: number
  overdueCount: number
  /** novac koji je još kod kupaca: paketi na putu */
  onTheWayTotal: number
  recentlyPaid: CodRow[]
  paidThisMonth: number
}

interface CodDbRow {
  id: string
  code: number
  first_name: string
  last_name: string
  city: string | null
  amount: number
  tracking_number: string | null
  delivered_at: Date
  days: number
  cod_paid_at: Date | string | null
  cod_paid_amount: number | null
}

export async function codOverview(settings: ShippingSettings): Promise<CodOverview> {
  const sql = getSql()
  const [open, paid, sums] = await Promise.all([
    sql<CodDbRow[]>`
      select o.id, o.code, o.first_name, o.last_name, o.city, o.total as amount, o.tracking_number, o.delivered_at,
             ((now() at time zone 'Europe/Belgrade')::date - (o.delivered_at at time zone 'Europe/Belgrade')::date)::int as days,
             o.cod_paid_at, o.cod_paid_amount
      from shop.orders o
      where o.status = 'isporucena' and o.payment_method = 'pouzece' and o.cod_paid_at is null
      order by o.delivered_at limit 300
    `,
    sql<CodDbRow[]>`
      select o.id, o.code, o.first_name, o.last_name, o.city, o.total as amount, o.tracking_number, o.delivered_at,
             (o.cod_paid_at - (o.delivered_at at time zone 'Europe/Belgrade')::date)::int as days,
             o.cod_paid_at, o.cod_paid_amount
      from shop.orders o
      where o.payment_method = 'pouzece' and o.cod_paid_at is not null and o.delivered_at is not null
      order by o.cod_paid_at desc, o.code desc limit 30
    `,
    sql<{ on_the_way: number; paid_month: number }[]>`
      select coalesce(sum(total) filter (where status = 'poslata' and payment_method = 'pouzece'), 0) as on_the_way,
             coalesce(sum(cod_paid_amount) filter (
               where cod_paid_at >= date_trunc('month', now() at time zone 'Europe/Belgrade')::date), 0) as paid_month
      from shop.orders
    `,
  ])
  const toRow = (r: CodDbRow): CodRow => ({
    id: r.id,
    code: r.code,
    name: `${r.first_name} ${r.last_name}`,
    city: r.city,
    amount: Math.round(Number(r.amount)),
    trackingNumber: r.tracking_number,
    trackingUrl: trackingLink(settings.trackingUrlTemplate, r.tracking_number),
    deliveredAt: isoRequired(r.delivered_at),
    days: Math.max(0, r.days),
    overdue: r.cod_paid_at === null && r.days > settings.codDueDays,
    paidAt: r.cod_paid_at ? isoRequired(r.cod_paid_at).slice(0, 10) : null,
    paidAmount: r.cod_paid_amount === null ? null : Number(r.cod_paid_amount),
  })
  const openRows = open.map(toRow)
  return {
    open: openRows,
    openTotal: openRows.reduce((sum, r) => sum + r.amount, 0),
    overdueTotal: openRows.reduce((sum, r) => sum + (r.overdue ? r.amount : 0), 0),
    overdueCount: openRows.filter((r) => r.overdue).length,
    onTheWayTotal: Math.round(Number(sums[0].on_the_way)),
    recentlyPaid: paid.map(toRow),
    paidThisMonth: Math.round(Number(sums[0].paid_month)),
  }
}

/** Više otkupnina odjednom, kako stižu na izvodu (iznos = cela otkupnina). */
export async function markCodPaid(orderIds: string[], paidAt: string, staff: StaffUser): Promise<{ count: number; total: number }> {
  if (paidAt > belgradeDay()) throw new ShopError('INVALID_INPUT', 400, 'Datum uplate ne može biti u budućnosti.')
  return withTransaction(async (tx) => {
    const rows = await tx<{ id: string; total: number }[]>`
      update shop.orders
      set cod_paid_at = ${paidAt}, cod_paid_amount = total, updated_at = now()
      where id in ${tx(orderIds)} and status = 'isporucena' and payment_method = 'pouzece' and cod_paid_at is null
      returning id, total
    `
    if (rows.length !== new Set(orderIds).size) {
      throw new ShopError('CONFLICT', 409, 'Neka od izabranih porudžbina je u međuvremenu promenjena. Osvežite spisak.')
    }
    for (let i = 0; i < rows.length; i++) {
      await addEvent(tx, rows[i].id, staff, { kind: 'cod', message: `Otkupnina uplaćena ${paidAt.split('-').reverse().join('.')}.` })
    }
    return { count: rows.length, total: Math.round(rows.reduce((sum, r) => sum + Number(r.total), 0)) }
  })
}

// ---------- pregled slanja ----------

export interface ShippingBoard {
  /** kad su podaci pročitani */
  generatedAt: string
  /** još se pakuju, a idu kurirom */
  packing: number
  ready: StaffOrderListItem[]
  onTheWay: StaffOrderListItem[]
  problems: { code: number; id: string; text: string }[]
  returned: StaffOrderListItem[]
  handovers: HandoverView[]
  cod: CodOverview
  settings: ShippingSettings
  missing: string[]
  integrations: Record<IntegrationName, IntegrationState>
}

/** Koliko dana paket sme da putuje pre nego što ga pokažemo kao problem. */
const STUCK_DAYS = 5

export async function getShippingBoard(): Promise<ShippingBoard> {
  const settings = await readShippingSettings()
  const monthAgo = new Date(Date.now() - 45 * 86400000).toISOString()
  const [ready, way, returned, handovers, cod, integrations, packing] = await Promise.all([
    listStaffOrders({ statuses: ['spakovana'], deliveryMethod: 'kurir', limit: 200 }),
    listStaffOrders({ statuses: ['poslata'], deliveryMethod: 'kurir', limit: 200 }),
    listStaffOrders({ statuses: ['vracena'], createdFrom: monthAgo, order: 'newest', limit: 50 }),
    listHandovers(12),
    codOverview(settings),
    readIntegrations(),
    getSql()<{ n: number }[]>`
      select count(*)::int as n from shop.orders where status in ('nova', 'u_pripremi') and delivery_method = 'kurir'
    `,
  ])
  const problems: ShippingBoard['problems'] = []
  ready.orders.forEach((o) => {
    if (o.shipment && (o.shipment.state === 'failed' || o.shipment.state === 'review')) {
      problems.push({ id: o.id, code: o.code, text: o.shipment.errorMessage || 'Pošta nije primila pošiljku.' })
    }
  })
  way.orders.forEach((o) => {
    const days = o.shippedAt ? Math.floor((Date.now() - new Date(o.shippedAt).getTime()) / 86400000) : 0
    if (o.shipment && o.shipment.returned) problems.push({ id: o.id, code: o.code, text: 'Paket se vraća u radnju.' })
    else if (o.shipment && !o.shipment.trackingNumber) problems.push({ id: o.id, code: o.code, text: 'Poslato bez broja pošiljke.' })
    else if (days >= STUCK_DAYS) problems.push({ id: o.id, code: o.code, text: `Na putu je već ${days} dana.` })
  })
  return {
    generatedAt: new Date().toISOString(),
    packing: packing[0] ? packing[0].n : 0,
    ready: ready.orders,
    onTheWay: way.orders,
    problems,
    returned: returned.orders,
    handovers,
    cod,
    settings,
    missing: missingForPost(settings),
    integrations,
  }
}
