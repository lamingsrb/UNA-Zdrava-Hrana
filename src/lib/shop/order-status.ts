// Statusi porudžbine: nazivi, boje i dozvoljeni prelazi (deli se između servera, Pulta i Kontrolne table).
import type { DeliveryMethod, OrderStatus } from './types'

export type StatusTone = 'honey' | 'sky' | 'violet' | 'leaf' | 'forest' | 'rose' | 'gray'

export interface StatusMeta {
  label: string
  /** kratak opis za radnice */
  hint: string
  tone: StatusTone
}

export const ORDER_STATUSES: OrderStatus[] = [
  'nova',
  'u_pripremi',
  'spakovana',
  'poslata',
  'isporucena',
  'vracena',
  'otkazana',
]

/** Aktivne = još traže rad u radnji. */
export const ACTIVE_STATUSES: OrderStatus[] = ['nova', 'u_pripremi', 'spakovana']

export const STATUS_META: Record<OrderStatus, StatusMeta> = {
  nova: { label: 'Nova', hint: 'Stigla je — treba je preuzeti u rad', tone: 'honey' },
  u_pripremi: { label: 'U pripremi', hint: 'Artikli se kucaju i pakuju', tone: 'sky' },
  spakovana: { label: 'Spakovana', hint: 'Čeka kurira', tone: 'violet' },
  poslata: { label: 'Poslata', hint: 'Predata kuriru', tone: 'leaf' },
  isporucena: { label: 'Isporučena', hint: 'Kupac je preuzeo pošiljku', tone: 'forest' },
  vracena: { label: 'Vraćena', hint: 'Pošiljka je vraćena', tone: 'rose' },
  otkazana: { label: 'Otkazana', hint: 'Porudžbina je otkazana', tone: 'gray' },
}

/** Naziv statusa zavisi od načina isporuke (lično preuzimanje nema kurira). */
export function statusLabel(status: OrderStatus, method: DeliveryMethod): string {
  if (method === 'preuzimanje') {
    if (status === 'spakovana') return 'Spremna za preuzimanje'
    if (status === 'isporucena') return 'Preuzeta'
  }
  return STATUS_META[status].label
}

export function statusHint(status: OrderStatus, method: DeliveryMethod): string {
  if (method === 'preuzimanje') {
    if (status === 'spakovana') return 'Čeka kupca u radnji'
    if (status === 'isporucena') return 'Kupac je preuzeo porudžbinu'
  }
  return STATUS_META[status].hint
}

const FORWARD_KURIR: OrderStatus[] = ['nova', 'u_pripremi', 'spakovana', 'poslata', 'isporucena']
const FORWARD_PICKUP: OrderStatus[] = ['nova', 'u_pripremi', 'spakovana', 'isporucena']

export function forwardFlow(method: DeliveryMethod): OrderStatus[] {
  return method === 'kurir' ? FORWARD_KURIR : FORWARD_PICKUP
}

/** Sledeći korak u redovnom toku (null ako ga nema). */
export function nextStatus(status: OrderStatus, method: DeliveryMethod): OrderStatus | null {
  const flow = forwardFlow(method)
  const i = flow.indexOf(status)
  if (i < 0 || i >= flow.length - 1) return null
  return flow[i + 1]
}

/** Prethodni korak (za "Vrati korak"). */
export function previousStatus(status: OrderStatus, method: DeliveryMethod): OrderStatus | null {
  const flow = forwardFlow(method)
  const i = flow.indexOf(status)
  if (i <= 0) return null
  return flow[i - 1]
}

/** Svi statusi u koje se sme preći iz trenutnog (uključujući jedan korak unazad). */
export function allowedTransitions(status: OrderStatus, method: DeliveryMethod): OrderStatus[] {
  const result: OrderStatus[] = []
  const next = nextStatus(status, method)
  if (next) result.push(next)
  const prev = previousStatus(status, method)
  if (prev) result.push(prev)
  if (status === 'nova' || status === 'u_pripremi' || status === 'spakovana') result.push('otkazana')
  if (method === 'kurir' && (status === 'poslata' || status === 'isporucena')) result.push('vracena')
  return result
}

export function canTransition(from: OrderStatus, to: OrderStatus, method: DeliveryMethod): boolean {
  return allowedTransitions(from, method).indexOf(to) >= 0
}

export function isBackward(from: OrderStatus, to: OrderStatus, method: DeliveryMethod): boolean {
  return previousStatus(from, method) === to
}

/** Tekst dugmeta za sledeći korak (Pult). */
export function nextActionLabel(status: OrderStatus, method: DeliveryMethod): string | null {
  const next = nextStatus(status, method)
  if (!next) return null
  if (next === 'u_pripremi') return 'Preuzmi u rad'
  if (next === 'spakovana') return method === 'kurir' ? 'Spakovano — čeka kurira' : 'Spakovano — spremno za preuzimanje'
  if (next === 'poslata') return 'Predato kuriru'
  if (next === 'isporucena') return method === 'kurir' ? 'Isporučeno' : 'Kupac preuzeo'
  return statusLabel(next, method)
}

