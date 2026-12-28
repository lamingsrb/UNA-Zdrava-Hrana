// Strana aplikacije u razgovoru sa posrednikom (posrednik/posrednik.py). Aplikacija nema izlaz na
// internet, pa posrednik preko unutrašnje mreže uzima poslove (pošiljke, provere adresa, praćenje,
// obaveštenja), izvršava ih napolju i vraća ishod. Posrednik nema pristup bazi, a aplikacija nema
// lozinku za Poštu.
import { getSql, withTransaction } from './db'
import { ShopError } from './errors'
import { belgradeDay, orderCodeLabel, plural } from './format'
import { addEvent, changeStatus, lockOrder } from './order-actions'
import { countPushDevices, pushRequests, recordPushResults, type PushRequest } from './push'
import { readShippingSettings, type IntegrationName, type IntegrationState, type PostLabel } from './shipping'
import type { OrderStatus } from './types'

// ---------- javljanje ----------

export async function heartbeat(states: { name: IntegrationName; state: IntegrationState['state']; message: string | null }[]): Promise<void> {
  const sql = getSql()
  for (let i = 0; i < states.length; i++) {
    const s = states[i]
    await sql`
      insert into shop.integration_state (name, state, message, checked_at)
      values (${s.name}, ${s.state}, ${s.message}, now())
      on conflict (name) do update set state = excluded.state, message = excluded.message, checked_at = now()
    `
  }
}

// ---------- pošiljka ----------

export interface PostJob {
  id: string
  externalId: string
  transactionId: string
  reference: string
  recipient: string
  phone: string
  city: string
  street: string
  number: string
  extra: string
  postal: string
  weightGrams: number
  codPara: number
  goodsPara: number
  content: string
  courierPickup: boolean
  account: string
  paymentCode: string
  /** ko plaća prevoz: PRG = kupac kuriru na vratima, POF = radnja po ugovoru */
  payer: 'POF' | 'PRG'
  note: string
  date: string
  sender: { name: string; contact: string; phone: string; city: string; street: string; number: string; postal: string }
}

/** Uzima jedan posao. Posao koji je zapeo (posrednik se ugasio) ponovo se nudi posle 10 minuta. */
export async function claimShipment(): Promise<PostJob | null> {
  return withTransaction(async (tx) => {
    const settings = await readShippingSettings(tx)
    if (settings.carrier !== 'post_express') return null
    const rows = await tx<
      {
        id: string
        external_id: string
        transaction_id: string
        weight_g: number
        cod_amount: number
        goods_amount: number
        note: string | null
        code: number
        first_name: string
        last_name: string
        phone: string
        city: string | null
        street: string | null
        house_number: string | null
        address_extra: string | null
        postal_code: string | null
        delivery_payer: string | null
      }[]
    >`
      with picked as (
        select sh.id from shop.shipments sh
        where sh.carrier = 'post_express'
          and (sh.state = 'queued' or (sh.state in ('preparing', 'submitting') and sh.claimed_at < now() - interval '10 minutes'))
        order by sh.created_at limit 1 for update skip locked
      )
      update shop.shipments sh
      set state = 'preparing', claimed_at = now(), attempts = sh.attempts + 1, error_code = null, error_message = null
      from picked, shop.orders o
      where sh.id = picked.id and o.id = sh.order_id
      returning sh.id, sh.external_id, sh.transaction_id, sh.weight_g, sh.cod_amount, sh.goods_amount, sh.note,
                o.code, o.first_name, o.last_name, o.phone, o.city, o.street, o.house_number, o.address_extra, o.postal_code, o.delivery_payer
    `
    const r = rows[0]
    if (!r) return null
    return {
      id: r.id,
      externalId: r.external_id,
      transactionId: r.transaction_id,
      reference: orderCodeLabel(r.code),
      recipient: `${r.first_name} ${r.last_name}`,
      phone: r.phone,
      city: r.city || '',
      street: r.street || '',
      number: r.house_number || '',
      extra: r.address_extra || '',
      postal: r.postal_code || '',
      weightGrams: r.weight_g,
      codPara: Math.round(Number(r.cod_amount) * 100),
      goodsPara: Math.round(Number(r.goods_amount) * 100),
      content: settings.contentText,
      courierPickup: settings.courierPickup,
      account: settings.codAccount || '',
      paymentCode: settings.paymentCode,
      payer: r.delivery_payer === 'kupac_kuriru' ? 'PRG' : 'POF',
      note: r.note || '',
      date: belgradeDay(),
      sender: {
        name: settings.senderName || '',
        contact: settings.senderContact || '',
        phone: settings.senderPhone || '',
        city: settings.senderCity || '',
        street: settings.senderStreet || '',
        number: settings.senderNumber || '',
        postal: settings.senderPostal || '',
      },
    }
  })
}

