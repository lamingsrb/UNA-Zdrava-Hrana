// Lokalno stanje porudžbine: ključ pokušaja (idempotentnost), nacrt forme i opciono zapamćeni podaci kupca.
// Sve funkcije su bezbedne za pozive bez pregledača i kada je skladište blokirano (privatni režim).

const ATTEMPT_KEY = 'una-porudzbina-pokusaj-v1'
const REMEMBER_KEY = 'una-kupac-podaci-v1'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------- ključ pokušaja ----------

/**
 * Jedan ključ važi do uspešne porudžbine, bez obzira na izmene podataka: server po njemu prepoznaje
 * već primljenu porudžbinu (isti sadržaj vraća nju, drugačiji vraća IDEMPOTENCY_CONFLICT). Ključ se
 * na serveru upisuje tek uz napravljenu porudžbinu, pa je posle odbijenog pokušaja i dalje slobodan.
 */
export interface CheckoutAttempt {
  key: string
}

/** Nov UUID v4: crypto.randomUUID, a na starijim pregledačima i van HTTPS-a preko getRandomValues. */
export function newIdempotencyKey(): string {
  const c: Crypto | undefined = typeof crypto !== 'undefined' ? crypto : undefined
  if (c && typeof c.randomUUID === 'function') {
    try {
      return c.randomUUID()
    } catch {
      // nije bezbedan kontekst — nastavljamo sa getRandomValues
    }
  }
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex: string[] = []
  for (let i = 0; i < 16; i++) hex.push((bytes[i] + 0x100).toString(16).slice(1))
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex
    .slice(8, 10)
    .join('')}-${hex.slice(10, 16).join('')}`
}

export function loadAttempt(): CheckoutAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(ATTEMPT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CheckoutAttempt> | null
    if (!parsed || typeof parsed.key !== 'string' || !UUID_RE.test(parsed.key)) return null
    return { key: parsed.key }
  } catch {
    return null
  }
}

export function saveAttempt(attempt: CheckoutAttempt): void {
  try {
    window.sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify({ key: attempt.key }))
  } catch {
    // skladište nije dostupno — ključ ostaje u memoriji stranice
  }
}

export function clearAttempt(): void {
  try {
    window.sessionStorage.removeItem(ATTEMPT_KEY)
  } catch {
    // ništa
  }
}

// ---------- podaci kupca ----------

export interface CustomerValues {
  firstName: string
  lastName: string
  phone: string
  phone2: string
  email: string
  street: string
  houseNumber: string
  addressExtra: string
  city: string
  postalCode: string
  note: string
}

export const EMPTY_CUSTOMER: CustomerValues = {
  firstName: '',
  lastName: '',
  phone: '',
  phone2: '',
  email: '',
  street: '',
  houseNumber: '',
  addressExtra: '',
  city: '',
  postalCode: '',
  note: '',
}

const VALUE_KEYS = Object.keys(EMPTY_CUSTOMER) as Array<keyof CustomerValues>

/** "Kneza Miloša 12/4" -> ulica i broj; bez prepoznatog broja ceo tekst ostaje u ulici. */
export function splitAddress(address: string): { street: string; houseNumber: string; addressExtra: string } {
  const comma = address.indexOf(',')
  const first = (comma >= 0 ? address.slice(0, comma) : address).trim()
  const extra = comma >= 0 ? address.slice(comma + 1).trim() : ''
  const match = /^(.*\D)\s+(\d{1,4}\s?[a-z]?(?:\s?\/\s?\d{1,4})?|bb|b\.b\.)$/i.exec(first)
  return match ? { street: match[1].trim(), houseNumber: match[2], addressExtra: extra } : { street: first, houseNumber: '', addressExtra: extra }
}

function readValues(raw: string | null): CustomerValues | null {
  if (!raw) return null
  const parsed = JSON.parse(raw) as Record<string, unknown> | null
  if (!parsed || typeof parsed !== 'object') return null
  const out: CustomerValues = { ...EMPTY_CUSTOMER }
  VALUE_KEYS.forEach((field) => {
    const value = parsed[field]
    if (typeof value === 'string') out[field] = value.slice(0, 500)
  })
  // stariji zapis je imao adresu u jednom polju
  if (!out.street && typeof parsed.address === 'string') {
    const split = splitAddress(parsed.address)
    out.street = split.street
    out.houseNumber = split.houseNumber
    out.addressExtra = split.addressExtra
  }
  return out
}

/** Zapamćeno na uređaju, samo uz izričitu saglasnost kupca. */
export function loadRememberedCustomer(): CustomerValues | null {
  try {
    return readValues(window.localStorage.getItem(REMEMBER_KEY))
  } catch {
    return null
  }
}

export function saveRememberedCustomer(data: CustomerValues): void {
  try {
    const clean: Record<string, string> = {}
    VALUE_KEYS.forEach((field) => {
      // napomena važi za jednu porudžbinu
      if (field !== 'note') clean[field] = data[field].trim().slice(0, 200)
    })
    window.localStorage.setItem(REMEMBER_KEY, JSON.stringify(clean))
  } catch {
    // skladište nije dostupno
  }
}

export function forgetRememberedCustomer(): void {
  try {
    window.localStorage.removeItem(REMEMBER_KEY)
  } catch {
    // ništa
  }
}

// ---------- nacrt: ono što je upisano ostaje pri povratku u korpu ili osvežavanju, dok je tab otvoren ----------

const DRAFT_KEY = 'una-porudzbina-nacrt-v1'

export function loadDraft(): CustomerValues | null {
  try {
    return readValues(window.sessionStorage.getItem(DRAFT_KEY))
  } catch {
    return null
  }
}

export function saveDraft(values: CustomerValues): void {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(values))
  } catch {
    // skladište nije dostupno
  }
}

export function clearDraft(): void {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // ništa
  }
}
