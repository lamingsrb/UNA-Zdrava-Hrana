// Neto količina pakovanja iz naziva („490 g", „0,75 l", „4x125 g") i cena po kilogramu ili litru.
// Upisana vrednost sa deklaracije uvek ima prednost. Čiste funkcije, bez zavisnosti.
import type { NetUnit, Unit } from './types'

export interface NetQuantity {
  amount: number
  unit: NetUnit
}

const NET_RE = /(?:(\d{1,3})\s?[x×*]\s?)?(\d{1,4}(?:[.,]\d{1,3})?)\s?(kg|gr|g|ml|dl|cl|l)(?![a-zčćšđž0-9])/i
const TO_BASE: Record<string, { factor: number; unit: NetUnit }> = {
  kg: { factor: 1000, unit: 'g' },
  g: { factor: 1, unit: 'g' },
  gr: { factor: 1, unit: 'g' },
  l: { factor: 1000, unit: 'ml' },
  dl: { factor: 100, unit: 'ml' },
  cl: { factor: 10, unit: 'ml' },
  ml: { factor: 1, unit: 'ml' },
}

export function netFromName(name: string): NetQuantity | null {
  const match = NET_RE.exec(name)
  if (!match) return null
  const scale = TO_BASE[match[3].toLowerCase()]
  const amount = Number(match[1] || 1) * Number(match[2].replace(',', '.')) * scale.factor
  if (!(amount >= 1) || amount > 50000) return null
  return { amount: Math.round(amount * 1000) / 1000, unit: scale.unit }
}

/** Cena po kilogramu ili litru za upakovanu robu; null kad se ne zna količina ili je baš 1 kg / 1 l. */
export function basePriceOf(price: number, unit: Unit, net: NetQuantity | null): { value: number; per: 'kg' | 'l' } | null {
  if (unit === 'kg' || !net || net.unit === 'kom' || net.amount === 1000 || !(price > 0)) return null
  return { value: Math.round((price / net.amount) * 1000), per: net.unit === 'g' ? 'kg' : 'l' }
}