export function isTerminal(status: OrderStatus): boolean {
  return status === 'otkazana' || status === 'vracena'
}

// ---------- vremenska linija za kupca ----------

export interface TimelineStep {
  key: OrderStatus
  label: string
  at: string | null
  state: 'done' | 'current' | 'upcoming'
}

export function customerTimeline(order: {
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  createdAt: string
  confirmedAt: string | null
  packedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
}): TimelineStep[] {
  const kurir = order.deliveryMethod === 'kurir'
  const steps: Array<{ key: OrderStatus; label: string; at: string | null }> = [
    { key: 'nova', label: 'Primljena', at: order.createdAt },
    { key: 'u_pripremi', label: 'U pripremi', at: order.confirmedAt },
    { key: 'spakovana', label: kurir ? 'Spakovana' : 'Spremna za preuzimanje', at: order.packedAt },
  ]
  if (kurir) steps.push({ key: 'poslata', label: 'Poslata kurirom', at: order.shippedAt })
  steps.push({ key: 'isporucena', label: kurir ? 'Isporučena' : 'Preuzeta', at: order.deliveredAt })

  const flow = forwardFlow(order.deliveryMethod)
  const currentIndex = flow.indexOf(order.status)
  return steps.map((step, i) => ({
    key: step.key,
    label: step.label,
    at: step.at,
    state: currentIndex < 0 ? (step.at ? 'done' : 'upcoming') : i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'upcoming',
  }))
}

// ---------- boje (Tailwind klase; lib/** je u tailwind content listi) ----------

/** Svetla tema (prodavnica, Pult). */
export const TONE_LIGHT: Record<StatusTone, { badge: string; dot: string; ring: string; soft: string }> = {
  honey: { badge: 'bg-honey-100 text-honey-800 ring-honey-300', dot: 'bg-honey-500', ring: 'ring-honey-400', soft: 'bg-honey-50' },
  sky: { badge: 'bg-sky-100 text-sky-800 ring-sky-300', dot: 'bg-sky-500', ring: 'ring-sky-400', soft: 'bg-sky-50' },
  violet: { badge: 'bg-violet-100 text-violet-800 ring-violet-300', dot: 'bg-violet-500', ring: 'ring-violet-400', soft: 'bg-violet-50' },
  leaf: { badge: 'bg-leaf-100 text-leaf-800 ring-leaf-300', dot: 'bg-leaf-500', ring: 'ring-leaf-400', soft: 'bg-leaf-50' },
  forest: { badge: 'bg-forest-800 text-cream-50 ring-forest-700', dot: 'bg-forest-700', ring: 'ring-forest-600', soft: 'bg-leaf-50' },
  rose: { badge: 'bg-rose-100 text-rose-800 ring-rose-300', dot: 'bg-rose-500', ring: 'ring-rose-400', soft: 'bg-rose-50' },
  gray: { badge: 'bg-stone-200 text-stone-700 ring-stone-300', dot: 'bg-stone-400', ring: 'ring-stone-300', soft: 'bg-stone-50' },
}

/** Tamna tema (Kontrolna tabla). */
export const TONE_DARK: Record<StatusTone, { badge: string; dot: string; text: string; bar: string }> = {
  honey: { badge: 'bg-honey-400/15 text-honey-200 ring-honey-400/30', dot: 'bg-honey-400', text: 'text-honey-300', bar: 'bg-honey-400' },
  sky: { badge: 'bg-sky-400/15 text-sky-200 ring-sky-400/30', dot: 'bg-sky-400', text: 'text-sky-300', bar: 'bg-sky-400' },
  violet: { badge: 'bg-violet-400/15 text-violet-200 ring-violet-400/30', dot: 'bg-violet-400', text: 'text-violet-300', bar: 'bg-violet-400' },
  leaf: { badge: 'bg-leaf-400/15 text-leaf-200 ring-leaf-400/30', dot: 'bg-leaf-400', text: 'text-leaf-300', bar: 'bg-leaf-400' },
  forest: { badge: 'bg-leaf-300/10 text-cream-100 ring-cream-100/20', dot: 'bg-leaf-200', text: 'text-leaf-200', bar: 'bg-leaf-200' },
  rose: { badge: 'bg-rose-400/15 text-rose-200 ring-rose-400/30', dot: 'bg-rose-400', text: 'text-rose-300', bar: 'bg-rose-400' },
  gray: { badge: 'bg-cream-100/10 text-cream-200/80 ring-cream-100/15', dot: 'bg-cream-200/60', text: 'text-cream-200/70', bar: 'bg-cream-200/50' },
}

export function statusTone(status: OrderStatus): StatusTone {
  return STATUS_META[status].tone
}
