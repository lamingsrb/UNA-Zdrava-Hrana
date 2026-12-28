// Zod šeme za ulaze API-ja (server). Poruke su na srpskom jer se prikazuju korisniku.
import { z } from 'zod'

// Granica bez sopstvenog teksta inače vraća englesku poruku biblioteke.
z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case z.ZodIssueCode.too_small:
      return { message: issue.type === 'string' ? 'Polje je prekratko.' : 'Vrednost je premala.' }
    case z.ZodIssueCode.too_big:
      return { message: issue.type === 'string' ? 'Tekst je predugačak.' : 'Vrednost je prevelika.' }
    case z.ZodIssueCode.invalid_type:
      return { message: issue.received === 'undefined' ? 'Polje je obavezno.' : 'Vrednost nije ispravna.' }
    case z.ZodIssueCode.unrecognized_keys:
      return { message: 'Zahtev sadrži nepoznato polje. Osvežite stranicu.' }
    case z.ZodIssueCode.invalid_enum_value:
    case z.ZodIssueCode.invalid_literal:
    case z.ZodIssueCode.invalid_string:
    case z.ZodIssueCode.invalid_union:
      return { message: 'Vrednost nije ispravna.' }
    default:
      return { message: ctx.defaultError }
  }
})

// ---------- telefon ----------

/** "064 123 4567", "+381641234567", "00381 64…" -> "+381641234567"; null ako nije srpski broj. */
export function normalizePhone(input: string): string | null {
  let s = input.replace(/[\s\-\/().]/g, '')
  if (s.indexOf('00381') === 0) s = '+381' + s.slice(5)
  else if (s.indexOf('381') === 0) s = '+' + s
  else if (s.indexOf('0') === 0) s = '+381' + s.slice(1)
  if (!/^\+381[1-9]\d{6,9}$/.test(s)) return null
  return s
}

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ required_error: `${label} je obavezno polje.`, invalid_type_error: `${label} nije ispravno.` })
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(
      z
        .string()
        .min(min, `${label}: najmanje ${min} znaka.`)
        .max(max, `${label}: najviše ${max} znakova.`),
    )

const optionalText = (max: number, label: string) =>
  z
    .string()
    .max(max * 2)
    .optional()
    .nullable()
    .transform((v) => {
      if (v === undefined || v === null) return null
      const t = v.replace(/[ \t]+/g, ' ').trim()
      return t ? t : null
    })
    .refine((v) => v === null || v.length <= max, `${label}: najviše ${max} znakova.`)

export const phoneSchema = z
  .string({ required_error: 'Telefon je obavezan.' })
  .max(40, 'Telefon nije ispravan.')
  .transform((v, ctx) => {
    const n = normalizePhone(v)
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Unesite ispravan broj telefona (npr. 064 123 4567).' })
      return z.NEVER
    }
    return n
  })

export const emailSchema = z
  .string({ required_error: 'E-mail je obavezan.' })
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().min(5, 'E-mail nije ispravan.').max(254, 'E-mail nije ispravan.').email('E-mail nije ispravan.'))

const optionalEmail = z
  .string()
  .max(300)
  .optional()
  .nullable()
  .transform((v) => (v ? v.trim().toLowerCase() : ''))
  .pipe(z.union([z.literal(''), z.string().max(254).email('E-mail nije ispravan.')]))
  .transform((v) => (v === '' ? null : v))

/** Drugi broj telefona je neobavezan; prazno = null. */
const optionalPhone = z
  .string()
  .max(40, 'Telefon nije ispravan.')
  .optional()
  .nullable()
  .transform((v, ctx) => {
    if (!v || !v.trim()) return null
    const n = normalizePhone(v)
    if (!n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Unesite ispravan broj telefona (npr. 064 123 4567).' })
      return z.NEVER
    }
    return n
  })

/** "12", "12a", "12/4", "bb". Bez broja kurir ne može da nađe adresu. */
export const HOUSE_NUMBER_RE = /^(?:\d{1,4}\s?[a-zčćšđž]?(?:\s?[\/-]\s?\d{0,4}\s?[a-z]?)?|b\.?\s?b\.?)$/i

export const postalCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^\d{5}$/, 'Poštanski broj ima 5 cifara.'))

// ---------- porudžbina ----------

export const cartItemSchema = z
  .object({
    productId: z.number().int().positive(),
    quantity: z.number().positive().max(1000),
  })
  .strict()

