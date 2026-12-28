// Obaveštenja na telefon (Web Push, RFC 8291 i 8292). Aplikacija nema izlaz na internet, pa ovde
// nastaje ceo šifrovan zahtev, a posrednik ga samo prosledi Google-u, Apple-u ili Mozilli.
// Privatni ključ (PUSH_PRIVATE_KEY, 32 bajta base64url) je tajna aplikacije; javni se izvodi iz njega.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign, type KeyObject } from 'crypto'
import { getSql, isUniqueViolation, withTransaction } from './db'
import { ShopError } from './errors'
import type { StaffUser } from './types'

const CURVE = 'prime256v1'
const TTL_SECONDS = 24 * 3600
const RECORD_SIZE = 4096
/** Adrese servisa kojima pregledači isporučuju obaveštenja; ništa drugo posrednik ne sme da zove. */
export const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/

const b64 = (value: Buffer): string => value.toString('base64url')

interface VapidKeys {
  publicKey: string
  signer: KeyObject
}

let cached: { secret: string; keys: VapidKeys } | null = null

function vapidKeys(): VapidKeys | null {
  const secret = process.env.PUSH_PRIVATE_KEY || ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) return null
  if (cached && cached.secret === secret) return cached.keys
  const ecdh = createECDH(CURVE)
  ecdh.setPrivateKey(Buffer.from(secret, 'base64url'))
  const point = ecdh.getPublicKey()
  const signer = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33, 65)), d: secret },
  })
  cached = { secret, keys: { publicKey: b64(point), signer } }
  return cached.keys
}

/** Javni ključ za prijavu uređaja; null dok ključ nije podešen na serveru. */
export function pushPublicKey(): string | null {
  const keys = vapidKeys()
  return keys ? keys.publicKey : null
}

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

/** Šifrovano telo (aes128gcm) koje može da pročita samo taj uređaj. */
export function encryptPush(target: PushTarget, payload: string): Buffer {
  const receiver = Buffer.from(target.p256dh, 'base64url')
  const ecdh = createECDH(CURVE)
  const sender = ecdh.generateKeys()
  const shared = ecdh.computeSecret(receiver)
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), receiver, sender])
  const ikm = Buffer.from(hkdfSync('sha256', shared, Buffer.from(target.auth, 'base64url'), info, 32))
  const salt = randomBytes(16)
  const key = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
  const cipher = createCipheriv('aes-128-gcm', key, nonce)
  // 0x02 označava poslednji (jedini) zapis
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()])
  const size = Buffer.alloc(4)
  size.writeUInt32BE(RECORD_SIZE, 0)
  return Buffer.concat([salt, size, Buffer.from([sender.length]), sender, body])
}

function vapidHeader(keys: VapidKeys, endpoint: string, contact: string): string {
  const head = b64(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64(
    Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })),
  )
  const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key: keys.signer, dsaEncoding: 'ieee-p1363' })
  return `vapid t=${head}.${claims}.${b64(signature)}, k=${keys.publicKey}`
}

export interface PushRequest {
  subscription: string
  endpoint: string
  headers: Record<string, string>
  /** telo zahteva u base64 */
  body: string
}

export interface PushMessage {
  title: string
  body: string | null
  url: string | null
  tag: string
}

