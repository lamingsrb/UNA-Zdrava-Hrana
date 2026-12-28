// Polja, provera i telo zahteva za porudžbinu. Čiste funkcije, ista šema kao na serveru.
import type { CartLine, DeliveryMethod, Substitution } from '@/lib/shop/types'
import { addressProblems, orderInputSchema, type OrderInput } from '@/lib/shop/validation'
import type { CustomerValues } from './checkout-storage'

export type FieldKey = keyof CustomerValues | 'termsAccepted'

/** Redosled na strani: greška se prvo prikazuje na polju koje je najviše. */
export const FIELD_ORDER: FieldKey[] = [
  'firstName',
  'lastName',
  'phone',
  'phone2',
  'email',
  'city',
  'postalCode',
  'street',
  'houseNumber',
  'addressExtra',
  'note',
  'termsAccepted',
]

export const FIELD_IDS: Record<FieldKey, string> = {
  firstName: 'checkout-first-name',
  lastName: 'checkout-last-name',
  phone: 'checkout-phone',
  phone2: 'checkout-phone2',
  email: 'checkout-email',
  city: 'checkout-city',
  postalCode: 'checkout-postal-code',
  street: 'checkout-address',
  houseNumber: 'checkout-house-number',
  addressExtra: 'checkout-address-extra',
  note: 'checkout-note',
  termsAccepted: 'checkout-terms',
}

/** zamenski ključ samo za proveru u pregledaču; pravi se dodeljuje pri slanju */
const CHECK_KEY = '00000000-0000-4000-8000-000000000000'

export function toFieldKey(path: string): FieldKey | null {
  const key = path.indexOf('customer.') === 0 ? path.slice('customer.'.length) : path
  return FIELD_ORDER.indexOf(key as FieldKey) >= 0 ? (key as FieldKey) : null
}

export function omitKey(source: Record<string, string>, key: string): Record<string, string> {
  const next: Record<string, string> = {}
  Object.keys(source).forEach((k) => {
    if (k !== key) next[k] = source[k]
  })
  return next
}

/** Popunjava samo prazna polja; ono što je kupac već otkucao se ne dira. */
export function fillEmpty(prev: CustomerValues, source: Partial<CustomerValues>): CustomerValues {
  const next: CustomerValues = { ...prev }
  // adresa je celina: popunjava se samo kada kupac još nije počeo da je upisuje
  const addressStarted = Boolean(prev.street.trim() || prev.city.trim() || prev.houseNumber.trim())
  let changed = false
  ;(Object.keys(source) as Array<keyof CustomerValues>).forEach((key) => {
    const partOfAddress = key === 'street' || key === 'houseNumber' || key === 'addressExtra' || key === 'city' || key === 'postalCode'
    if (partOfAddress && addressStarted) return
    const incoming = source[key]
    if (incoming && !next[key].trim()) {
      next[key] = incoming
      changed = true
    }
  })
  return changed ? next : prev
}

function optionalValue(value: string): string | null {
  return value.trim() ? value : null
}

export function buildPayload(method: DeliveryMethod, values: CustomerValues, substitution: Substitution, lines: CartLine[], key: string = CHECK_KEY) {
  const kurir = method === 'kurir'
  return {
    idempotencyKey: key,
    deliveryMethod: method,
    customer: {
      firstName: values.firstName,
      lastName: values.lastName,
      email: optionalValue(values.email),
      phone: values.phone,
      phone2: optionalValue(values.phone2),
      street: kurir ? optionalValue(values.street) : null,
      houseNumber: kurir ? optionalValue(values.houseNumber) : null,
      addressExtra: kurir ? optionalValue(values.addressExtra) : null,
      city: kurir ? optionalValue(values.city) : null,
      postalCode: kurir ? optionalValue(values.postalCode) : null,
      note: optionalValue(values.note),
    },
    substitution,
    items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    termsAccepted: true as const,
  }
}

export interface ClientCheck {
  errors: Record<string, string>
  general: string | null
  data: OrderInput | null
}

/** Sve greške odjednom: adresa se proverava i kada je neko drugo polje neispravno. */
export function checkOrder(
  method: DeliveryMethod,
  values: CustomerValues,
  substitution: Substitution,
  lines: CartLine[],
  termsAccepted: boolean,
): ClientCheck {
  const result = orderInputSchema.safeParse(buildPayload(method, values, substitution, lines))
  const errors: Record<string, string> = {}
  let general: string | null = null
  if (!result.success) {
    result.error.issues.forEach((issue) => {
      const key = toFieldKey(issue.path.join('.'))
      if (key) {
        if (!errors[key]) errors[key] = issue.message
      } else if (general === null) {
        general = issue.message
      }
    })
  }
  if (method === 'kurir') {
    const clean = (value: string) => value.replace(/\s+/g, ' ').trim() || null
    addressProblems({
      street: clean(values.street),
      houseNumber: clean(values.houseNumber),
      city: clean(values.city),
      postalCode: values.postalCode.replace(/\s+/g, '') || null,
    }).forEach((problem) => {
      if (!errors[problem.field]) errors[problem.field] = problem.message
    })
  }
  if (!termsAccepted) errors.termsAccepted = 'Potrebno je da prihvatite uslove kupovine.'
  return { errors, general, data: result.success ? result.data : null }
}
