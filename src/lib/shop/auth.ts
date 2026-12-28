// Prijava i sesije (samo server): osoblje (una_staff) i kupci (una_kupac).
// Rok teče od poslednjeg korišćenja: tablet u radnji koji stalno radi ostaje prijavljen, a zaboravljen
// uređaj se odjavljuje sam posle 14 (osoblje) ili 60 dana (kupac) bez korišćenja.
// U bazi se čuva samo sha256 tokena. Lozinke: scrypt (crypto.ts).
import { cookies } from 'next/headers'
import { cache } from 'react'
import { getSql, isUniqueViolation, withTransaction, type ShopDb } from './db'
import { ERROR_MESSAGES, ShopError } from './errors'
import { getDummyHash, hashPassword, hmacHex, randomToken, safeEqual, sha256Hex, verifyPassword } from './crypto'
import { LIMITS, clearQuota, consumeQuota, enforceRateLimit, quotaExhausted } from './rate-limit'
import { newPasswordProblem } from './validation'
import type { ClientMeta } from './http'
import type { CustomerUser, StaffRole, StaffUser } from './types'

export const STAFF_COOKIE = 'una_staff'
export const CUSTOMER_COOKIE = 'una_kupac'
const STAFF_TTL_DAYS = 14
const CUSTOMER_TTL_DAYS = 60
/** Kolačić traje duže od prijave; da li prijava još važi odlučuje baza. */
const COOKIE_DAYS = 390

const STAFF_DENIED = 'Pristup odbijen. Proverite korisničko ime i lozinku.'
const CUSTOMER_DENIED = 'Pogrešan e-mail ili lozinka.'

// ---------- kolačići ----------

function cookieSecure(): boolean {
  if (process.env.SHOP_COOKIE_SECURE === '0') return false
  return process.env.NODE_ENV === 'production'
}

function setSessionCookie(name: string, token: string, days: number): void {
  cookies().set(name, token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: days * 86400,
  })
}

function clearSessionCookie(name: string): void {
  cookies().set(name, '', { httpOnly: true, secure: cookieSecure(), sameSite: 'lax', path: '/', maxAge: 0 })
}

function readToken(name: string): string | null {
  const value = cookies().get(name)?.value
  if (!value || value.length < 20 || value.length > 128) return null
  return value
}

// ---------- poznat uređaj ----------
// Brojač neuspelih prijava po nalogu štiti od pogađanja lozinke sa mnogo adresa, ali bi ga bilo ko
// mogao namerno napuniti i zaključati prijavu vlasniku i radnicama (imena naloga su javna). Zato se
// ne primenjuje na uređaj sa kog je taj nalog već uspešno prijavljen: kolačić sa HMAC oznakom naloga
// (bez imena naloga), samo za putanju prijave. Limiti po IP adresi i paru IP+nalog važe uvek.

type DeviceKind = 'staff' | 'customer'

const DEVICE_COOKIE: Record<DeviceKind, { name: string; path: string }> = {
  staff: { name: 'una_uredjaj_osoblje', path: '/api/osoblje/prijava' },
  customer: { name: 'una_uredjaj_kupac', path: '/api/prodavnica/nalog/prijava' },
}
const DEVICE_TTL_DAYS = 180
const DEVICE_MAX_ACCOUNTS = 4
const DEVICE_MARK_RE = /^[0-9a-f]{32}$/

function deviceMark(kind: DeviceKind, identity: string): string {
  return hmacHex(`device:${kind}`, identity).slice(0, 32)
}

function deviceMarks(kind: DeviceKind): string[] {
  const raw = cookies().get(DEVICE_COOKIE[kind].name)?.value || ''
  return raw
    .split('.')
    .filter((v) => DEVICE_MARK_RE.test(v))
    .slice(0, DEVICE_MAX_ACCOUNTS)
}

function isKnownDevice(kind: DeviceKind, identity: string): boolean {
  const mark = deviceMark(kind, identity)
  return deviceMarks(kind).some((v) => safeEqual(v, mark))
}