/** Gotovi zahtevi za sve prijavljene uređaje aktivnog osoblja (ili samo za jedan). */
export async function pushRequests(message: PushMessage, only: string | null): Promise<PushRequest[]> {
  const keys = vapidKeys()
  if (!keys) return []
  const rows = await getSql()<{ id: string; endpoint: string; p256dh: string; auth: string }[]>`
    select p.id, p.endpoint, p.p256dh, p.auth
    from shop.push_subscriptions p join shop.staff s on s.id = p.staff_id
    where s.active and p.failures < 20 and (${only}::uuid is null or p.id = ${only}::uuid)
    order by p.created_at limit 40
  `
  const contact = process.env.NEXT_PUBLIC_SITE_URL && /^https:/.test(process.env.NEXT_PUBLIC_SITE_URL) ? process.env.NEXT_PUBLIC_SITE_URL : 'https://unazdravahrana.com'
  const payload = JSON.stringify(message)
  const out: PushRequest[] = []
  rows.forEach((r) => {
    try {
      out.push({
        subscription: r.id,
        endpoint: r.endpoint,
        headers: {
          Authorization: vapidHeader(keys, r.endpoint, contact),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(TTL_SECONDS),
          Urgency: 'high',
        },
        body: encryptPush(r, payload).toString('base64'),
      })
    } catch (err) {
      console.warn('[obavestenja] uređaj preskočen:', err instanceof Error ? err.message : err)
    }
  })
  return out
}

export async function countPushDevices(): Promise<number> {
  if (!vapidKeys()) return 0
  const rows = await getSql()<{ n: number }[]>`
    select count(*)::int as n from shop.push_subscriptions p join shop.staff s on s.id = p.staff_id where s.active and p.failures < 20
  `
  return rows[0] ? rows[0].n : 0
}

/** Ishod slanja: ugašene prijave (404/410) se brišu, ostale neuspele broje. */
export async function recordPushResults(sent: string[], gone: string[], failed: string[]): Promise<void> {
  const sql = getSql()
  if (gone.length) await sql`delete from shop.push_subscriptions where id = any(${gone}::uuid[])`
  if (failed.length) await sql`update shop.push_subscriptions set failures = failures + 1 where id = any(${failed}::uuid[])`
  if (sent.length) await sql`update shop.push_subscriptions set failures = 0, last_sent_at = now() where id = any(${sent}::uuid[])`
}

export interface PushSubscriptionInput extends PushTarget {
  device: string | null
}

/** Prijava uređaja; odmah stiže i potvrda na taj uređaj, da se vidi da radi. */
export async function subscribePush(input: PushSubscriptionInput, staff: StaffUser): Promise<void> {
  let host = ''
  try {
    host = new URL(input.endpoint).hostname
  } catch {
    host = ''
  }
  if (!PUSH_HOSTS.test(host)) throw new ShopError('INVALID_INPUT', 400, 'Ovaj pregledač koristi servis za obaveštenja koji ne podržavamo.')
  if (Buffer.from(input.p256dh, 'base64url').length !== 65 || Buffer.from(input.p256dh, 'base64url')[0] !== 4) {
    throw new ShopError('INVALID_INPUT', 400, 'Pregledač je poslao neispravan ključ. Pokušajte ponovo.')
  }
  try {
    await withTransaction(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        insert into shop.push_subscriptions (staff_id, endpoint, p256dh, auth, device)
        values (${staff.id}, ${input.endpoint}, ${input.p256dh}, ${input.auth}, ${input.device})
        on conflict (endpoint) do update
          set staff_id = excluded.staff_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, failures = 0
        returning id
      `
      await tx`
        insert into shop.notifications (kind, dedupe_key, title, body, url, subscription_id)
        values ('proba', ${`proba:${rows[0].id}:${Date.now()}`}, 'Obaveštenja su uključena',
                'Ovako će stići svaka nova porudžbina, i kad je telefon zaključan.', ${staff.role === 'admin' ? '/admin' : '/pult'}, ${rows[0].id})
      `
    })
  } catch (err) {
    if (isUniqueViolation(err)) return
    throw err
  }
}

export async function unsubscribePush(endpoint: string): Promise<void> {
  await getSql()`delete from shop.push_subscriptions where endpoint = ${endpoint}`
}

export async function isPushSubscribed(endpoint: string): Promise<boolean> {
  const rows = await getSql()<{ id: string }[]>`select id from shop.push_subscriptions where endpoint = ${endpoint}`
  return Boolean(rows[0])
}