/** Neposredno pre slanja: porudžbina i iznosi moraju i dalje da budu isti. */
export async function confirmSubmit(shipmentId: string): Promise<boolean> {
  return withTransaction(async (tx) => {
    const owner = await tx<{ order_id: string }[]>`select order_id from shop.shipments where id = ${shipmentId}`
    if (!owner[0]) return false
    const order = await lockOrder(tx, owner[0].order_id)
    const rows = await tx<{ id: string }[]>`
      update shop.shipments sh set state = 'submitting', claimed_at = now()
      from shop.orders o
      where sh.id = ${shipmentId} and o.id = sh.order_id and sh.state = 'preparing' and o.status in ('spakovana', 'poslata')
        and sh.cod_amount = case when o.payment_method = 'pouzece' then round(o.total) else 0 end
      returning sh.id
    `
    if (rows[0]) return true
    await tx`
      update shop.shipments
      set state = 'failed', error_code = 'validation', error_message = 'Porudžbina je promenjena dok se slala Pošti. Pokušajte ponovo.'
      where id = ${shipmentId} and state = 'preparing'
    `
    await addEvent(tx, order.id, null, { kind: 'shipment', message: 'Slanje Pošti zaustavljeno jer je porudžbina promenjena' })
    return false
  })
}

export interface PostOutcome {
  id: string
  /** saved = upisano; failed = Pošta je odbila (ništa nije upisano); review = ne zna se */
  outcome: 'saved' | 'failed' | 'review'
  tracking: string | null
  manifest: string | null
  label: PostLabel | null
  code: string | null
  message: string | null
}

export async function finishShipment(result: PostOutcome): Promise<void> {
  await withTransaction(async (tx) => {
    const owner = await tx<{ order_id: string }[]>`select order_id from shop.shipments where id = ${result.id}`
    if (!owner[0]) throw new ShopError('NOT_FOUND', 404, 'Pošiljka nije pronađena.')
    const order = await lockOrder(tx, owner[0].order_id)
    const saved = result.outcome === 'saved' && Boolean(result.tracking)
    const rows = await tx<{ id: string }[]>`
      update shop.shipments
      set state = ${saved ? 'saved' : result.outcome === 'saved' ? 'review' : result.outcome},
          tracking_number = ${saved ? result.tracking : null}, manifest_id = ${result.manifest},
          label = ${saved && result.label ? tx.json(JSON.parse(JSON.stringify(result.label))) : null},
          postage = ${saved && result.label ? result.label.postagePara / 100 : null},
          error_code = ${saved ? null : result.code}, error_message = ${saved ? null : result.message}
      where id = ${result.id} and state in ('preparing', 'submitting')
      returning id
    `
    if (!rows[0]) return
    if (saved) await tx`update shop.orders set tracking_number = ${result.tracking}, courier_name = 'Post Express', updated_at = now() where id = ${order.id}`
    else await tx`update shop.orders set updated_at = now() where id = ${order.id}`
    await addEvent(tx, order.id, null, {
      kind: 'shipment',
      message: saved ? `Pošta je upisala pošiljku ${result.tracking}` : `Pošta: ${result.message || 'nejasan odgovor'}`.slice(0, 900),
    })
  })
}