export const orderInputSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    deliveryMethod: z.enum(['kurir', 'preuzimanje']),
    customer: z
      .object({
        firstName: trimmed(2, 60, 'Ime'),
        lastName: trimmed(2, 60, 'Prezime'),
        email: optionalEmail,
        phone: phoneSchema,
        phone2: optionalPhone,
        street: optionalText(120, 'Ulica'),
        houseNumber: optionalText(20, 'Broj'),
        addressExtra: optionalText(120, 'Sprat, stan, interfon'),
        city: optionalText(80, 'Mesto'),
        postalCode: z
          .string()
          .optional()
          .nullable()
          .transform((v) => (v ? v.replace(/\s+/g, '') : null)),
        note: optionalText(500, 'Napomena'),
      })
      .strict(),
    substitution: z.enum(['pozovi', 'zameni', 'izostavi']).default('pozovi'),
    items: z.array(cartItemSchema).min(1, 'Korpa je prazna.').max(50, 'Najviše 50 različitih artikala po porudžbini.'),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'Potrebno je da prihvatite uslove kupovine.' }),
    }),
    expectedSubtotal: z.number().nonnegative().optional(),
    /** ukupno sa dostavom koje je kupac video u kasi (PRICE_CHANGED ako se razlikuje) */
    expectedTotal: z.number().nonnegative().optional(),
    // skriveno polje-zamka za botove; ako ga ipak popuni menadžer lozinki, poruka je na srpskom
    website: z.string().max(0, 'Porudžbina nije poslata. Osvežite stranicu i pokušajte ponovo ili poručite telefonom.').optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.deliveryMethod !== 'kurir') return
    addressProblems(value.customer).forEach((p) => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customer', p.field], message: p.message })
    })
  })

export type OrderInput = z.infer<typeof orderInputSchema>

/** Provera adrese po poljima; ista za kasu, izmenu u Pultu i telefonsku porudžbinu. */
export function addressProblems(a: {
  street: string | null
  houseNumber: string | null
  city: string | null
  postalCode: string | null
}): { field: 'street' | 'houseNumber' | 'city' | 'postalCode'; message: string }[] {
  const out: { field: 'street' | 'houseNumber' | 'city' | 'postalCode'; message: string }[] = []
  if (!a.street || a.street.length < 2) out.push({ field: 'street', message: 'Unesite naziv ulice ili sela.' })
  if (!a.houseNumber) out.push({ field: 'houseNumber', message: 'Unesite broj (ili „bb").' })
  else if (!HOUSE_NUMBER_RE.test(a.houseNumber)) out.push({ field: 'houseNumber', message: 'Broj, npr. 12, 12a, 12/4 ili bb.' })
  if (!a.city || a.city.length < 2) out.push({ field: 'city', message: 'Unesite mesto.' })
  if (!a.postalCode || !/^[1-3]\d{4}$/.test(a.postalCode)) {
    out.push({ field: 'postalCode', message: 'Poštanski broj ima 5 cifara, npr. 34000.' })
  }
  return out
}

// ---------- lozinke i prijava ----------

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 200

/** null = ispravno; inače poruka greške. */
export function newPasswordProblem(password: string, username?: string | null): string | null {
  if (password.length < PASSWORD_MIN) return `Lozinka mora imati najmanje ${PASSWORD_MIN} znakova.`
  if (password.length > PASSWORD_MAX) return `Lozinka može imati najviše ${PASSWORD_MAX} znakova.`
  if (username && password.toLowerCase() === username.toLowerCase()) return 'Lozinka ne sme biti ista kao korisničko ime.'
  if (/^(.)\1*$/.test(password)) return 'Lozinka ne sme biti jedan isti znak ponovljen.'
  if (password === '12345678' || password === '123456789' || password === 'password' || password === 'lozinka123') {
    return 'Izaberite manje predvidljivu lozinku.'
  }
  return null
}

export const staffLoginSchema = z
  .object({
    username: z
      .string()
      .max(64)
      .transform((v) => v.trim().toLowerCase()),
    password: z.string().min(1, 'Unesite lozinku.').max(PASSWORD_MAX),
  })
  .strict()

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Unesite trenutnu lozinku.').max(PASSWORD_MAX),
    newPassword: z.string().max(PASSWORD_MAX),
  })
  .strict()

export const customerLoginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Unesite lozinku.').max(PASSWORD_MAX),
  })
  .strict()

export const customerRegisterSchema = z
  .object({
    email: emailSchema,
    password: z.string().max(PASSWORD_MAX),
    firstName: trimmed(2, 60, 'Ime'),
    lastName: trimmed(2, 60, 'Prezime'),
    phone: z
      .string()
      .max(40)
      .optional()
      .nullable()
      .transform((v, ctx) => {
        if (!v || !v.trim()) return null
        const n = normalizePhone(v)
        if (!n) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Unesite ispravan broj telefona (npr. 064 123 4567).' })
          return z.NEVER
        }
        return n
      }),
    termsAccepted: z.literal(true, {
      errorMap: () => ({ message: 'Potrebno je da prihvatite uslove i politiku privatnosti.' }),
    }),
    website: z.string().max(0, 'Nalog nije napravljen. Osvežite stranicu i pokušajte ponovo.').optional(),
  })
  .strict()

