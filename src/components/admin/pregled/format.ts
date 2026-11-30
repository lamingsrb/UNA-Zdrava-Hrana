// Konstante i formatiranje za Pregled Kontrolne table. Čist modul (bez baze i bez 'use client'),
// pa ga koriste i serverska stranica i klijentske komponente. Ključevi dana su 'YYYY-MM-DD' koje
// server već računa po beogradskom vremenu — ovde se samo prikazuju, bez preračunavanja zona.
import type { StatsBucket, StatsPeriod, StatsRange } from '@/lib/shop/admin/stats'
import { formatNumber, plural } from '@/lib/shop/format'

// ---------------------------------------------------------------- periodi

export interface PeriodOption {
  value: StatsPeriod
  /** natpis na prekidaču */
  label: string
  /** kraći natpis za uske ekrane */
  shortLabel: string
  /** u rečenici: "u poslednjih 30 dana" */
  long: string
  /** prethodni period iste dužine */
  previous: string
  /** broj dana (0 za 12 meseci) */
  days: number
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  { value: '7d', label: '7 dana', shortLabel: '7 dana', long: 'poslednjih 7 dana', previous: 'prethodnih 7 dana', days: 7 },
  { value: '30d', label: '30 dana', shortLabel: '30 dana', long: 'poslednjih 30 dana', previous: 'prethodnih 30 dana', days: 30 },
  { value: '90d', label: '90 dana', shortLabel: '90 dana', long: 'poslednjih 90 dana', previous: 'prethodnih 90 dana', days: 90 },
  { value: '12m', label: '12 meseci', shortLabel: '12 mes.', long: 'poslednjih 12 meseci', previous: 'prethodnih 12 meseci', days: 0 },
]

export const DEFAULT_PERIOD: StatsPeriod = '30d'

export function isPeriod(value: unknown): value is StatsPeriod {
  if (typeof value !== 'string') return false
  for (const option of PERIOD_OPTIONS) if (option.value === value) return true
  return false
}

export function periodOption(period: StatsPeriod): PeriodOption {
  for (const option of PERIOD_OPTIONS) if (option.value === period) return option
  return PERIOD_OPTIONS[1]
}

// ---------------------------------------------------------------- nazivi (ručno, da server i
// pregledač uvek ispišu isto — bez razlika između Intl podataka)

export const MONTHS_LONG = [
  'januar',
  'februar',
  'mart',
  'april',
  'maj',
  'jun',
  'jul',
  'avgust',
  'septembar',
  'oktobar',
  'novembar',
  'decembar',
]
export const MONTHS_SHORT = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']

/** ponedeljak = 0 … nedelja = 6 (isti redosled kao toplotna mapa sa servera) */
export const WEEKDAYS_LONG = ['ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota', 'nedelja']
export const WEEKDAYS_SHORT = ['pon', 'uto', 'sre', 'čet', 'pet', 'sub', 'ned']
const WEEKDAYS_INSTRUMENTAL = ['ponedeljkom', 'utorkom', 'sredom', 'četvrtkom', 'petkom', 'subotom', 'nedeljom']

export function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

export function weekdayInstrumental(index: number): string {
  return WEEKDAYS_INSTRUMENTAL[index] || ''
}

// ---------------------------------------------------------------- datumi iz ključeva

interface KeyParts {
  y: number
  m: number
  d: number
}

