// Kontrolna tabla — operacije: kupci, tim, podešavanja (samo server; bez 'use client').
// Svaka izmena ide u transakciji zajedno sa zapisom u dnevnik izmena (logAudit).
// Nikad ne vraća heševe lozinki, tokene sesija ni ip heševe; privremena lozinka se vraća samo jednom.
import { randomInt } from 'crypto'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getStaff, resetCustomerPassword, setStaffPassword } from '@/lib/shop/auth'
import { logAudit } from '@/lib/shop/audit'
import { revalidateSettings, rowToPublicSettings } from '@/lib/shop/catalog'
import type { SettingsRow } from '@/lib/shop/catalog'
import { hashPassword } from '@/lib/shop/crypto'
import {
  advisoryLock,
  getSql,
  iso,
  isoRequired,
  isShopConfigured,
  isUniqueViolation,
  withTransaction,
} from '@/lib/shop/db'
import type { ShopDb } from '@/lib/shop/db'
import { ShopError } from '@/lib/shop/errors'
import { formatRsd } from '@/lib/shop/format'
import { likePattern } from '@/lib/shop/search'
import type { DeliveryMethod, OrderStatus, PublicSettings, StaffRole, StaffUser } from '@/lib/shop/types'
import { uuidSchema } from '@/lib/shop/validation'

// ---------------------------------------------------------------------------
// Zaštita stranica Kontrolne table (layout radi isto, ali stranice i layout se renderuju paralelno,
// pa svaka stranica koja čita podatke na serveru sama proverava sesiju).
// ---------------------------------------------------------------------------

export type AdminPageGate = { kind: 'ok'; staff: StaffUser } | { kind: 'blocked' } | { kind: 'unavailable' }

export async function gateAdminPage(): Promise<AdminPageGate> {
  if (!isShopConfigured()) return { kind: 'unavailable' }
  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    return { kind: 'unavailable' }
  }
  if (!staff) redirect('/admin/prijava')
  if (staff.role !== 'admin') redirect('/pult')
  // layout tada prikazuje obaveznu promenu lozinke umesto sadržaja
  if (staff.mustChangePassword) return { kind: 'blocked' }
  return { kind: 'ok', staff }
}

// bez znakova koji se lako pobrkaju (0/o, 1/l/i)
const TEMP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

/**
 * Privremena lozinka člana tima: 12 nasumičnih znakova u grupama po 4 (npr. "kfq7-m2xp-9tzr", oko
 * 59 bita). Imena naloga su poznata, pa kratka lozinka (npr. 5 cifara) može da se pogodi pre nego
 * što je član tima promeni pri prvoj prijavi.
 */
export function generateTempPassword(): string {
  let out = ''
  for (let i = 0; i < 12; i += 1) {
    if (i > 0 && i % 4 === 0) out += '-'
    out += TEMP_ALPHABET.charAt(randomInt(0, TEMP_ALPHABET.length))
  }
  return out
}

// ---------------------------------------------------------------------------
// Kupci
// ---------------------------------------------------------------------------

export interface AdminCustomerListItem {
  /** uuid naloga; za kupca bez naloga `p-` + uuid njegove poslednje porudžbine (telefon ne ide u adresu) */
  id: string
  /** false = poručuje bez naloga, prepoznaje se po telefonu */
  registered: boolean
  email: string | null
  firstName: string
  lastName: string
  phone: string | null
  city: string | null
  active: boolean
  createdAt: string
  lastLoginAt: string | null
  orderCount: number
  /** zbir porudžbina bez otkazanih i vraćenih */
  totalSpent: number
  lastOrderAt: string | null
}

export interface AdminCustomerPage {
  items: AdminCustomerListItem[]
  total: number
  page: number
  pageSize: number
}

export interface AdminCustomerOrder {
  id: string
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  total: number
  itemCount: number
  createdAt: string
}

export interface AdminCustomerDetail extends AdminCustomerListItem {
  address: string | null
  postalCode: string | null
  updatedAt: string
  /** poslednjih 50 porudžbina, najnovije prve */
  orders: AdminCustomerOrder[]
}

export interface CustomerActionResult {
  customer: AdminCustomerDetail
  /** samo za reset lozinke — prikazuje se jednom */
  temporaryPassword: string | null
}

interface CustomerListRow {
  id: string
  registered: boolean
  email: string | null
  first_name: string
  last_name: string
  phone: string | null
  city: string | null
  active: boolean
  created_at: Date
  last_login_at: Date | null
  order_count: number | string | null
  total_spent: number | string | null
  last_order_at: Date | null
}

interface CustomerDetailRow extends CustomerListRow {
  address: string | null
  postal_code: string | null
  updated_at: Date
}