export const customerProfileSchema = z
  .object({
    firstName: trimmed(2, 60, 'Ime'),
    lastName: trimmed(2, 60, 'Prezime'),
    phone: z
      .string()
      .max(40)
      .optional()
      .nullable()
      .transform((v, ctx) => {
        if (!v || !v.trim()) return null
        const n = normalizePhone(v)
        if (!n) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Unesite ispravan broj telefona (npr. 064 123 4567).' })
          return z.NEVER
        }
        return n
      }),
    street: optionalText(120, 'Ulica'),
    houseNumber: optionalText(20, 'Broj'),
    addressExtra: optionalText(120, 'Sprat, stan, interfon'),
    city: optionalText(80, 'Mesto'),
    postalCode: z
      .string()
      .optional()
      .nullable()
      .transform((v, ctx) => {
        if (!v || !v.trim()) return null
        const s = v.replace(/\s+/g, '')
        if (!/^\d{5}$/.test(s)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Poštanski broj ima 5 cifara.' })
          return z.NEVER
        }
        return s
      }),
  })
  .strict()

// ---------- radnje osoblja nad porudžbinom ----------

const ORDER_STATUSES = ['nova', 'u_pripremi', 'spakovana', 'poslata', 'isporucena', 'vracena', 'otkazana'] as const

export const staffOrderActionSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('set_status'),
      /** status koji ekran prikazuje; ako se razlikuje od stvarnog → 409 (zastareo prikaz) */
      from: z.enum(ORDER_STATUSES).optional(),
      to: z.enum(ORDER_STATUSES),
      reason: optionalText(300, 'Razlog'),
    })
    .strict(),
  z.object({ action: z.literal('item_picked'), itemId: z.string().uuid(), picked: z.boolean() }).strict(),
  z.object({ action: z.literal('item_missing'), itemId: z.string().uuid(), missing: z.boolean() }).strict(),
  z
    .object({
      action: z.literal('item_weight'),
      itemId: z.string().uuid(),
      packedQuantity: z.number().positive().max(100).nullable(),
      /** radnica je potvrdila količinu koja se više od 15 % razlikuje od poručene */
      confirmed: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('item_replace'),
      itemId: z.string().uuid(),
      productId: z.number().int().positive(),
      quantity: z.number().positive().max(100),
    })
    .strict(),
  z
    .object({
      action: z.literal('item_add'),
      productId: z.number().int().positive(),
      quantity: z.number().positive().max(100),
    })
    .strict(),
  z
    .object({
      action: z.literal('details'),
      firstName: trimmed(2, 60, 'Ime'),
      lastName: trimmed(2, 60, 'Prezime'),
      phone: phoneSchema,
      phone2: optionalPhone,
      deliveryMethod: z.enum(['kurir', 'preuzimanje']),
      street: optionalText(120, 'Ulica'),
      houseNumber: optionalText(20, 'Broj'),
      addressExtra: optionalText(120, 'Sprat, stan, interfon'),
      city: optionalText(80, 'Mesto'),
      postalCode: optionalText(5, 'Poštanski broj'),
    })
    .strict(),
  z.object({ action: z.literal('receipt'), done: z.boolean(), receiptNumber: optionalText(60, 'Broj računa') }).strict(),
  /** stanje artikla u prodavnici, direktno sa stavke (npr. posle „nema na stanju") */
  z.object({ action: z.literal('item_stock'), itemId: z.string().uuid(), stockStatus: z.enum(['na_stanju', 'malo', 'nema']) }).strict(),
  z
    .object({
      action: z.literal('delivery_fee'),
      /** null = kupac plaća kuriru po njegovom cenovniku */
      deliveryFee: z.number().min(0).max(100000).nullable(),
    })
    .strict(),
  z
    .object({
      action: z.literal('cod_paid'),
      amount: z.number().min(0).max(10000000).nullable(),
      paidAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum nije ispravan.')
        .nullable(),
    })
    .strict(),
  z.object({ action: z.literal('restore'), reason: trimmed(3, 300, 'Razlog') }).strict(),
  z
    .object({
      action: z.literal('return_items'),
      items: z
        .array(z.object({ itemId: z.string().uuid(), quantity: z.number().positive().max(1000) }).strict())
        .min(1, 'Izaberite bar jedan artikal.')
        .max(60),
      reason: trimmed(3, 300, 'Razlog'),
      refundAmount: z.number().min(0).max(10000000),
    })
    .strict(),
  z
    .object({
      action: z.literal('courier'),
      courierName: optionalText(80, 'Kurirska služba'),
      trackingNumber: optionalText(80, 'Broj pošiljke'),
    })
    .strict(),
  z.object({ action: z.literal('note'), internalNote: optionalText(1000, 'Interna napomena') }).strict(),
  z.object({ action: z.literal('assign'), staffId: z.string().uuid().nullable() }).strict(),
  z.object({ action: z.literal('new_link') }).strict(),
  z.object({ action: z.literal('anonymize') }).strict(),
])

