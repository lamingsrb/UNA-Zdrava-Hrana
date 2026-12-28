// Kriptografija prodavnice (samo server, Node runtime): lozinke (scrypt), tokeni sesija,
// HMAC ključevi za rate-limit/IP i token za praćenje porudžbine.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'crypto'
import { ERROR_MESSAGES, ShopError } from './errors'

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 64 * 1024 * 1024

function getSecret(): string {
  const secret = process.env.SHOP_SECRET
  if (!secret || secret.length < 32) {
    throw new ShopError('SHOP_UNAVAILABLE', 503, ERROR_MESSAGES.SHOP_UNAVAILABLE)
  }
  return secret
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

/** HMAC-SHA256(SHOP_SECRET, purpose + ':' + value) u hex obliku. */
export function hmacHex(purpose: string, value: string): string {
  return createHmac('sha256', getSecret()).update(`${purpose}:${value}`, 'utf8').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8')
  const bb = Buffer.from(b, 'utf8')
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

/** Pseudonimizovan IP (ne čuvamo sirove IP adrese). */
export function hashIp(ip: string): string {
  return hmacHex('ip', ip || 'unknown').slice(0, 32)
}

// ---------- token za praćenje porudžbine (ne čuva se u bazi) ----------

/** Verzija je uz porudžbinu; kad se poveća, svi ranije poslati linkovi prestaju da važe. */
export function trackingToken(orderId: string, version = 1): string {
  return createHmac('sha256', getSecret())
    .update(version > 1 ? `track:${orderId}:${version}` : `track:${orderId}`, 'utf8')
    .digest('base64url')
    .slice(0, 24)
}

export function verifyTrackingToken(orderId: string, token: string | null | undefined, version = 1): boolean {
  if (!token || token.length !== 24) return false
  return safeEqual(trackingToken(orderId, version), token)
}

// ---------- lozinke ----------

/** Najviše 3 scrypt računanja istovremeno (64 MB memorije po pozivu je gornja granica). */
let active = 0
const waiting: Array<() => void> = []

async function withHashSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 3) {
    await new Promise<void>((resolve) => waiting.push(resolve))
  }
  active += 1
  try {
    return await fn()
  } finally {
    active -= 1
    const next = waiting.shift()
    if (next) next()
  }
}

function scryptAsync(password: string, salt: Buffer, keylen: number, N: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N, r, p, maxmem: SCRYPT_MAXMEM }, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
}

export function normalizePassword(password: string): string {
  return password.normalize('NFKC')
}

/** Format: scrypt$N$r$p$<salt b64>$<hash b64> */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await withHashSlot(() =>
    scryptAsync(normalizePassword(password), salt, SCRYPT_KEYLEN, SCRYPT_N, SCRYPT_R, SCRYPT_P),
  )
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  if (!Number.isInteger(N) || N < 1024 || N > 1048576 || (N & (N - 1)) !== 0) return false
  if (!Number.isInteger(r) || r < 1 || r > 32) return false
  if (!Number.isInteger(p) || p < 1 || p > 16) return false
  try {
    const salt = Buffer.from(parts[4], 'base64')
    const expected = Buffer.from(parts[5], 'base64')
    if (salt.length < 8 || expected.length < 16) return false
    const actual = await withHashSlot(() =>
      scryptAsync(normalizePassword(password), salt, expected.length, N, r, p),
    )
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

/** Lažni hash da neuspela prijava nepostojećeg naloga traje isto kao prava. */
let dummyHash: Promise<string> | null = null
export function getDummyHash(): Promise<string> {
  if (!dummyHash) dummyHash = hashPassword(randomToken(18))
  return dummyHash
}