function rememberDevice(kind: DeviceKind, identity: string): void {
  const mark = deviceMark(kind, identity)
  const marks = [mark].concat(deviceMarks(kind).filter((v) => v !== mark)).slice(0, DEVICE_MAX_ACCOUNTS)
  cookies().set(DEVICE_COOKIE[kind].name, marks.join('.'), {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'strict',
    path: DEVICE_COOKIE[kind].path,
    maxAge: DEVICE_TTL_DAYS * 86400,
  })
}

/**
 * Limiti pre provere lozinke: IP i par IP+nalog se troše pri svakom pokušaju; brojač po nalogu
 * (samo neuspeli pokušaji, vidi failedLogin) se proverava osim za poznat uređaj.
 */
async function guardLogin(
  kind: DeviceKind,
  identity: string,
  meta: ClientMeta,
  scopes: { ip: string; pair: string; user: string },
): Promise<boolean> {
  const ipOk = await consumeQuota(scopes.ip, meta.ipHash, LIMITS.loginIp)
  const pairOk = ipOk && (await consumeQuota(scopes.pair, `${meta.ipHash}|${identity}`, LIMITS.loginPair))
  if (!ipOk || !pairOk) throw new ShopError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED)
  const known = isKnownDevice(kind, identity)
  if (!known && (await quotaExhausted(scopes.user, identity, LIMITS.loginUser))) {
    throw new ShopError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED)
  }
  return known
}

async function failedLogin(userScope: string, identity: string, knownDevice: boolean): Promise<void> {
  if (!knownDevice) await consumeQuota(userScope, identity, LIMITS.loginUser)
}

// ---------- sesije ----------

type Subject = { type: 'staff'; id: string } | { type: 'customer'; id: string }

async function createSession(db: ShopDb, subject: Subject, meta: ClientMeta): Promise<string> {
  const token = randomToken(32)
  const days = subject.type === 'staff' ? STAFF_TTL_DAYS : CUSTOMER_TTL_DAYS
  await db`
    insert into shop.sessions (token_hash, subject_type, staff_id, customer_id, expires_at, ip_hash, user_agent)
    values (
      ${sha256Hex(token)},
      ${subject.type},
      ${subject.type === 'staff' ? subject.id : null},
      ${subject.type === 'customer' ? subject.id : null},
      now() + make_interval(days => ${days}::int),
      ${meta.ipHash},
      ${meta.userAgent}
    )
  `
  return token
}

async function deleteSessionByToken(token: string | null): Promise<void> {
  if (!token) return
  try {
    await getSql()`delete from shop.sessions where token_hash = ${sha256Hex(token)}`
  } catch (err) {
    console.error('[shop] brisanje sesije nije uspelo', err)
  }
}

async function touchSession(tokenHash: string, days: number): Promise<void> {
  try {
    await getSql()`
      update shop.sessions
      set last_seen_at = now(), expires_at = greatest(expires_at, now() + make_interval(days => ${days}::int))
      where token_hash = ${tokenHash}
    `
  } catch {
    // nije kritično
  }
}

// ---------- osoblje ----------

interface StaffRow {
  id: string
  username: string
  display_name: string
  role: StaffRole
  must_change_password: boolean
}

function toStaffUser(row: StaffRow): StaffUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    mustChangePassword: row.must_change_password,
  }
}

/** Trenutno prijavljen član osoblja ili null (keširano po zahtevu). */
export const getStaff = cache(async (): Promise<StaffUser | null> => {
  const token = readToken(STAFF_COOKIE)
  if (!token) return null
  const hash = sha256Hex(token)
  const rows = await getSql()<(StaffRow & { stale: boolean })[]>`
    select s.id, s.username, s.display_name, s.role, s.must_change_password,
           ss.last_seen_at < now() - interval '5 minutes' as stale
    from shop.sessions ss
    join shop.staff s on s.id = ss.staff_id
    where ss.token_hash = ${hash}
      and ss.subject_type = 'staff'
      and ss.expires_at > now()
      and s.active
      and ss.created_at >= s.session_valid_after
  `
  const row = rows[0]
  if (!row) return null
  if (row.stale) await touchSession(hash, STAFF_TTL_DAYS)
  return toStaffUser(row)
})

