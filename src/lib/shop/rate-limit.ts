// Ograničenje broja zahteva (fiksni prozor u Postgres-u, shop.consume_request_quota).
// Ako baza nije dostupna — odbijamo (fail closed), nikad ne propuštamo bez brojanja.
import { getSql, type ShopDb } from './db'
import { ERROR_MESSAGES, ShopError, isShopError } from './errors'
import { hmacHex } from './crypto'

export const WINDOW_SECONDS = 900

/** Unapred definisane granice (broj zahteva po 15 minuta). */
export const LIMITS = {
  /** pokušaji slanja sa jedne adrese, i oni koji ne uspeju (kupci na mobilnom internetu dele adresu) */
  orderAttempt: 60,
  /** napravljene porudžbine sa jedne adrese */
  order: 20,
  /** napravljene porudžbine sa istim brojem telefona */
  orderPhone: 6,
  request: 10,
  register: 5,
  adminMutation: 120,
  search: 300,
  tracking: 120,
  profile: 60,
  workerMutation: 600,
  loginPair: 8,
  loginUser: 15,
  loginIp: 30,
} as const

export function quotaKey(scope: string, identity: string): string {
  return `${scope}:${hmacHex('rl', identity).slice(0, 40)}`
}

/** true = ima mesta; false = prekoračeno. */
export async function consumeQuota(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number = WINDOW_SECONDS,
  db?: ShopDb,
): Promise<boolean> {
  const key = quotaKey(scope, identity)
  try {
    const exec = db || getSql()
    const rows = await exec<{ allowed: boolean }[]>`
      select shop.consume_request_quota(${key}, ${limit}::int, ${windowSeconds}::int) as allowed
    `
    return Boolean(rows[0] && rows[0].allowed)
  } catch (err) {
    if (isShopError(err)) throw err
    console.error('[shop] rate-limit nedostupan', err)
    throw new ShopError('SHOP_UNAVAILABLE', 503, ERROR_MESSAGES.SHOP_UNAVAILABLE)
  }
}

/** Baca RATE_LIMITED (429, Retry-After 900) kada je granica prekoračena. */
export async function enforceRateLimit(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number = WINDOW_SECONDS,
): Promise<void> {
  const allowed = await consumeQuota(scope, identity, limit, windowSeconds)
  if (!allowed) {
    throw new ShopError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED)
  }
}

/** true = granica je u tekućem prozoru već dostignuta (ništa se ne troši). Bez baze: odbija (503). */
export async function quotaExhausted(
  scope: string,
  identity: string,
  limit: number,
  windowSeconds: number = WINDOW_SECONDS,
): Promise<boolean> {
  const key = quotaKey(scope, identity)
  try {
    const rows = await getSql()<{ requests: number }[]>`
      select requests from shop.request_quotas
      where key = ${key}
        and window_start = to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}::int) * ${windowSeconds}::int)
    `
    return Boolean(rows[0] && rows[0].requests >= limit)
  } catch (err) {
    if (isShopError(err)) throw err
    console.error('[shop] rate-limit nedostupan', err)
    throw new ShopError('SHOP_UNAVAILABLE', 503, ERROR_MESSAGES.SHOP_UNAVAILABLE)
  }
}

/** Briše brojače (npr. posle uspešne prijave). */
export async function clearQuota(scope: string, identity: string, db?: ShopDb): Promise<void> {
  const key = quotaKey(scope, identity)
  try {
    const exec = db || getSql()
    await exec`delete from shop.request_quotas where key = ${key}`
  } catch (err) {
    console.error('[shop] brisanje brojača nije uspelo', err)
  }
}