interface CustomerOrderRow {
  id: string
  code: number
  status: OrderStatus
  delivery_method: DeliveryMethod
  total: number | string
  item_count: number | string | null
  created_at: Date
}

const FOLD_FROM = 'čćžšđČĆŽŠĐ'
const FOLD_TO = 'cczsdcczsd'

/** Pretraga bez obzira na kvačice: "Đorđević" = "djordjevic" = "dordevic". */
function foldSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[čć]/g, 'c')
    .replace(/ž/g, 'z')
    .replace(/š/g, 's')
    .replace(/đ/g, 'd')
    .replace(/dj/g, 'd')
}

function searchTokens(q: string | null | undefined): string[] {
  if (!q) return []
  return q
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0)
    .slice(0, 6)
    .map((token) => token.slice(0, 60))
}

function mapCustomer(row: CustomerListRow): AdminCustomerListItem {
  return {
    id: row.id,
    registered: row.registered,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    city: row.city,
    active: row.active,
    createdAt: isoRequired(row.created_at),
    lastLoginAt: iso(row.last_login_at),
    orderCount: Number(row.order_count) || 0,
    totalSpent: Number(row.total_spent) || 0,
    lastOrderAt: iso(row.last_order_at),
  }
}

/** Porudžbine bez naloga vode se po telefonu; obrisani lični podaci se ne prikazuju. */
const GUEST_PREFIX = 'p-'

/** Svi koji su ikada poručili: nalozi i kupci bez naloga (jedan red po telefonu). */
function buyers(sql: ShopDb) {
  return sql`
    select c.id::text as id, true as registered, c.email, c.first_name, c.last_name, c.phone, c.city, c.active,
           c.created_at, c.last_login_at,
           coalesce(o.order_count, 0) as order_count, coalesce(o.total_spent, 0) as total_spent, o.last_order_at
    from shop.customers c
    left join lateral (
      select count(*)::int as order_count,
             sum(x.total) filter (where x.status not in ('otkazana', 'vracena')) as total_spent,
             max(x.created_at) as last_order_at
      from shop.orders x where x.customer_id = c.id
    ) o on true
    union all
    select ${GUEST_PREFIX} || l.id::text, false, l.email, l.first_name, l.last_name, g.phone, l.city, true,
           g.first_order_at, null::timestamptz, g.order_count, coalesce(g.total_spent, 0), g.last_order_at
    from (
      select x.phone, count(*)::int as order_count,
             sum(x.total) filter (where x.status not in ('otkazana', 'vracena')) as total_spent,
             min(x.created_at) as first_order_at, max(x.created_at) as last_order_at
      from shop.orders x where x.customer_id is null and x.anonymized_at is null
      group by x.phone
    ) g
    join lateral (
      select y.id, y.email, y.first_name, y.last_name, y.city
      from shop.orders y where y.customer_id is null and y.anonymized_at is null and y.phone = g.phone
      order by y.created_at desc, y.code desc limit 1
    ) l on true
  `
}

/** Lista kupaca sa brojem porudžbina, vrednošću i poslednjom porudžbinom (najskorije aktivni prvi). */
export async function listAdminCustomers(
  opts: { q?: string | null; page?: number | null; pageSize?: number | null } = {},
): Promise<AdminCustomerPage> {
  const sql = getSql()
  const pageSize = Math.max(1, Math.min(100, Math.floor(opts.pageSize || 25)))
  const page = Math.max(1, Math.min(10000, Math.floor(opts.page || 1)))
  const tokens = searchTokens(opts.q)

  // fragmenti se prave iznova za svaki upit
  const where = () => {
    let w = sql`true`
    for (const token of tokens) {
      const folded = likePattern(foldSearch(token))
      const raw = likePattern(token.toLowerCase())
      const digits = token.replace(/[^0-9]/g, '')
      let phone = sql`false`
      if (digits.length >= 3) {
        phone = sql`regexp_replace(coalesce(b.phone, ''), '[^0-9]', '', 'g') like ${'%' + digits + '%'}`
        if (digits.charAt(0) === '0' && digits.length >= 4) {
          // 064… → +38164…
          phone = sql`(${phone} or regexp_replace(coalesce(b.phone, ''), '[^0-9]', '', 'g') like ${
            '%381' + digits.slice(1) + '%'
          })`
        }
      }
      w = sql`${w} and (
        replace(translate(lower(b.first_name), ${FOLD_FROM}, ${FOLD_TO}), 'dj', 'd') like ${folded}
        or replace(translate(lower(b.last_name), ${FOLD_FROM}, ${FOLD_TO}), 'dj', 'd') like ${folded}
        or replace(translate(lower(coalesce(b.city, '')), ${FOLD_FROM}, ${FOLD_TO}), 'dj', 'd') like ${folded}
        or lower(coalesce(b.email, '')) like ${raw}
        or ${phone}
      )`
    }
    return w
  }

  const [countRows, rows] = await Promise.all([
    sql<{ total: number }[]>`with b as (${buyers(sql)}) select count(*)::int as total from b where ${where()}`,
    sql<CustomerListRow[]>`
      with b as (${buyers(sql)})
      select * from b where ${where()}
      order by coalesce(b.last_order_at, b.created_at) desc, b.id
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `,
  ])

  return {
    items: rows.map(mapCustomer),
    total: countRows[0] ? Number(countRows[0].total) : 0,
    page,
    pageSize,
  }
}

