// Zajedničke konstante i pomoćne funkcije UNA Pulta.
// Namerno BEZ 'use client': poziva se i iz Server Components (stranice, layout) i iz klijentskih komponenti.
import type { DeliveryMethod, OrderStatus, PaymentMethod, StaffOrderListItem, StaffRole, Substitution } from '@/lib/shop/types'

export const PULT_HOME = '/pult'
export const PULT_LOGIN = '/pult/prijava'
export const PULT_ACCOUNT = '/pult/nalog'
export const PULT_COURIER = '/pult/kurir'
export const PULT_NEW_ORDER = '/pult/nova'
export const ADMIN_HOME = '/admin'

export const ORDERS_API = '/api/pult/porudzbine'
export const PRODUCTS_API = '/api/pult/artikli'
export const CUSTOMER_API = '/api/pult/kupac'
export const NEW_ORDER_API = '/api/pult/nova'
export const SHIPMENTS_API = '/api/pult/posiljke'
export const HANDOVER_API = '/api/pult/predaja'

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

/** Otpremnica ide u paket kupcu; radni list ostaje u radnji (šifre, naziv na kasi, telefon). */
export function pultSlipPath(code: number, print = false): string {
  return `/pult/porudzbina/${code}/otpremnica${print ? '?print=1' : ''}`
}

export function pultWorksheetPath(code: number, print = false): string {
  return `/pult/porudzbina/${code}/radni-list${print ? '?print=1' : ''}`
}

export function pultLabelsPath(orderIds: string[], print = false): string {
  return `/pult/kurir/adresnice?ids=${orderIds.join(',')}${print ? '&print=1' : ''}`
}

export function pultHandoverPath(id: number, print = false): string {
  return `/pult/kurir/spisak/${id}${print ? '?print=1' : ''}`
}

/** API putanja jedne porudžbine: ruta prihvata i broj porudžbine (1001) umesto UUID-a. */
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
    empty: 'Nema novih porudžbina',
    emptyHint: 'Nova porudžbina se pojavljuje ovde sama i zvoni dok je neko ne preuzme.',
  },
  {
    key: 'u_pripremi',
    label: 'U pripremi',
    query: 'u_pripremi',
    order: 'oldest',
    empty: 'Ništa se trenutno ne pakuje',
    emptyHint: 'Preuzmite porudžbinu iz kartice „Nove".',
  },
  {
    key: 'spakovana',
    label: 'Spremne',
    query: 'spakovana',
    order: 'oldest',
    empty: 'Nema spakovanih porudžbina',
    emptyHint: 'Ovde čekaju paketi za kurira i za preuzimanje u radnji.',
  },
  {
    key: 'poslata',
    label: 'Poslate',
    query: 'poslata',
    order: 'oldest',
    empty: 'Ništa nije na putu',
    emptyHint: 'Paketi predati kuriru stoje ovde dok ih kupac ne preuzme.',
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

/** Šta je kupac tražio za slučaj da nečega nema. */
export const SUBSTITUTION_WISH: Record<Substitution, string> = {
  pozovi: 'Ako nečega nema, kupac želi da ga pozovete.',
  zameni: 'Ako nečega nema, kupac želi sličan artikal.',
  izostavi: 'Ako nečega nema, kupac želi da se izostavi.',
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
  ok: 'bg-forest-900/[0.05] text-forest-900/70',
  honey: 'bg-honey-100 text-honey-900',
  rose: 'bg-rose-100 text-rose-800',
}

/**
 * Težina sa vage u kg. Prihvata zarez ili tačku i jedinicu ("0,75", "750 g", "1.2 kg"). Bez jedinice se
 * tumači prema poručenoj količini: 480 uz poručenih 0,5 kg je 480 g, a 3,05 uz 3 kg je 3,05 kg.
 */
export function parseWeightKg(raw: string, orderedKg: number): number | null {
  let s = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!s) return null
  let unit: 'kg' | 'g' | null = null
  if (/kg$/.test(s)) {
    s = s.slice(0, -2)
    unit = 'kg'
  } else if (/g$/.test(s)) {
    s = s.slice(0, -1)
    unit = 'g'
  }
  s = s.replace(',', '.')
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(s)) return null
  const value = Number(s)
  if (!(value > 0)) return null
  if (!unit) {
    const distance = (kg: number) => Math.abs(Math.log(kg / (orderedKg > 0 ? orderedKg : 1)))
    unit = distance(value / 1000) < distance(value) ? 'g' : 'kg'
  }
  const kg = Math.round((unit === 'g' ? value / 1000 : value) * 1000) / 1000
  return kg > 0 && kg <= 100 ? kg : null
}

/** Broj za polje za unos (decimalni zarez, bez nepotrebnih nula). */
export function weightInputValue(kg: number | null | undefined): string {
  if (kg === null || kg === undefined || !isFinite(kg)) return ''
  return String(Math.round(kg * 1000) / 1000).replace('.', ',')
}

// ---------- klase (pune Tailwind klase, bez dinamičkog sastavljanja) ----------

export const PULT_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'

const PULT_BUTTON_BASE =
  'inline-flex min-h-[52px] select-none items-center justify-center gap-2.5 rounded-2xl px-5 text-base font-bold leading-tight transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

const PULT_BUTTON_VARIANTS = {
  primary: 'bg-leaf-700 text-white hover:bg-leaf-800',
  honey: 'bg-honey-400 text-forest-950 hover:bg-honey-300',
  secondary: 'bg-white text-forest-900 ring-1 ring-inset ring-forest-900/15 hover:bg-forest-900/[0.03]',
  soft: 'bg-leaf-100 text-leaf-900 hover:bg-leaf-200',
  ghost: 'text-forest-900/75 hover:bg-forest-900/5 hover:text-forest-900',
  danger: 'bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50',
  dangerSolid: 'bg-rose-600 text-white hover:bg-rose-700',
} as const

export type PultButtonVariant = keyof typeof PULT_BUTTON_VARIANTS

/** Dugmad Pulta: najmanje 52 px visine, krupan tekst. */
export function pultButton(variant: PultButtonVariant = 'primary', extra = ''): string {
  return `${PULT_BUTTON_BASE} ${PULT_FOCUS} ${PULT_BUTTON_VARIANTS[variant]} ${extra}`.trim()
}

/** Kvadratno dugme samo sa ikonicom (48 px). */
export function pultIconButton(extra = ''): string {
  return `inline-flex h-12 w-12 shrink-0 select-none items-center justify-center rounded-2xl text-forest-900/75 transition hover:bg-forest-900/5 hover:text-forest-900 active:scale-95 disabled:pointer-events-none disabled:opacity-50 ${PULT_FOCUS} ${extra}`.trim()
}

export const PULT_CARD = 'rounded-[24px] bg-white ring-1 ring-forest-900/[0.07]'

export const PULT_INPUT =
  'block min-h-[52px] w-full rounded-2xl bg-white px-4 text-base font-semibold text-forest-900 placeholder:font-medium placeholder:text-forest-900/40 ring-1 ring-inset ring-forest-900/15 transition focus:outline-none focus:ring-2 focus:ring-leaf-600'

export const PULT_LABEL = 'mb-1.5 block text-sm font-semibold text-forest-900/75'
