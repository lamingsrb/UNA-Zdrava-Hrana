// Zod šeme za ulaze API-ja (server). Poruke su na srpskom jer se prikazuju korisniku.
import { z } from 'zod'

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
        address: optionalText(200, 'Adresa'),
        city: optionalText(80, 'Mesto'),
        postalCode: z
          .string()
          .optional()
          .nullable()
          .transform((v) => (v ? v.replace(/\s+/g, '') : null)),
        note: optionalText(500, 'Napomena'),
      })
      .strict(),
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
    const c = value.customer
    if (!c.address || c.address.length < 5) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customer', 'address'], message: 'Unesite adresu za dostavu.' })
    }
    if (!c.city || c.city.length < 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customer', 'city'], message: 'Unesite mesto.' })
    }
    if (!c.postalCode || !/^\d{5}$/.test(c.postalCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customer', 'postalCode'],
        message: 'Poštanski broj ima 5 cifara.',
      })
    }
  })

export type OrderInput = z.infer<typeof orderInputSchema>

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
    address: optionalText(200, 'Adresa'),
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
])

export type StaffOrderAction = z.infer<typeof staffOrderActionSchema>

export const uuidSchema = z.string().uuid()