function mapCustomerOrder(o: CustomerOrderRow): AdminCustomerOrder {
  return {
    id: o.id,
    code: Number(o.code),
    status: o.status,
    deliveryMethod: o.delivery_method,
    total: Number(o.total) || 0,
    itemCount: Number(o.item_count) || 0,
    createdAt: isoRequired(o.created_at),
  }
}

/** Kupac bez naloga: podaci iz poslednje porudžbine i sve porudžbine sa istog telefona. */
export async function getGuestCustomer(orderId: string, db: ShopDb = getSql()): Promise<AdminCustomerDetail | null> {
  const rows = await db<(CustomerDetailRow & { orders: number })[]>`
    with mine as (
      select x.* from shop.orders x
      where x.customer_id is null and x.anonymized_at is null
        and x.phone = (select o.phone from shop.orders o where o.id = ${orderId} and o.customer_id is null and o.anonymized_at is null)
    ), totals as (
      select count(*)::int as order_count,
             sum(total) filter (where status not in ('otkazana', 'vracena')) as total_spent,
             min(created_at) as first_order_at, max(created_at) as last_order_at
      from mine
    )
    select ${GUEST_PREFIX} || l.id::text as id, false as registered, l.email, l.first_name, l.last_name, l.phone, a.address, a.city, a.postal_code,
           true as active, t.first_order_at as created_at, t.last_order_at as updated_at, null::timestamptz as last_login_at,
           t.order_count, coalesce(t.total_spent, 0) as total_spent, t.last_order_at
    from totals t
    join lateral (select * from mine order by created_at desc, code desc limit 1) l on true
    left join lateral (select address, city, postal_code from mine where address is not null order by created_at desc limit 1) a on true
  `
  const row = rows[0]
  if (!row) return null
  const orders = await db<CustomerOrderRow[]>`
    select id, code, status, delivery_method, total, item_count, created_at
    from shop.orders
    where customer_id is null and anonymized_at is null and phone = ${row.phone}
    order by created_at desc, code desc
    limit 50
  `
  return {
    ...mapCustomer(row),
    address: row.address,
    postalCode: row.postal_code,
    updatedAt: isoRequired(row.updated_at),
    orders: orders.map(mapCustomerOrder),
  }
}

export async function getAdminCustomer(id: string, db: ShopDb = getSql()): Promise<AdminCustomerDetail | null> {
  if (id.indexOf(GUEST_PREFIX) === 0) return getGuestCustomer(id.slice(GUEST_PREFIX.length), db)
  const rows = await db<CustomerDetailRow[]>`
    select c.id, true as registered, c.email, c.first_name, c.last_name, c.phone, c.address, c.city, c.postal_code, c.active,
           c.created_at, c.updated_at, c.last_login_at,
           coalesce(o.order_count, 0) as order_count,
           coalesce(o.total_spent, 0) as total_spent,
           o.last_order_at
    from shop.customers c
    left join lateral (
      select count(*)::int as order_count,
             sum(x.total) filter (where x.status not in ('otkazana', 'vracena')) as total_spent,
             max(x.created_at) as last_order_at
      from shop.orders x
      where x.customer_id = c.id
    ) o on true
    where c.id = ${id}
  `
  const row = rows[0]
  if (!row) return null
  const orders = await db<CustomerOrderRow[]>`
    select id, code, status, delivery_method, total, item_count, created_at
    from shop.orders
    where customer_id = ${id}
    order by created_at desc, code desc
    limit 50
  `
  return {
    ...mapCustomer(row),
    address: row.address,
    postalCode: row.postal_code,
    updatedAt: isoRequired(row.updated_at),
    orders: orders.map(mapCustomerOrder),
  }
}