// ---------- praćenje ----------

export async function shipmentsToTrack(limit = 100): Promise<string[]> {
  const rows = await getSql()<{ tracking_number: string }[]>`
    select sh.tracking_number
    from shop.shipments sh join shop.orders o on o.id = sh.order_id
    where sh.state = 'saved' and sh.tracking_number ~ '^[A-Z]{2}[0-9]{9}RS$' and o.status = 'poslata'
      and (sh.tracked_at is null or sh.tracked_at < now() - interval '25 minutes')
      and sh.created_at > now() - interval '45 days'
    order by sh.tracked_at nulls first limit ${limit}
  `
  return rows.map((r) => r.tracking_number)
}

export interface Movement {
  number: string
  code: string
  detail: string | null
  place: string | null
  at: string
  final: boolean
  returned: boolean
}

const MOVE_TEXT: Record<string, string> = {
  EP: 'Pošta je dobila podatke o paketu',
  PR: 'Pošta je preuzela paket',
  OT: 'Paket je na putu',
  IZ: 'Paket čeka u pošti, ostavljeno je obaveštenje',
  UR: 'Paket je uručen',
  VR: 'Paket se vraća pošiljaocu',
  IG: 'Paket je izgubljen',
  NI: 'Paket nije mogao da se isporuči',
  PU: 'Paket je preusmeren',
  ND: 'Dostava je pomerena za sledeći dan',
}
const DETAIL_TEXT: Record<string, string> = {
  AD: 'adresa je nedovoljna',
  AP: 'adresa je nepoznata',
  NE: 'primalac je nepoznat',
  NP: 'primalac ne prima',
  OT: 'primalac je otputovao',
  PR: 'primalac se preselio',
  NT: 'primalac nije tražio paket',
  ZP: 'na zahtev korisnika',
  IR: 'istekao je rok čuvanja',
  OZ: 'opoziv pošiljaoca',
}

/** Status porudžbine se menja samo kad Pošta javi konačno uručenje ili konačan povraćaj. */
export async function saveMovements(numbers: string[], movements: Movement[]): Promise<void> {
  for (let i = 0; i < numbers.length; i++) {
    const number = numbers[i]
    const own = movements.filter((m) => m.number === number).sort((a, b) => (a.at < b.at ? -1 : 1))
    await withTransaction(async (tx) => {
      const rows = await tx<{ id: string; order_id: string }[]>`
        select id, order_id from shop.shipments where tracking_number = ${number} and state = 'saved'
      `
      const shipment = rows[0]
      if (!shipment) return
      const order = await lockOrder(tx, shipment.order_id)
      await tx`update shop.shipments set tracked_at = now() where id = ${shipment.id}`
      if (!own.length) return
      let last: { code: string; text: string; place: string | null; at: string } | null = null
      let fresh = false
      for (let j = 0; j < own.length; j++) {
        const m = own[j]
        const back = m.returned && m.code === 'UR'
        const base = back ? 'Paket je vraćen u radnju' : MOVE_TEXT[m.code] || 'Novo kretanje paketa'
        const extra = m.detail ? DETAIL_TEXT[m.detail] : null
        const text = extra ? `${base} (${extra})` : base
        const added = await tx<{ id: number }[]>`
          insert into shop.shipment_events (shipment_id, code, description, place, occurred_at)
          values (${shipment.id}, ${back ? 'UR-VR' : m.detail ? `${m.code}-${m.detail}` : m.code}, ${text}, ${m.place}, ${new Date(m.at)})
          on conflict (shipment_id, code, occurred_at) do nothing returning id
        `
        if (added[0]) fresh = true
        last = { code: m.code, text, place: m.place, at: m.at }
      }
      const returning = own.some((m) => m.returned || m.code === 'VR')
      if (last && fresh) {
        await tx`
          update shop.shipments
          set last_event_code = ${last.code}, last_event_text = ${last.text}, last_event_place = ${last.place},
              last_event_at = ${new Date(last.at)}, returned = ${returning}
          where id = ${shipment.id}
        `
        await tx`update shop.orders set updated_at = now() where id = ${order.id}`
      }
      if (order.status !== 'poslata') return
      const final = own.filter((m) => m.final && m.code === 'UR')[0]
      if (!final) return
      const to: OrderStatus = final.returned ? 'vracena' : 'isporucena'
      await changeStatus(tx, order, to, null, null, final.returned ? 'Pošta je javila da je paket vraćen' : 'Pošta je javila da je paket uručen')
      if (final.returned) {
        await tx`
          insert into shop.notifications (kind, dedupe_key, title, body, url)
          values ('vracena', ${`vracena:${order.id}`}, ${`Vraćen paket ${orderCodeLabel(order.code)}`},
                  'Kupac nije preuzeo paket. Proverite robu i pozovite kupca.', ${`/admin/porudzbine/${order.code}`})
          on conflict (dedupe_key) do nothing
        `
      }
    })
  }
}

