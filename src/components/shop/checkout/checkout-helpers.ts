// Čisti pomoćnici kase i praćenja porudžbine (bez 'use client' — koriste ih i serverske stranice).
import type { CartQuote } from '@/lib/shop/cart-quote'
import type { DeliveryMethod, OrderStatus, PaymentMethod, PublicSettings } from '@/lib/shop/types'

type MethodSwitches = Pick<PublicSettings, 'courierEnabled' | 'pickupEnabled'>

export function parseDeliveryMethod(value: string | string[] | null | undefined): DeliveryMethod | null {
  const raw = Array.isArray(value) ? value[0] : value
  return raw === 'kurir' || raw === 'preuzimanje' ? raw : null
}

export function methodEnabled(method: DeliveryMethod, settings: MethodSwitches): boolean {
  return method === 'kurir' ? settings.courierEnabled : settings.pickupEnabled
}

/** ?nacin= ako je taj način uključen, inače kurir, pa preuzimanje. */
export function pickInitialMethod(requested: DeliveryMethod | null, settings: MethodSwitches): DeliveryMethod {
  if (requested && methodEnabled(requested, settings)) return requested
  if (settings.courierEnabled) return 'kurir'
  if (settings.pickupEnabled) return 'preuzimanje'
  return requested || 'kurir'
}

export function paymentLabel(method: PaymentMethod): string {
  return method === 'pouzece' ? 'Plaćanje pouzećem, kuriru pri preuzimanju paketa' : 'Plaćanje u radnji, pri preuzimanju'
}

// ---------- problemi u korpi (iz serverskog obračuna) ----------

export interface QuoteIssues {
  /** nedostupni i rasprodati artikli — mogu samo da se uklone */
  removeIds: number[]
  /** artikli samo za lično preuzimanje, a izabran je kurir */
  pickupOnlyIds: number[]
  /** količine van dozvoljenog opsega, sa predlogom ispravke */
  quantityFixes: Array<{ productId: number; quantity: number }>
  /** koliko još nedostaje do minimalnog iznosa (null = minimum je dostignut) */
  belowMinimum: number | null
}

export function quoteIssues(quote: CartQuote | null): QuoteIssues {
  const issues: QuoteIssues = { removeIds: [], pickupOnlyIds: [], quantityFixes: [], belowMinimum: null }
  if (!quote) return issues
  quote.lines.forEach((line) => {
    if (line.problem === 'unavailable' || line.problem === 'out_of_stock') {
      issues.removeIds.push(line.productId)
    } else if (line.problem === 'pickup_only') {
      issues.pickupOnlyIds.push(line.productId)
    } else if (line.problem === 'quantity') {
      if (line.suggestedQuantity !== null && line.suggestedQuantity > 0) {
        issues.quantityFixes.push({ productId: line.productId, quantity: line.suggestedQuantity })
      } else {
        issues.removeIds.push(line.productId)
      }
    }
  })
  issues.belowMinimum = quote.minOrderRemaining
  return issues
}

export function hasLineIssues(issues: QuoteIssues): boolean {
  return issues.removeIds.length > 0 || issues.pickupOnlyIds.length > 0 || issues.quantityFixes.length > 0
}

// ---------- tekstovi za praćenje porudžbine ----------

/** Jedna rečenica o trenutnom stanju porudžbine, za kupca. */
export function customerStatusText(status: OrderStatus, method: DeliveryMethod): string {
  const kurir = method === 'kurir'
  switch (status) {
    case 'nova':
      return 'Primili smo porudžbinu. Čim počnemo da je pakujemo, ovde se vidi.'
    case 'u_pripremi':
      return 'Pripremamo i pakujemo vašu porudžbinu.'
    case 'spakovana':
      return kurir
        ? 'Porudžbina je spakovana i čeka predaju kurirskoj službi.'
        : 'Porudžbina je spremna, možete je preuzeti u radnji.'
    case 'poslata':
      return 'Porudžbina je predata kurirskoj službi i na putu je do vaše adrese.'
    case 'isporucena':
      return kurir ? 'Porudžbina je isporučena. Hvala vam na kupovini!' : 'Porudžbina je preuzeta. Hvala vam na kupovini!'
    case 'otkazana':
      return 'Porudžbina je otkazana.'
    case 'vracena':
      return 'Pošiljka je vraćena prodavnici.'
    default:
      return ''
  }
}

/** Da li stranica praćenja treba sama da se osvežava (porudžbina još nije završena). */
export function isOrderOpen(status: OrderStatus): boolean {
  return status === 'nova' || status === 'u_pripremi' || status === 'spakovana' || status === 'poslata'
}