/** Oznaka kupca iz adrese: uuid naloga ili `p-` + uuid porudžbine kupca bez naloga. */
export function parseCustomerRef(raw: string): string | null {
  const guest = raw.indexOf(GUEST_PREFIX) === 0
  const parsed = uuidSchema.safeParse(guest ? raw.slice(GUEST_PREFIX.length) : raw)
  if (!parsed.success) return null
  return guest ? GUEST_PREFIX + parsed.data : parsed.data
}

export const customerActionSchema = z
  .object({
    action: z.enum(['reset_password', 'deactivate', 'activate'], {
      errorMap: () => ({ message: 'Nepoznata radnja nad nalogom kupca.' }),
    }),
  })
  .strict()

export type CustomerAction = z.infer<typeof customerActionSchema>['action']

/** Reset lozinke / isključivanje / uključivanje naloga kupca. Isključivanje odmah poništava sve sesije. */
export async function applyCustomerAction(
  staff: StaffUser,
  id: string,
  action: CustomerAction,
): Promise<CustomerActionResult> {
  const result = await withTransaction(async (tx) => {
    const rows = await tx<{ id: string; active: boolean }[]>`
      select id, active from shop.customers where id = ${id} for update
    `
    const row = rows[0]
    if (!row) throw new ShopError('NOT_FOUND', 404, 'Kupac nije pronađen.')

    if (action === 'reset_password') {
      if (!row.active) {
        throw new ShopError(
          'CONFLICT',
          409,
          'Nalog kupca je isključen. Prvo ga uključite, pa onda postavite novu lozinku.',
        )
      }
      const temporary = await resetCustomerPassword(tx, id)
      await logAudit(staff, { action: 'customer.password_reset', entity: 'customer', entityId: id }, tx)
      return temporary
    }

    if (action === 'deactivate') {
      if (!row.active) return null
      await tx`
        update shop.customers
        set active = false, session_valid_after = now(), updated_at = now()
        where id = ${id}
      `
      await tx`delete from shop.sessions where customer_id = ${id}`
      await logAudit(staff, { action: 'customer.deactivate', entity: 'customer', entityId: id }, tx)
      return null
    }

    if (row.active) return null
    await tx`update shop.customers set active = true, updated_at = now() where id = ${id}`
    await logAudit(staff, { action: 'customer.activate', entity: 'customer', entityId: id }, tx)
    return null
  })

  const customer = await getAdminCustomer(id)
  if (!customer) throw new ShopError('NOT_FOUND', 404, 'Kupac nije pronađen.')
  return { customer, temporaryPassword: result }
}

// ---------------------------------------------------------------------------
// Tim
// ---------------------------------------------------------------------------

export interface AdminTeamMember {
  id: string
  username: string
  displayName: string
  role: StaffRole
  active: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  createdAt: string
}

export interface TeamSecretResult {
  member: AdminTeamMember
  /** prikazuje se samo jednom */
  temporaryPassword: string
}

interface StaffRow {
  id: string
  username: string
  display_name: string
  role: StaffRole
  active: boolean
  must_change_password: boolean
  last_login_at: Date | null
  created_at: Date
}

function mapStaff(row: StaffRow): AdminTeamMember {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    active: row.active,
    mustChangePassword: row.must_change_password,
    lastLoginAt: iso(row.last_login_at),
    createdAt: isoRequired(row.created_at),
  }
}

/** Ceo tim: aktivni prvi, administratori pre radnica, pa po imenu. */
export async function listTeam(db: ShopDb = getSql()): Promise<AdminTeamMember[]> {
  const rows = await db<StaffRow[]>`
    select id, username, display_name, role, active, must_change_password, last_login_at, created_at
    from shop.staff
    order by active desc, (role = 'admin') desc, lower(display_name), username
  `
  return rows.map(mapStaff)
}

export async function getTeamMember(id: string, db: ShopDb = getSql()): Promise<AdminTeamMember | null> {
  const rows = await db<StaffRow[]>`
    select id, username, display_name, role, active, must_change_password, last_login_at, created_at
    from shop.staff
    where id = ${id}
  `
  return rows[0] ? mapStaff(rows[0]) : null
}

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/
// imena naloga su poznata, pa i ručno upisana privremena lozinka mora da bude dovoljno duga
const TEMP_PASSWORD_RE = /^\S{10,64}$/

const usernameSchema = z
  .string({ required_error: 'Upišite korisničko ime.', invalid_type_error: 'Upišite korisničko ime.' })
  .max(64, 'Korisničko ime: najviše 32 znaka.')
  .transform((value) => value.trim().toLowerCase())
  .refine((value) => USERNAME_RE.test(value), {
    message: 'Korisničko ime: 3–32 znaka, mala slova, brojevi, tačka, crtica ili donja crta.',
  })

