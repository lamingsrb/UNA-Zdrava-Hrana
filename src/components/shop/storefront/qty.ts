// Pravila količine u izlogu (kartica, stranica artikla, korpa) — ista kao serverska ponuda korpe:
// kom = cele jedinice od max(1, ceil(minQty)); kg = umnožak 0,01 kg od minQty do maxPerOrder.
// Bez 'use client' — čiste funkcije, bezbedne i za server i za klijent.
import type { Unit } from '@/lib/shop/types'

export interface QtyProduct {
  unit: Unit
  qtyStep: number
  minQty: number
  maxPerOrder: number
}

export interface QtyRules {
  unit: Unit
  step: number
  min: number
  max: number
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function qtyRules(product: QtyProduct): QtyRules {
  if (product.unit === 'kom') {
    const step = Math.max(1, Math.round(product.qtyStep || 1))
    const min = Math.max(1, Math.ceil((product.minQty || 1) - 1e-9))
    const max = Math.max(min, Math.floor((product.maxPerOrder || min) + 1e-9))
    return { unit: 'kom', step, min, max }
  }
  const step = Math.max(0.01, round2(product.qtyStep || 0.1))
  // minimum se zaokružuje naviše, a maksimum naniže na 10 g — nikad ispod/iznad serverskog pravila
  const min = Math.max(0.01, Math.ceil((product.minQty || step) * 100 - 1e-9) / 100)
  const max = Math.max(min, Math.floor((product.maxPerOrder || min) * 100 + 1e-9) / 100)
  return { unit: 'kg', step, min, max }
}

/** Zaokruži na dozvoljenu preciznost i ograniči na [min, max]. */
export function clampQty(value: number, rules: QtyRules): number {
  if (!isFinite(value)) return rules.min
  let next = rules.unit === 'kom' ? Math.round(value) : round2(value)
  if (next < rules.min) next = rules.min
  if (next > rules.max) next = rules.max
  return next
}

export function stepUp(value: number, rules: QtyRules): number {
  if (value < rules.min - 1e-9) return rules.min
  return clampQty(value + rules.step, rules)
}

/** Korak naniže; ispod minimuma vraća 0 (kartica i korpa to tumače kao uklanjanje). */
export function stepDown(value: number, rules: QtyRules): number {
  const next = rules.unit === 'kom' ? Math.round(value - rules.step) : round2(value - rules.step)
  if (next < rules.min - 1e-9) return 0
  return clampQty(next, rules)
}

export function isAtMin(value: number, rules: QtyRules): boolean {
  return value <= rules.min + 1e-9
}

export function isAtMax(value: number, rules: QtyRules): boolean {
  return value >= rules.max - 1e-9
}

/**
 * Tumači unos kupca: "3", "0,3", "0.3 kg", "300 g", "1,5kg".
 * Kod artikala na meru broj bez jedinice od 50 naviše znači grame ("300" = 300 g).
 */
export function parseQtyInput(raw: string, rules: QtyRules): number | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!text) return null
  const match = /^(\d+(?:[.,]\d+)?)(kg|g|gr|kom)?$/.exec(text)
  if (!match) return null
  const num = Number(match[1].replace(',', '.'))
  if (!isFinite(num) || num <= 0) return null
  if (rules.unit === 'kom') return clampQty(num, rules)
  const suffix = match[2] || ''
  const kg = suffix === 'g' || suffix === 'gr' || (!suffix && num >= 50) ? num / 1000 : num
  return clampQty(kg, rules)
}