// ---------- provera adresa ----------

export interface AddressJob {
  orderId: string
  city: string
  street: string
  number: string
  postal: string
}

export async function addressesToCheck(limit = 5): Promise<AddressJob[]> {
  const rows = await getSql()<{ id: string; city: string; street: string; house_number: string; postal_code: string }[]>`
    select id, city, street, house_number, postal_code from shop.orders
    where delivery_method = 'kurir' and status in ('nova', 'u_pripremi', 'spakovana') and address_status is null
      and street is not null and house_number is not null and city is not null and postal_code is not null
      and (address_checked_at is null or address_checked_at < now() - interval '15 minutes')
    order by created_at limit ${limit}
  `
  return rows.map((r) => ({ orderId: r.id, city: r.city, street: r.street, number: r.house_number, postal: r.postal_code }))
}

/** ok = null: Pošta trenutno ne odgovara, pokušaće se ponovo. */
export async function saveAddressCheck(input: {
  orderId: string
  ok: boolean | null
  message: string | null
  resolved: Record<string, string | number> | null
}): Promise<void> {
  await getSql()`
    update shop.orders
    set address_status = ${input.ok === null ? null : input.ok ? 'ispravna' : 'neispravna'}, address_message = ${input.message},
        address_resolved = ${input.resolved ? getSql().json(input.resolved) : null}, address_checked_at = now()
    where id = ${input.orderId} and status in ('nova', 'u_pripremi', 'spakovana')
  `
}

// ---------- obaveštenja ----------

export interface NoticeJob {
  id: number
  kind: string
  title: string
  body: string | null
  url: string | null
  /** gotovi, šifrovani zahtevi za prijavljene telefone i tablete */
  pushes: PushRequest[]
}

/**
 * Neposlata obaveštenja; posle 6 neuspelih pokušaja se odustaje. Dok nema nijednog prijavljenog uređaja
 * (ni Telegrama kod posrednika) poruke čekaju do dva dana, da se ne izgube.
 */
export async function pendingNotices(telegram: boolean, limit = 10): Promise<NoticeJob[]> {
  const settings = await readShippingSettings()
  if (!settings.notifyNewOrders) return []
  if (!telegram && (await countPushDevices()) === 0) return []
  const rows = await getSql()<
    { id: number; kind: string; title: string; body: string | null; url: string | null; subscription_id: string | null }[]
  >`
    select id, kind, title, body, url, subscription_id from shop.notifications n
    where sent_at is null and attempts < 6 and created_at > now() - interval '2 days'
      -- porudžbina koju je neko u međuvremenu preuzeo više nije vest
      and (kind <> 'nova_porudzbina' or exists (select 1 from shop.orders o where o.status = 'nova' and 'nova:' || o.id = n.dedupe_key))
    order by (kind = 'proba') desc, id limit ${limit}
  `
  const out: NoticeJob[] = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const pushes = await pushRequests({ title: r.title, body: r.body, url: r.url, tag: `una-${r.id}` }, r.subscription_id)
    out.push({ id: Number(r.id), kind: r.kind, title: r.title, body: r.body, url: r.url, pushes })
  }
  return out
}