const displayNameSchema = z
  .string({ required_error: 'Upišite ime za prikaz.', invalid_type_error: 'Upišite ime za prikaz.' })
  .max(160, 'Ime za prikaz: najviše 80 znakova.')
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .refine((value) => value.length >= 1, { message: 'Upišite ime za prikaz.' })
  .refine((value) => value.length <= 80, { message: 'Ime za prikaz: najviše 80 znakova.' })

const roleSchema = z.enum(['admin', 'worker'], { errorMap: () => ({ message: 'Izaberite ulogu.' }) })

const tempPasswordSchema = z
  .string({ invalid_type_error: 'Privremena lozinka nije ispravna.' })
  .max(128, 'Privremena lozinka: najviše 64 znaka.')
  .optional()
  .nullable()
  .transform((value) => (value ? value.trim() : '') || null)
  .refine((value) => value === null || TEMP_PASSWORD_RE.test(value), {
    message: 'Privremena lozinka: 10–64 znaka, bez razmaka.',
  })

export const teamCreateSchema = z
  .object({
    username: usernameSchema,
    displayName: displayNameSchema,
    role: roleSchema,
    /** prazno → server generiše 12 nasumičnih znakova (generateTempPassword) */
    password: tempPasswordSchema,
  })
  .strict()

export const teamUpdateSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    role: roleSchema.optional(),
    active: z.boolean({ invalid_type_error: 'Neispravan status naloga.' }).optional(),
  })
  .strict()
  .refine((value) => value.displayName !== undefined || value.role !== undefined || value.active !== undefined, {
    message: 'Nema izmena za čuvanje.',
  })

export const teamActionSchema = z
  .object({ action: z.literal('reset_password', { errorMap: () => ({ message: 'Nepoznata radnja.' }) }) })
  .strict()

export type TeamCreateInput = z.infer<typeof teamCreateSchema>
export type TeamUpdateInput = z.infer<typeof teamUpdateSchema>