/**
 * Zahteva prijavljeno osoblje. role:'admin' = samo vlasnik; bez role = admin ili radnica.
 * Dok je must_change_password, sve osim promene lozinke vraća PASSWORD_CHANGE_REQUIRED.
 */
export async function requireStaff(
  opts: { role?: StaffRole; allowPasswordChange?: boolean } = {},
): Promise<StaffUser> {
  const staff = await getStaff()
  if (!staff) throw new ShopError('UNAUTHORIZED', 401, ERROR_MESSAGES.UNAUTHORIZED)
  if (staff.mustChangePassword && !opts.allowPasswordChange) {
    throw new ShopError('PASSWORD_CHANGE_REQUIRED', 403, ERROR_MESSAGES.PASSWORD_CHANGE_REQUIRED)
  }
  if (opts.role === 'admin' && staff.role !== 'admin') {
    throw new ShopError('FORBIDDEN', 403, ERROR_MESSAGES.FORBIDDEN)
  }
  return staff
}

export async function loginStaff(usernameInput: string, password: string, meta: ClientMeta): Promise<StaffUser> {
  const username = usernameInput.trim().toLowerCase().slice(0, 64)
  const knownDevice = await guardLogin('staff', username, meta, { ip: 'li', pair: 'lp', user: 'lu' })

  const sql = getSql()
  const rows = await sql<(StaffRow & { password_hash: string; active: boolean })[]>`
    select id, username, display_name, role, must_change_password, password_hash, active
    from shop.staff where username = ${username}
  `
  const row = rows[0]
  const usable = Boolean(row && row.active)
  const valid = await verifyPassword(password, usable ? row.password_hash : await getDummyHash())
  if (!usable || !valid) {
    await failedLogin('lu', username, knownDevice)
    throw new ShopError('UNAUTHORIZED', 401, STAFF_DENIED)
  }

  const token = await withTransaction(async (tx) => {
    await tx`update shop.staff set last_login_at = now() where id = ${row.id}`
    return createSession(tx, { type: 'staff', id: row.id }, meta)
  })
  await clearQuota('lp', `${meta.ipHash}|${username}`)
  await clearQuota('lu', username)
  setSessionCookie(STAFF_COOKIE, token, COOKIE_DAYS)
  rememberDevice('staff', username)
  return toStaffUser(row)
}

export async function logoutStaff(): Promise<void> {
  await deleteSessionByToken(readToken(STAFF_COOKIE))
  clearSessionCookie(STAFF_COOKIE)
}

function assertNewPassword(next: string, current: string | null, username: string): void {
  const problem = newPasswordProblem(next, username)
  if (problem) throw new ShopError('INVALID_INPUT', 400, problem, { field: 'newPassword' })
  if (current !== null && next === current) {
    throw new ShopError('INVALID_INPUT', 400, 'Nova lozinka mora biti drugačija od trenutne.', { field: 'newPassword' })
  }
}

/** Promena sopstvene lozinke: proverava trenutnu, gasi sve ostale sesije i izdaje novu. */
export async function changeStaffPassword(
  staff: StaffUser,
  currentPassword: string,
  newPassword: string,
  meta: ClientMeta,
): Promise<StaffUser> {
  await enforceRateLimit('pw', `staff:${staff.id}`, 10)
  assertNewPassword(newPassword, currentPassword, staff.username)
  const rows = await getSql()<{ password_hash: string }[]>`
    select password_hash from shop.staff where id = ${staff.id} and active
  `
  if (!rows[0] || !(await verifyPassword(currentPassword, rows[0].password_hash))) {
    throw new ShopError('INVALID_INPUT', 400, 'Trenutna lozinka nije tačna.', { field: 'currentPassword' })
  }
  const hash = await hashPassword(newPassword)
  const token = await withTransaction(async (tx) => {
    await tx`
      update shop.staff
      set password_hash = ${hash}, must_change_password = false, session_valid_after = now()
      where id = ${staff.id}
    `
    await tx`delete from shop.sessions where staff_id = ${staff.id}`
    return createSession(tx, { type: 'staff', id: staff.id }, meta)
  })
  setSessionCookie(STAFF_COOKIE, token, COOKIE_DAYS)
  return { ...staff, mustChangePassword: false }
}

