// Nalog kupca (samo server): izmena profila i token praćenja za vlasnika porudžbine.
// Prijava, registracija, odjava i lozinka su u auth.ts; ovde je samo ono što auth.ts ne pokriva.
import type { z } from 'zod'
import { toCustomerUser } from './auth'
import { trackingToken } from './crypto'
import { getSql } from './db'
import { ERROR_MESSAGES, ShopError } from './errors'
import { composeAddress } from './format'
import type { CustomerUser } from './types'
import type { customerProfileSchema } from './validation'

/** Izlaz customerProfileSchema (telefon je već normalizovan na +381…, prazno = null). */
export type CustomerProfileInput = z.output<typeof customerProfileSchema>

interface CustomerProfileRow {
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
}

/** Menja ime, telefon i adresu prijavljenog kupca; e-mail se ne menja ovde. */
export async function updateCustomerProfile(customerId: string, input: CustomerProfileInput): Promise<CustomerUser> {
  const sql = getSql()
  const rows = await sql<CustomerProfileRow[]>`
    update shop.customers
    set first_name = ${input.firstName},
        last_name = ${input.lastName},
        phone = ${input.phone ?? null},
        address = ${composeAddress(input.street, input.houseNumber, input.addressExtra)},
        street = ${input.street ?? null},
        house_number = ${input.houseNumber ?? null},
        address_extra = ${input.addressExtra ?? null},
        city = ${input.city ?? null},
        postal_code = ${input.postalCode ?? null}
    where id = ${customerId} and active
    returning id, email, first_name, last_name, phone, address, city, postal_code, street, house_number, address_extra
  `
  const row = rows[0]
  if (!row) throw new ShopError('UNAUTHORIZED', 401, ERROR_MESSAGES.UNAUTHORIZED)
  return toCustomerUser(row)
}

/**
 * Token praćenja za porudžbinu koja pripada prijavljenom kupcu (kada otvori praćenje bez linka,
 * npr. sa drugog uređaja). Vraća null ako porudžbina ne postoji ili nije njegova.
 */
export async function ownerTrackingToken(code: number, customerId: string): Promise<string | null> {
  if (!Number.isSafeInteger(code) || code <= 0) return null
  const sql = getSql()
  const rows = await sql<{ id: string; tracking_version: number }[]>`
    select id, tracking_version from shop.orders where code = ${code} and customer_id = ${customerId} limit 1
  `
  const row = rows[0]
  return row ? trackingToken(row.id, row.tracking_version) : null
}