export interface NoticeOutcome {
  id: number
  sent: boolean
  error: string | null
  /** uređaji: isporučeno, prijava više ne postoji, trenutna greška */
  delivered: string[]
  gone: string[]
  failed: string[]
}

export async function noticeResult(o: NoticeOutcome): Promise<void> {
  await recordPushResults(o.delivered, o.gone, o.failed)
  await getSql()`
    update shop.notifications
    set attempts = attempts + 1, sent_at = ${o.sent ? new Date() : null}, error = ${o.sent ? null : o.error}
    where id = ${o.id}
  `
}

const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false })

/** Radno vreme radnje: ponedeljak do subote 7:30 do 21, nedeljom 8 do 15. */
export function isOpenNow(now: Date = new Date()): boolean {
  const parts = hourFmt.formatToParts(now)
  const get = (type: string) => (parts.filter((p) => p.type === type)[0] || { value: '' }).value
  const minutes = (Number(get('hour')) % 24) * 60 + Number(get('minute'))
  return get('weekday') === 'Sun' ? minutes >= 480 && minutes < 900 : minutes >= 450 && minutes < 1260
}

/** Porudžbine koje stoje: prvo posle 20 minuta, pa posle 2 sata, pa jednom dnevno dok se ne reše. */
export async function raiseStuckNotices(): Promise<number> {
  if (!isOpenNow()) return 0
  const sql = getSql()
  const today = belgradeDay()
  const rows = await sql<{ id: string; code: number; status: OrderStatus; delivery_method: string; minutes: number }[]>`
    select id, code, status, delivery_method,
           (extract(epoch from now() - coalesce(shipped_at, packed_at, confirmed_at, created_at)) / 60)::int as minutes
    from shop.orders
    where (status = 'nova' and created_at < now() - interval '20 minutes')
       or (status = 'u_pripremi' and confirmed_at < now() - interval '8 hours')
       or (status = 'spakovana' and delivery_method = 'kurir' and packed_at < now() - interval '30 hours')
       or (status = 'spakovana' and delivery_method = 'preuzimanje' and packed_at < now() - interval '3 days')
       or (status = 'poslata' and shipped_at < now() - interval '7 days')
    order by created_at limit 40
  `
  let added = 0
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const label = orderCodeLabel(r.code)
    const step = r.status === 'nova' ? (r.minutes >= 1440 ? today : r.minutes >= 120 ? '2h' : '20min') : today
    const hours = Math.floor(r.minutes / 60)
    const days = Math.floor(hours / 24)
    const since = days >= 1 ? `${days} ${plural(days, 'dan', 'dana', 'dana')}` : hours >= 1 ? `${hours} h` : `${r.minutes} min`
    const title =
      r.status === 'nova'
        ? `${label} čeka već ${since}, niko je nije preuzeo`
        : r.status === 'u_pripremi'
          ? `${label} se pakuje već ${since}`
          : r.status === 'poslata'
            ? `${label} je na putu već ${since}`
            : r.delivery_method === 'kurir'
              ? `${label} je spakovana, a nije predata kuriru ${since}`
              : `${label} čeka kupca u radnji već ${since}`
    const inserted = await sql<{ id: number }[]>`
      insert into shop.notifications (kind, dedupe_key, title, body, url)
      values ('stoji', ${`stoji:${r.id}:${r.status}:${step}`}, ${title},
              ${r.status === 'nova' ? 'Otvorite Pult, preuzmite porudžbinu i pozovite kupca ako kasni.' : 'Proverite porudžbinu na Pultu.'},
              ${`/pult/porudzbina/${r.code}`})
      on conflict (dedupe_key) do nothing returning id
    `
    if (inserted[0]) added += 1
  }
  return added
}

/** Jednom dnevno: istekle prijave, stari otisci adresa, stara obaveštenja. */
export async function dailyCleanup(): Promise<void> {
  await getSql()`select shop.daily_cleanup()`
}