/**
 * Vlasnik postavlja lozinku drugom nalogu (nova radnica / zaboravljena lozinka).
 * Gasi sve sesije tog naloga; mustChange=true traži promenu pri prvoj prijavi.
 */
export async function setStaffPassword(
  db: ShopDb,
  staffId: string,
  username: string,
  plain: string,
  mustChange: boolean,
): Promise<void> {
  const problem = plain.length < 4 ? 'Privremena lozinka mora imati najmanje 4 znaka.' : null
  if (problem) throw new ShopError('INVALID_INPUT', 400, problem)
  if (!mustChange) assertNewPassword(plain, null, username)
  const hash = await hashPassword(plain)
  await db`
    update shop.staff
    set password_hash = ${hash}, must_change_password = ${mustChange}, session_valid_after = now()
    where id = ${staffId}
  `
  await db`delete from shop.sessions where staff_id = ${staffId}`
}

// ---------- kupci ----------

export interface CustomerRow {
  id: string
  email: string
  first_name: string
  last_name: string
  phone: string | null
  address: string | null
  city: string | null
  postal_code: string | null
  street: string | null
  house_number: string | null
  address_extra: string | null
  password_temp: boolean
}

export function toCustomerUser(row: CustomerRow): CustomerUser {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    address: row.address,
    city: row.city,
    postalCode: row.postal_code,
    street: row.street,
    houseNumber: row.house_number,
    addressExtra: row.address_extra,
    passwordTemp: row.password_temp,
  }
}

export const getCustomer = cache(async (): Promise<CustomerUser | null> => {
  const token = readToken(CUSTOMER_COOKIE)
  if (!token) return null
  const hash = sha256Hex(token)
  const rows = await getSql()<(CustomerRow & { stale: boolean })[]>`
    select c.id, c.email, c.first_name, c.last_name, c.phone, c.address, c.city, c.postal_code,
           c.street, c.house_number, c.address_extra, c.password_temp,
           ss.last_seen_at < now() - interval '5 minutes' as stale
    from shop.sessions ss
    join shop.customers c on c.id = ss.customer_id
    where ss.token_hash = ${hash}
      and ss.subject_type = 'customer'
      and ss.expires_at > now()
      and c.active
      and ss.created_at >= c.session_valid_after
  `
  const row = rows[0]
  if (!row) return null
  if (row.stale) await touchSession(hash, CUSTOMER_TTL_DAYS)
  return toCustomerUser(row)
})

export async function requireCustomer(): Promise<CustomerUser> {
  const customer = await getCustomer()
  if (!customer) throw new ShopError('UNAUTHORIZED', 401, ERROR_MESSAGES.UNAUTHORIZED)
  return customer
}

export async function loginCustomer(emailInput: string, password: string, meta: ClientMeta): Promise<CustomerUser> {
  const email = emailInput.trim().toLowerCase().slice(0, 254)
  const knownDevice = await guardLogin('customer', email, meta, { ip: 'ci', pair: 'cp', user: 'cu' })

  const rows = await getSql()<(CustomerRow & { password_hash: string; active: boolean })[]>`
    select id, email, first_name, last_name, phone, address, city, postal_code, street, house_number, address_extra, password_temp,
           password_hash, active
    from shop.customers where email = ${email}
  `
  const row = rows[0]
  const usable = Boolean(row && row.active)
  const valid = await verifyPassword(password, usable ? row.password_hash : await getDummyHash())
  if (!usable || !valid) {
    await failedLogin('cu', email, knownDevice)
    throw new ShopError('UNAUTHORIZED', 401, CUSTOMER_DENIED)
  }

  const token = await withTransaction(async (tx) => {
    await tx`update shop.customers set last_login_at = now() where id = ${row.id}`
    return createSession(tx, { type: 'customer', id: row.id }, meta)
  })
  await clearQuota('cp', `${meta.ipHash}|${email}`)
  await clearQuota('cu', email)
  setSessionCookie(CUSTOMER_COOKIE, token, COOKIE_DAYS)
  rememberDevice('customer', email)
  return toCustomerUser(row)
}