function parseKey(key: string): KeyParts {
  return { y: Number(key.slice(0, 4)), m: Number(key.slice(5, 7)), d: Number(key.slice(8, 10)) || 1 }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

function keyFromUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function weekdayOf(parts: KeyParts): number {
  return (new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay() + 6) % 7
}

/** "30. nov" */
export function dayLabelShort(key: string): string {
  const p = parseKey(key)
  return `${p.d}. ${MONTHS_SHORT[p.m - 1] || ''}`
}

/** "Ponedeljak, 30. novembar 2026." */
export function dayLabelLong(key: string): string {
  const p = parseKey(key)
  return `${capitalize(WEEKDAYS_LONG[weekdayOf(p)])}, ${p.d}. ${MONTHS_LONG[p.m - 1] || ''} ${p.y}.`
}

/** "nov" */
export function monthLabelShort(key: string): string {
  return MONTHS_SHORT[parseKey(key).m - 1] || ''
}

/** "Novembar 2026." */
export function monthLabelLong(key: string): string {
  const p = parseKey(key)
  return `${capitalize(MONTHS_LONG[p.m - 1] || '')} ${p.y}.`
}

export function bucketLabelShort(key: string, bucket: StatsBucket): string {
  return bucket === 'month' ? monthLabelShort(key) : dayLabelShort(key)
}

export function bucketLabelLong(key: string, bucket: StatsBucket): string {
  return bucket === 'month' ? monthLabelLong(key) : dayLabelLong(key)
}

/** Isti deo prethodnog perioda (server pomera za N dana, odnosno 12 meseci). */
export function previousKey(key: string, bucket: StatsBucket, period: StatsPeriod): string {
  const p = parseKey(key)
  if (bucket === 'month') return keyFromUtc(new Date(Date.UTC(p.y, p.m - 1 - 12, 1)))
  const days = periodOption(period).days || 30
  return keyFromUtc(new Date(Date.UTC(p.y, p.m - 1, p.d - days)))
}

/** "1. nov – 30. nov 2026." (godina kod oba datuma kada se razlikuje) */
export function rangeLabel(range: Pick<StatsRange, 'from' | 'to'>): string {
  const a = parseKey(range.from)
  const b = parseKey(range.to)
  const left = `${a.d}. ${MONTHS_SHORT[a.m - 1] || ''}`
  const right = `${b.d}. ${MONTHS_SHORT[b.m - 1] || ''} ${b.y}.`
  return a.y === b.y ? `${left} – ${right}` : `${left} ${a.y}. – ${right}`
}

/** "14–15 h" */
export function hourRange(hour: number): string {
  return `${hour}–${hour + 1} h`
}

// ---------------------------------------------------------------- brojevi

const oneDecimal = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 1 })
const noDecimals = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 })

/** Za ose grafikona: 950 → "950", 12.300 → "12,3 hilj.", 1.250.000 → "1,3 mil." */
export function compactNumber(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1000000) return `${oneDecimal.format(value / 1000000)} mil.`
  if (abs >= 1000) return `${oneDecimal.format(value / 1000)} hilj.`
  return formatNumber(value)
}

/** Relativna promena: 0.124 → "+12%", -0.034 → "−3,4%" (jedna decimala ispod 10 %). */
export function formatDeltaPercent(delta: number): string {
  const pct = Math.abs(delta * 100)
  const body = pct < 10 ? oneDecimal.format(pct) : noDecimals.format(pct)
  if (body === '0') return '0%'
  return `${delta > 0 ? '+' : '−'}${body}%`
}

/** Udeo: 0.256 → "26%" */
export function formatShare(part: number, total: number): string {
  if (total <= 0) return '—'
  return `${noDecimals.format((part / total) * 100)}%`
}

export function ordersLabel(n: number): string {
  return `${formatNumber(n)} ${plural(n, 'porudžbina', 'porudžbine', 'porudžbina')}`
}

export function customersLabel(n: number): string {
  return `${formatNumber(n)} ${plural(n, 'kupac', 'kupca', 'kupaca')}`
}

export function productsLabel(n: number): string {
  return `${formatNumber(n)} ${plural(n, 'proizvod', 'proizvoda', 'proizvoda')}`
}

// ---------------------------------------------------------------- boje oznaka na grafikonima
// Provereno alatom za palete (tamna površina #081F14): svetlina, zasićenost, razlikovanje kod
// daltonizma i kontrast. Tekst nikad ne nosi ove boje — samo oznake (linija, luk, traka, tačka).

export type PipelineStatus = 'nova' | 'u_pripremi' | 'spakovana' | 'poslata'

export const PIPELINE_ORDER: PipelineStatus[] = ['nova', 'u_pripremi', 'spakovana', 'poslata']

export const PIPELINE_COLORS: Record<PipelineStatus, string> = {
  nova: '#C98F22',
  u_pripremi: '#0EA5E9',
  spakovana: '#8B5CF6',
  poslata: '#3F9A62',
}

export const DELIVERY_COLORS = { kurir: '#3B82F6', preuzimanje: '#D97706' } as const

/** jedna serija (promet, mini-grafikoni, trake): leaf-400 */
export const SERIES_COLOR = '#5BB37A'

/** boja površine kartice — za prsten oko tačaka koje leže preko linije */
export const SURFACE_COLOR = '#0A2316'
