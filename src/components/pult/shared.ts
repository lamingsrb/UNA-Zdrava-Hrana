// Zajedničke konstante i pomoćne funkcije UNA Pulta.
// Namerno BEZ 'use client': poziva se i iz Server Components (stranice, layout) i iz klijentskih komponenti.
import type { DeliveryMethod, OrderStatus, PaymentMethod, StaffOrderListItem, StaffRole } from '@/lib/shop/types'

export const PULT_HOME = '/pult'
export const PULT_LOGIN = '/pult/prijava'
export const PULT_ACCOUNT = '/pult/nalog'
export const ADMIN_HOME = '/admin'
export const ORDERS_API = '/api/pult/porudzbine'

/** Događaj kojim brojač „nove" u zaglavlju prebacuje tablu na karticu (bez ponovnog učitavanja strane). */
export const PULT_TAB_EVENT = 'una-pult:tab'

/** Interna putanja posle prijave (bez open-redirect-a). Radnice: samo /pult; vlasnik: i /admin. */
export function safePultNext(next: string | string[] | null | undefined, role?: StaffRole | null): string | null {
  const value = Array.isArray(next) ? next[0] : next
  if (!value || typeof value !== 'string' || value.length > 512) return null
  if (value.charAt(0) !== '/' || value.indexOf('//') === 0 || value.indexOf('\\') !== -1) return null
  const prefixes = role === 'admin' ? ['/pult', '/admin'] : ['/pult']
  for (const prefix of prefixes) {
    const inside = value === prefix || value.indexOf(prefix + '/') === 0 || value.indexOf(prefix + '?') === 0
    if (!inside) continue
    if (value.indexOf(prefix + '/prijava') === 0) return null
    return value
  }
  return null
}

export function pultOrderPath(code: number): string {
  return `/pult/porudzbina/${code}`
}

export function pultSlipPath(code: number, print = false): string {
  return `/pult/porudzbina/${code}/otpremnica${print ? '?print=1' : ''}`
}

/** API putanja jedne porudžbine — ruta prihvata i broj porudžbine (1001) umesto UUID-a. */
export function orderApiPath(code: number): string {
  return `${ORDERS_API}/${code}`
}

// ---------- kartice table ----------

export type PultTab = 'nova' | 'u_pripremi' | 'spakovana' | 'poslata' | 'sve'

export interface PultTabDef {
  key: PultTab
  label: string
  /** status za API (?status=) */
  query: string
  /** aktivne kartice: najstarije prvo; „Sve": najnovije prvo */
  order: 'oldest' | 'newest'
  empty: string
  emptyHint: string
}

export const PULT_TABS: PultTabDef[] = [
  {
    key: 'nova',
    label: 'Nove',
    query: 'nova',
    order: 'oldest',
    empty: 'Nema novih porudžbina — sve je spakovano',
    emptyHint: 'Nova porudžbina će se pojaviti ovde sama. Uključite zvuk da je čujete.',
  },
  {
    key: 'u_pripremi',
    label: 'U pripremi',
    query: 'u_pripremi',
    order: 'oldest',
    empty: 'Ništa se trenutno ne pakuje',
    emptyHint: 'Preuzmite novu porudžbinu iz kartice „Nove".',
  },
  {
    key: 'spakovana',
    label: 'Spakovane',
    query: 'spakovana',
    order: 'oldest',
    empty: 'Nema spakovanih porudžbina',
    emptyHint: 'Ovde čekaju porudžbine za kurira i za preuzimanje u radnji.',
  },
  {
    key: 'poslata',
    label: 'Poslate',
    query: 'poslata',
    order: 'oldest',
    empty: 'Nema pošiljki kod kurira',
    emptyHint: 'Pošiljke predate kuriru stoje ovde dok kupac ne preuzme paket.',
  },
  {
    key: 'sve',
    label: 'Sve',
    query: 'sve',
    order: 'newest',
    empty: 'Još nema porudžbina',
    emptyHint: 'Kada stigne prva porudžbina, biće ovde.',
  },
]

export function isPultTab(value: unknown): value is PultTab {
  return value === 'nova' || value === 'u_pripremi' || value === 'spakovana' || value === 'poslata' || value === 'sve'
}

export function parsePultTab(value: string | string[] | null | undefined): PultTab {
  const raw = Array.isArray(value) ? value[0] : value
  return isPultTab(raw) ? raw : 'nova'
}

export function pultTabDef(tab: PultTab): PultTabDef {
  return PULT_TABS.filter((t) => t.key === tab)[0] || PULT_TABS[0]
}

// ---------- prikaz ----------

export function customerName(order: Pick<StaffOrderListItem, 'firstName' | 'lastName'>): string {
  const name = `${order.firstName || ''} ${order.lastName || ''}`.trim()
  return name || 'Kupac bez imena'
}

export function paymentLabel(method: PaymentMethod): string {
  return method === 'pouzece' ? 'Plaćanje pouzećem' : 'Plaćanje u radnji'
}