export async function registerCustomer(
  input: { email: string; password: string; firstName: string; lastName: string; phone: string | null },
  meta: ClientMeta,
): Promise<CustomerUser> {
  await enforceRateLimit('reg', meta.ipHash, LIMITS.register)
  assertNewPassword(input.password, null, input.email)
  const hash = await hashPassword(input.password)
  try {
    const result = await withTransaction(async (tx) => {
      const rows = await tx<CustomerRow[]>`
        insert into shop.customers (email, password_hash, first_name, last_name, phone)
        values (${input.email}, ${hash}, ${input.firstName}, ${input.lastName}, ${input.phone})
        returning id, email, first_name, last_name, phone, address, city, postal_code, street, house_number, address_extra, password_temp
      `
      const token = await createSession(tx, { type: 'customer', id: rows[0].id }, meta)
      return { row: rows[0], token }
    })
    setSessionCookie(CUSTOMER_COOKIE, result.token, COOKIE_DAYS)
    return toCustomerUser(result.row)
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ShopError('CONFLICT', 409, 'Nalog sa ovom e-mail adresom već postoji. Prijavite se.', {
        field: 'email',
      })
    }
    throw err
  }
}

export async function logoutCustomer(): Promise<void> {
  await deleteSessionByToken(readToken(CUSTOMER_COOKIE))
  clearSessionCookie(CUSTOMER_COOKIE)
}

export async function changeCustomerPassword(
  customer: CustomerUser,
  currentPassword: string,
  newPassword: string,
  meta: ClientMeta,
): Promise<void> {
  await enforceRateLimit('pw', `customer:${customer.id}`, 10)
  assertNewPassword(newPassword, currentPassword, customer.email)
  const rows = await getSql()<{ password_hash: string }[]>`
    select password_hash from shop.customers where id = ${customer.id} and active
  `
  if (!rows[0] || !(await verifyPassword(currentPassword, rows[0].password_hash))) {
    throw new ShopError('INVALID_INPUT', 400, 'Trenutna lozinka nije tačna.', { field: 'currentPassword' })
  }
  const hash = await hashPassword(newPassword)
  const token = await withTransaction(async (tx) => {
    await tx`
      update shop.customers set password_hash = ${hash}, password_temp = false, session_valid_after = now() where id = ${customer.id}
    `
    await tx`delete from shop.sessions where customer_id = ${customer.id}`
    return createSession(tx, { type: 'customer', id: customer.id }, meta)
  })
  setSessionCookie(CUSTOMER_COOKIE, token, COOKIE_DAYS)
}

/** Vlasnik resetuje lozinku kupca (nema slanja mejla): vraća privremenu lozinku za jednokratni prikaz. */
export async function resetCustomerPassword(db: ShopDb, customerId: string): Promise<string> {
  const temp = randomToken(9).replace(/[-_]/g, 'x').slice(0, 10)
  const hash = await hashPassword(temp)
  const rows = await db<{ id: string }[]>`
    update shop.customers set password_hash = ${hash}, password_temp = true, session_valid_after = now()
    where id = ${customerId} returning id
  `
  if (!rows[0]) throw new ShopError('NOT_FOUND', 404, ERROR_MESSAGES.NOT_FOUND)
  await db`delete from shop.sessions where customer_id = ${customerId}`
  return temp
}