export type StaffOrderAction = z.infer<typeof staffOrderActionSchema>
/** telo zahteva kako ga šalje ekran (pre čišćenja) */
export type StaffOrderActionInput = z.input<typeof staffOrderActionSchema>

export const uuidSchema = z.string().uuid()

// ---------- slanje ----------

export const shipmentCreateSchema = z
  .object({
    orderId: z.string().uuid(),
    weightG: z.number().int().min(1, 'Upišite masu paketa.').max(200000, 'Masa paketa je prevelika.'),
    parcels: z.number().int().min(1).max(20).default(1),
    note: optionalText(200, 'Napomena za kurira'),
    trackingNumber: optionalText(80, 'Broj pošiljke'),
  })
  .strict()

export const shipmentActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('number'), trackingNumber: optionalText(80, 'Broj pošiljke') }).strict(),
  z.object({ action: z.literal('retry') }).strict(),
  z.object({ action: z.literal('cancel') }).strict(),
])

export const labelsPrintedSchema = z.object({ shipmentIds: z.array(z.string().uuid()).min(1).max(100) }).strict()

export const handoverSchema = z
  .object({
    orderIds: z.array(z.string().uuid()).min(1, 'Izaberite bar jedan paket.').max(100),
    courierName: optionalText(80, 'Kurir'),
  })
  .strict()

export const codPaidSchema = z
  .object({
    orderIds: z.array(z.string().uuid()).min(1, 'Izaberite bar jednu porudžbinu.').max(200),
    paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum nije ispravan.'),
  })
  .strict()

export const shippingSettingsSchema = z
  .object({
    carrier: z.enum(['rucno', 'post_express']),
    trackingUrlTemplate: optionalText(300, 'Link za praćenje').refine(
      (v) => v === null || (/^https:\/\/\S+$/.test(v) && v.indexOf('{broj}') > 0),
      'Link počinje sa https:// i sadrži {broj} na mestu broja pošiljke.',
    ),
    defaultWeightG: z.number().int().min(1).max(100000),
    maxWeightG: z.number().int().min(1000).max(200000),
    contentText: trimmed(2, 100, 'Sadržaj paketa'),
    senderName: optionalText(80, 'Pošiljalac'),
    senderContact: optionalText(80, 'Kontakt osoba'),
    senderPhone: optionalPhone,
    senderStreet: optionalText(120, 'Ulica'),
    senderNumber: optionalText(20, 'Broj'),
    senderPostal: optionalText(5, 'Poštanski broj').refine((v) => v === null || /^\d{5}$/.test(v), 'Poštanski broj ima 5 cifara.'),
    senderCity: optionalText(80, 'Mesto'),
    codAccount: optionalText(24, 'Račun').refine(
      (v) => v === null || /^\d{3}-\d{1,13}-\d{2}$/.test(v),
      'Račun upišite sa crticama, npr. 160-123456-78.',
    ),
    paymentCode: z.string().regex(/^\d{3}$/, 'Šifra plaćanja ima 3 cifre.'),
    courierPickup: z.boolean(),
    codDueDays: z.number().int().min(1).max(60),
    notifyNewOrders: z.boolean(),
  })
  .strict()

export type ShippingSettingsInput = z.infer<typeof shippingSettingsSchema>

// ---------- reklamacije i odustanci ----------

export const claimCreateSchema = z
  .object({
    orderId: z.string().uuid().nullable(),
    kind: z.enum(['reklamacija', 'odustanak', 'povrat']),
    description: trimmed(2, 2000, 'Opis'),
  })
  .strict()

export const claimUpdateSchema = z
  .object({
    status: z.enum(['otvorena', 'odgovoreno', 'resena', 'odbijena']),
    resolution: optionalText(2000, 'Odgovor'),
    refundAmount: z.number().min(0).max(10000000).nullable(),
  })
  .strict()
