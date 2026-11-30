// Lokalno stanje kase: ključ pokušaja (idempotentnost) i opciono zapamćeni podaci kupca.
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

// ---------- zapamćeni podaci kupca (samo uz izričitu saglasnost) ----------

export interface RememberedCustomer {
  firstName: string
  lastName: string
  phone: string
  email: string
  address: string
  city: string
  postalCode: string
}

const REMEMBERED_FIELDS: Array<keyof RememberedCustomer> = [
  'firstName',
  'lastName',
  'phone',
  'email',
  'address',
  'city',
  'postalCode',
]

export function loadRememberedCustomer(): RememberedCustomer | null {
  try {
    const raw = window.localStorage.getItem(REMEMBER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    if (!parsed || typeof parsed !== 'object') return null
    const out: RememberedCustomer = { firstName: '', lastName: '', phone: '', email: '', address: '', city: '', postalCode: '' }
    REMEMBERED_FIELDS.forEach((field) => {
      const value = parsed[field]
      if (typeof value === 'string') out[field] = value.slice(0, 200)
    })
    return out
  } catch {
    return null
  }
}

export function saveRememberedCustomer(data: RememberedCustomer): void {
  try {
    const clean: Record<string, string> = {}
    REMEMBERED_FIELDS.forEach((field) => {
      clean[field] = (data[field] || '').trim().slice(0, 200)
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