export function methodShortLabel(method: DeliveryMethod): string {
  return method === 'kurir' ? 'Kurir' : 'Preuzimanje u radnji'
}

/** Koliko dugo porudžbina čeka: posle 20 min žuto (med), posle 60 min crveno. Samo nove i u pripremi. */
export type WaitTone = 'ok' | 'honey' | 'rose'
export const WAIT_HONEY_MINUTES = 20
export const WAIT_ROSE_MINUTES = 60

export function waitTone(createdAt: string, status: OrderStatus, now: number | null): WaitTone {
  if (now === null) return 'ok'
  if (status !== 'nova' && status !== 'u_pripremi') return 'ok'
  const minutes = (now - Date.parse(createdAt)) / 60000
  if (!isFinite(minutes)) return 'ok'
  if (minutes >= WAIT_ROSE_MINUTES) return 'rose'
  if (minutes >= WAIT_HONEY_MINUTES) return 'honey'
  return 'ok'
}

export const WAIT_PILL: Record<WaitTone, string> = {
  ok: 'bg-ink/[0.05] text-ink/75',
  honey: 'bg-honey-100 text-honey-900 ring-1 ring-inset ring-honey-300',
  rose: 'bg-rose-100 text-rose-800 ring-1 ring-inset ring-rose-300',
}

/**
 * Težina sa vage u kg. Prihvata decimalni zarez ili tačku i oznaku jedinice:
 * "0,75" → 0.75 · "750 g" → 0.75 · "1.2 kg" → 1.2. Neispravan unos → null.
 */
export function parseWeightKg(raw: string): number | null {
  let s = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!s) return null
  let factor = 1
  if (/kg$/.test(s)) {
    s = s.slice(0, -2)
  } else if (/g$/.test(s)) {
    s = s.slice(0, -1)
    factor = 0.001
  }
  s = s.replace(',', '.')
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(s)) return null
  const kg = Math.round(Number(s) * factor * 1000) / 1000
  if (!isFinite(kg) || kg <= 0 || kg > 100) return null
  return kg
}

/** Broj za polje za unos (decimalni zarez, bez nepotrebnih nula). */
export function weightInputValue(kg: number | null | undefined): string {
  if (kg === null || kg === undefined || !isFinite(kg)) return ''
  return String(Math.round(kg * 1000) / 1000).replace('.', ',')
}

// ---------- klase (pune Tailwind klase, bez dinamičkog sastavljanja) ----------

export const PULT_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cream-50'

const PULT_BUTTON_BASE =
  'inline-flex min-h-[56px] select-none items-center justify-center gap-2.5 rounded-2xl px-6 text-lg font-bold leading-tight transition active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50'

const PULT_BUTTON_VARIANTS = {
  primary: 'bg-forest-800 text-cream-50 shadow-soft hover:bg-forest-700',
  leaf: 'bg-leaf-600 text-white shadow-soft hover:bg-leaf-700',
  honey: 'bg-honey-400 text-forest-950 shadow-soft hover:bg-honey-300',
  secondary: 'bg-white text-ink ring-1 ring-inset ring-ink/15 hover:bg-cream-100',
  ghost: 'text-ink/75 hover:bg-ink/5 hover:text-ink',
  danger: 'bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50',
  dangerSolid: 'bg-rose-600 text-white shadow-soft hover:bg-rose-700',
} as const

export type PultButtonVariant = keyof typeof PULT_BUTTON_VARIANTS

/** Dugmad Pulta: najmanje 56 px visine, krupan tekst. */
export function pultButton(variant: PultButtonVariant = 'primary', extra = ''): string {
  return `${PULT_BUTTON_BASE} ${PULT_FOCUS} ${PULT_BUTTON_VARIANTS[variant]} ${extra}`.trim()
}

export const PULT_CARD = 'rounded-3xl bg-white shadow-soft ring-1 ring-ink/[0.06]'

export const PULT_INPUT =
  'block min-h-[56px] w-full rounded-2xl bg-white px-4 text-lg text-ink placeholder:text-ink/40 ring-1 ring-inset ring-ink/15 transition focus:outline-none focus:ring-2 focus:ring-leaf-500'

export const PULT_LABEL = 'mb-1.5 block text-sm font-semibold text-ink/80'

// ---------- radnje nad porudžbinom (telo POST zahteva; server proverava sve) ----------

export type PultAction =
  | { action: 'set_status'; from?: OrderStatus; to: OrderStatus; reason?: string | null }
  | { action: 'item_picked'; itemId: string; picked: boolean }
  | { action: 'item_missing'; itemId: string; missing: boolean }
  | { action: 'item_weight'; itemId: string; packedQuantity: number | null }
  | { action: 'courier'; courierName: string | null; trackingNumber: string | null }
  | { action: 'note'; internalNote: string | null }
  | { action: 'assign'; staffId: string | null }