export async function createTeamMember(actor: StaffUser, input: TeamCreateInput): Promise<TeamSecretResult> {
  const temporaryPassword = input.password || generateTempPassword()
  const passwordHash = await hashPassword(temporaryPassword)
  let id: string
  try {
    id = await withTransaction(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        insert into shop.staff (username, display_name, role, password_hash, must_change_password, active)
        values (${input.username}, ${input.displayName}, ${input.role}, ${passwordHash}, true, true)
        returning id
      `
      const created = rows[0]
      if (!created) throw new ShopError('INTERNAL', 500, 'Član tima nije sačuvan. Pokušajte ponovo.')
      await logAudit(
        actor,
        {
          action: 'staff.create',
          entity: 'staff',
          entityId: created.id,
          details: { username: input.username, role: input.role },
        },
        tx,
      )
      return created.id
    })
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ShopError('CONFLICT', 409, 'Korisničko ime je zauzeto, izaberite drugo.', { field: 'username' })
    }
    throw err
  }
  const member = await getTeamMember(id)
  if (!member) throw new ShopError('NOT_FOUND', 404, 'Član tima nije pronađen.')
  return { member, temporaryPassword }
}

/**
 * Izmena imena, uloge ili statusa. Zaštite: ne možete isključiti niti oduzeti administratorska prava
 * sebi, i mora ostati bar jedan aktivan administrator (provera pod zaključavanjem).
 */
export async function updateTeamMember(actor: StaffUser, id: string, patch: TeamUpdateInput): Promise<AdminTeamMember> {
  await withTransaction(async (tx) => {
    await advisoryLock(tx, 'shop:staff-admins')
    const rows = await tx<{ id: string; username: string; display_name: string; role: StaffRole; active: boolean }[]>`
      select id, username, display_name, role, active from shop.staff where id = ${id} for update
    `
    const row = rows[0]
    if (!row) throw new ShopError('NOT_FOUND', 404, 'Član tima nije pronađen.')

    const isSelf = row.id === actor.id
    const nextName = patch.displayName !== undefined ? patch.displayName : row.display_name
    const nextRole: StaffRole = patch.role !== undefined ? patch.role : row.role
    const nextActive = patch.active !== undefined ? patch.active : row.active

    if (isSelf && !nextActive) {
      throw new ShopError('CONFLICT', 409, 'Ne možete da isključite sopstveni nalog.')
    }
    if (isSelf && nextRole !== 'admin') {
      throw new ShopError('CONFLICT', 409, 'Ne možete sebi da oduzmete administratorska prava.')
    }
    if (row.role === 'admin' && row.active && (nextRole !== 'admin' || !nextActive)) {
      const others = await tx<{ n: number }[]>`
        select count(*)::int as n from shop.staff where role = 'admin' and active and id <> ${id}
      `
      if (!others[0] || Number(others[0].n) === 0) {
        throw new ShopError('CONFLICT', 409, 'Mora ostati bar jedan aktivan administrator.')
      }
    }

    const fields: string[] = []
    const details: Record<string, unknown> = { username: row.username }
    if (nextName !== row.display_name) fields.push('displayName')
    if (nextRole !== row.role) {
      fields.push('role')
      details.role = { from: row.role, to: nextRole }
    }
    if (nextActive !== row.active) {
      fields.push('active')
      details.active = { from: row.active, to: nextActive }
    }
    if (!fields.length) return

    const deactivating = row.active && !nextActive
    await tx`
      update shop.staff
      set display_name = ${nextName}, role = ${nextRole}, active = ${nextActive}, updated_at = now()
          ${deactivating ? tx`, session_valid_after = now()` : tx``}
      where id = ${id}
    `
    if (deactivating) await tx`delete from shop.sessions where staff_id = ${id}`

    const action =
      fields.length === 1 && fields[0] === 'active' ? (nextActive ? 'staff.activate' : 'staff.deactivate') : 'staff.update'
    details.fields = fields
    await logAudit(actor, { action, entity: 'staff', entityId: id, details }, tx)
  })
  const member = await getTeamMember(id)
  if (!member) throw new ShopError('NOT_FOUND', 404, 'Član tima nije pronađen.')
  return member
}

/** Nova privremena lozinka za člana tima (mora da je promeni pri sledećoj prijavi; stare sesije se brišu). */
export async function resetTeamPassword(actor: StaffUser, id: string): Promise<TeamSecretResult> {
  if (id === actor.id) {
    throw new ShopError('CONFLICT', 409, 'Svoju lozinku menjate na stranici „Moj nalog“.')
  }
  const temporaryPassword = generateTempPassword()
  await withTransaction(async (tx) => {
    const rows = await tx<{ id: string; username: string; active: boolean }[]>`
      select id, username, active from shop.staff where id = ${id} for update
    `
    const row = rows[0]
    if (!row) throw new ShopError('NOT_FOUND', 404, 'Član tima nije pronađen.')
    if (!row.active) {
      throw new ShopError('CONFLICT', 409, 'Nalog je isključen. Prvo ga uključite, pa onda postavite novu lozinku.')
    }
    await setStaffPassword(tx, row.id, row.username, temporaryPassword, true)
    await logAudit(
      actor,
      { action: 'staff.password_reset', entity: 'staff', entityId: id, details: { username: row.username } },
      tx,
    )
  })
  const member = await getTeamMember(id)
  if (!member) throw new ShopError('NOT_FOUND', 404, 'Član tima nije pronađen.')
  return { member, temporaryPassword }
}

// ---------------------------------------------------------------------------
// Podešavanja prodavnice
// ---------------------------------------------------------------------------

export interface AdminSettings extends PublicSettings {
  updatedAt: string | null
  updatedByName: string | null
}

interface AdminSettingsRow extends SettingsRow {
  updated_at: Date | null
  updated_by_name: string | null
}

/** Polja koja vlasnik menja (redosled = redosled u dnevniku izmena). */
export const EDITABLE_SETTINGS_KEYS = [
  'storeOpen',
  'closedReason',
  'closedMessage',
  'announcement',
  'courierEnabled',
  'pickupEnabled',
  'courierName',
  'deliveryFee',
  'freeDeliveryOver',
  'deliveryTimeText',
  'orderCutoffText',
  'minOrder',
  'sellerName',
  'sellerPib',
  'sellerMb',
  'sellerAddress',
  'sellerEmail',
  'sellerPhone',
] as const

export type EditableSettingsKey = (typeof EDITABLE_SETTINGS_KEYS)[number]

/** Za ove ključeve dnevnik pamti i staru i novu vrednost (ostalo samo naziv polja). */
const TRACKED_VALUE_KEYS: EditableSettingsKey[] = [
  'storeOpen',
  'closedReason',
  'courierEnabled',
  'pickupEnabled',
  'deliveryFee',
  'freeDeliveryOver',
  'minOrder',
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function cleanText(value: string | null | undefined, multiline: boolean): string | null {
  if (value === undefined || value === null) return null
  let text = value.replace(/\r\n?/g, '\n')
  text = multiline ? text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ')
  text = text.trim()
  return text ? text : null
}

const optionalSettingText = (max: number, label: string, multiline = false) =>
  z
    .string({ invalid_type_error: `${label}: neispravan unos.` })
    .max(max * 2, `${label}: najviše ${max} znakova.`)
    .optional()
    .nullable()
    .transform((value) => cleanText(value, multiline))
    .refine((value) => value === null || value.length <= max, { message: `${label}: najviše ${max} znakova.` })

const requiredSettingText = (max: number, label: string) =>
  z
    .string({ required_error: `Popunite polje „${label}“.`, invalid_type_error: `Popunite polje „${label}“.` })
    .max(max * 2, `${label}: najviše ${max} znakova.`)
    .transform((value) => cleanText(value, false) || '')
    .refine((value) => value.length > 0, { message: `Popunite polje „${label}“.` })
    .refine((value) => value.length <= max, { message: `${label}: najviše ${max} znakova.` })

const moneyField = (label: string, max: number) =>
  z
    .number({ required_error: `${label}: upišite iznos.`, invalid_type_error: `${label}: upišite iznos.` })
    .finite(`${label}: upišite ispravan iznos.`)
    .min(0, `${label} ne može biti manji od 0.`)
    .max(max, `${label}: najviše ${formatRsd(max)}.`)
    .transform((value) => Math.round(value * 100) / 100)

const digitsField = (length: number, label: string) =>
  z
    .string({ invalid_type_error: `${label}: neispravan unos.` })
    .max(40, `${label} ima tačno ${length} cifara.`)
    .optional()
    .nullable()
    .transform((value) => (value ? value.replace(/[\s.\-]/g, '') : '') || null)
    .refine((value) => value === null || (value.length === length && /^[0-9]+$/.test(value)), {
      message: `${label} ima tačno ${length} cifara.`,
    })

const sellerEmailField = z
  .string({ invalid_type_error: 'Upišite ispravnu adresu e-pošte.' })
  .max(254, 'Adresa e-pošte je predugačka.')
  .optional()
  .nullable()
  .transform((value) => (value ? value.trim().toLowerCase() : '') || null)
  .refine((value) => value === null || EMAIL_RE.test(value), { message: 'Upišite ispravnu adresu e-pošte.' })

export const settingsUpdateSchema = z
  .object({
    storeOpen: z.boolean({ required_error: 'Izaberite da li je prodavnica otvorena.' }),
    /** izostavljeno = ostaje kako je */
    closedReason: z.enum(['uskoro', 'pauza'], { invalid_type_error: 'Izaberite šta kupci vide.' }).optional(),
    closedMessage: optionalSettingText(300, 'Poruka kada je prodavnica zatvorena', true),
    announcement: optionalSettingText(300, 'Obaveštenje'),
    courierEnabled: z.boolean({ required_error: 'Izaberite da li je dostava kurirom uključena.' }),
    pickupEnabled: z.boolean({ required_error: 'Izaberite da li je lično preuzimanje uključeno.' }),
    courierName: requiredSettingText(80, 'Kurirska služba'),
    /** null = kupac plaća dostavu kuriru po cenovniku kurirske službe */
    deliveryFee: moneyField('Cena dostave', 100000).nullable(),
    freeDeliveryOver: moneyField('Besplatna dostava od', 10000000)
      .nullable()
      .refine((value) => value === null || value > 0, { message: 'Upišite iznos veći od nule ili ostavite prazno.' }),
    deliveryTimeText: optionalSettingText(80, 'Rok isporuke'),
    orderCutoffText: optionalSettingText(200, 'Rok za porudžbine'),
    minOrder: moneyField('Minimalna porudžbina', 10000000),
    sellerName: optionalSettingText(120, 'Naziv prodavca'),
    sellerPib: digitsField(9, 'PIB'),
    sellerMb: digitsField(8, 'Matični broj'),
    sellerAddress: optionalSettingText(200, 'Adresa prodavca'),
    sellerEmail: sellerEmailField,
    sellerPhone: optionalSettingText(40, 'Telefon prodavca'),
    /** updatedAt koji je forma učitala — zaštita od istovremenih izmena */
    expectedUpdatedAt: z.string().max(40).optional().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.storeOpen && !value.courierEnabled && !value.pickupEnabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courierEnabled'],
        message: 'Uključite bar jedan način isporuke ili zatvorite prodavnicu.',
      })
    }
  })

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>

function mapAdminSettings(row: AdminSettingsRow): AdminSettings {
  return {
    ...rowToPublicSettings(row),
    updatedAt: iso(row.updated_at),
    updatedByName: row.updated_by_name,
  }
}

export async function getAdminSettings(db: ShopDb = getSql()): Promise<AdminSettings> {
  const rows = await db<AdminSettingsRow[]>`
    select s.store_open, s.closed_reason, s.closed_message, s.announcement, s.min_order, s.courier_enabled, s.pickup_enabled,
           s.delivery_fee, s.free_delivery_over, s.courier_name, s.delivery_time_text, s.order_cutoff_text,
           s.seller_name, s.seller_pib, s.seller_mb, s.seller_address, s.seller_email, s.seller_phone,
           s.updated_at, u.display_name as updated_by_name
    from shop.settings s
    left join shop.staff u on u.id = s.updated_by
    where s.id = true
  `
  const row = rows[0]
  if (!row) {
    throw new ShopError('SHOP_UNAVAILABLE', 503, 'Podešavanja prodavnice nisu pripremljena u bazi (pokrenite migraciju).')
  }
  return mapAdminSettings(row)
}

/** Čuva podešavanja (jedan red), upisuje ko je menjao i koja polja, pa osvežava keš prodavnice. */
export async function updateAdminSettings(actor: StaffUser, input: SettingsUpdateInput): Promise<AdminSettings> {
  const changedAny = await withTransaction(async (tx) => {
    const rows = await tx<AdminSettingsRow[]>`
      select store_open, closed_reason, closed_message, announcement, min_order, courier_enabled, pickup_enabled,
             delivery_fee, free_delivery_over, courier_name, delivery_time_text, order_cutoff_text,
             seller_name, seller_pib, seller_mb, seller_address, seller_email, seller_phone,
             updated_at, null::text as updated_by_name
      from shop.settings
      where id = true
      for update
    `
    const row = rows[0]
    if (!row) {
      throw new ShopError('SHOP_UNAVAILABLE', 503, 'Podešavanja prodavnice nisu pripremljena u bazi (pokrenite migraciju).')
    }
    const current = mapAdminSettings(row)
    if (input.expectedUpdatedAt && current.updatedAt && input.expectedUpdatedAt !== current.updatedAt) {
      throw new ShopError(
        'CONFLICT',
        409,
        'Podešavanja je u međuvremenu izmenio neko drugi. Učitajte najnovije vrednosti pa ponovite izmenu.',
        { reason: 'stale' },
      )
    }

    const next: Pick<PublicSettings, EditableSettingsKey> = {
      storeOpen: input.storeOpen,
      // otvorena prodavnica je puštena u rad, pa je svako sledeće zatvaranje pauza
      closedReason: input.storeOpen ? 'pauza' : input.closedReason || current.closedReason,
      closedMessage: input.closedMessage,
      announcement: input.announcement,
      courierEnabled: input.courierEnabled,
      pickupEnabled: input.pickupEnabled,
      courierName: input.courierName,
      deliveryFee: input.deliveryFee,
      freeDeliveryOver: input.freeDeliveryOver,
      deliveryTimeText: input.deliveryTimeText,
      orderCutoffText: input.orderCutoffText,
      minOrder: input.minOrder,
      sellerName: input.sellerName,
      sellerPib: input.sellerPib,
      sellerMb: input.sellerMb,
      sellerAddress: input.sellerAddress,
      sellerEmail: input.sellerEmail,
      sellerPhone: input.sellerPhone,
    }

    const fields: string[] = []
    const changes: Record<string, unknown> = {}
    for (const key of EDITABLE_SETTINGS_KEYS) {
      if (current[key] !== next[key]) {
        fields.push(key)
        if (TRACKED_VALUE_KEYS.indexOf(key) >= 0) changes[key] = { from: current[key], to: next[key] }
      }
    }
    if (!fields.length) return false

    await tx`
      update shop.settings set
        store_open = ${next.storeOpen},
        closed_reason = ${next.closedReason},
        closed_message = ${next.closedMessage},
        announcement = ${next.announcement},
        min_order = ${next.minOrder},
        courier_enabled = ${next.courierEnabled},
        pickup_enabled = ${next.pickupEnabled},
        delivery_fee = ${next.deliveryFee},
        free_delivery_over = ${next.freeDeliveryOver},
        courier_name = ${next.courierName},
        delivery_time_text = ${next.deliveryTimeText},
        order_cutoff_text = ${next.orderCutoffText},
        seller_name = ${next.sellerName},
        seller_pib = ${next.sellerPib},
        seller_mb = ${next.sellerMb},
        seller_address = ${next.sellerAddress},
        seller_email = ${next.sellerEmail},
        seller_phone = ${next.sellerPhone},
        updated_at = now(),
        updated_by = ${actor.id}
      where id = true
    `
    await logAudit(actor, { action: 'settings.update', entity: 'settings', details: { fields, ...changes } }, tx)
    return true
  })

  if (changedAny) revalidateSettings()
  return getAdminSettings()
}
