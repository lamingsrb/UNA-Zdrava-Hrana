// Formatiranje za prikaz (sr-Latn-RS). Bezbedno i za server i za klijent.
import type { DeliveryMethod, Unit } from './types'

const rsdWhole = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 })
const rsdCents = new Intl.NumberFormat('sr-Latn-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const decimal3 = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 3 })
const integer = new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 0 })

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Ceo dinar: kurir ne može da naplati pare, pa se tako zaokružuje svaki red i ukupan iznos. */
export function roundRsd(value: number): number {
  return Math.round(value + 1e-7)
}

export function roundQty(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000
}

/** "1.234 RSD" (decimale samo kad postoje: "12,50 RSD"). */
export function formatRsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  const rounded = roundMoney(value)
  const body = Math.abs(rounded % 1) > 0.001 ? rsdCents.format(rounded) : rsdWhole.format(rounded)
  return `${body} RSD`
}

/** Samo broj bez valute ("1.234"). */
export function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  return rsdWhole.format(roundMoney(value))
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !isFinite(value)) return '—'
  return integer.format(value)
}

/** "2 kom" / "0,5 kg" / "250 g" (grami ispod 1 kg kada je okrugao broj grama). */
export function formatQty(quantity: number, unit: Unit, opts: { grams?: boolean } = {}): string {
  if (unit === 'kg') {
    if (opts.grams !== false && quantity < 1) {
      const grams = Math.round(quantity * 1000)
      return `${integer.format(grams)} g`
    }
    return `${decimal3.format(roundQty(quantity))} kg`
  }
  return `${integer.format(Math.round(quantity))} kom`
}

/** Količina po kasi, za osoblje. Minus znači da se roba vodi pod drugom šifrom, pa broj ništa ne govori. */
export function formatTillStock(quantity: number | null, unit: Unit): string | null {
  if (quantity === null || quantity < 0) return null
  return quantity === 0 ? 'u kasi nema' : `u kasi ${formatQty(quantity, unit, { grams: false })}`
}

/** Naziv artikla za prikaz: „450 g" se ne lomi na kraju reda. Podaci ostaju kakvi jesu. */
export function keepUnits(name: string): string {
  return name.replace(/(\d) +(kg|gr|g|mg|ml|dl|cl|l|kom|cm|mm)(?=$|[^a-zčćžšđ])/gi, '$1\u00A0$2')
}

/** Jedinica uz cenu: "/ kom" ili "/ kg". */
export function unitSuffix(unit: Unit): string {
  return unit === 'kg' ? '/ kg' : '/ kom'
}

export function orderCodeLabel(code: number): string {
  return `UNA-${code}`
}

/** Prihvata "UNA-1001", "una1001" ili "1001". */
export function parseOrderCode(input: string): number | null {
  const match = /^\s*(?:una[-\s]?)?(\d{4,9})\s*$/i.exec(input)
  if (!match) return null
  const n = Number(match[1])
  return Number.isSafeInteger(n) ? n : null
}

const dateTimeFmt = new Intl.DateTimeFormat('sr-Latn-RS', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Belgrade',
})
const dateFmt = new Intl.DateTimeFormat('sr-Latn-RS', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Belgrade',
})
const timeFmt = new Intl.DateTimeFormat('sr-Latn-RS', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Belgrade',
})

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  return dateTimeFmt.format(toDate(value))
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—'
  return dateFmt.format(toDate(value))
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  return timeFmt.format(toDate(value))
}

const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Redni broj dana u Beogradu, da se „juče" računa po kalendaru, a ne po satima. */
function dayNumber(time: number): number {
  return Math.round(Date.parse(`${dayKeyFmt.format(new Date(time))}T00:00:00Z`) / 86400000)
}

/** Današnji datum u Beogradu, "2026-12-27". */
export function belgradeDay(value: string | Date | number = Date.now()): string {
  return dayKeyFmt.format(typeof value === 'number' ? new Date(value) : toDate(value))
}

/** "pre 3 min", "pre 2 h", "juče", "pre 4 dana". */
export function timeAgo(value: string | Date | null | undefined, now: number = Date.now()): string {
  if (!value) return '—'
  const diff = Math.max(0, now - toDate(value).getTime())
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'upravo'
  if (minutes < 60) return `pre ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `pre ${hours} h`
  const days = Math.max(1, dayNumber(now) - dayNumber(toDate(value).getTime()))
  if (days === 1) return 'juče'
  if (days < 30) return `pre ${days} ${plural(days, 'dan', 'dana', 'dana')}`
  return formatDate(value)
}

export function formatPhoneDisplay(e164: string | null | undefined): string {
  if (!e164) return '—'
  if (e164.indexOf('+381') !== 0) return e164
  const national = e164.slice(4)
  if (national.length < 6) return e164
  return `0${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5)}`
}

export function deliveryMethodLabel(method: DeliveryMethod): string {
  return method === 'kurir' ? 'Dostava kurirom' : 'Lično preuzimanje'
}

const GENERIC_COURIER = 'kurirska služba'

/** Naziv kurirske službe kada ga je vlasnik upisao; null za podrazumevani opšti naziv ili prazno. */
export function courierDisplayName(name: string | null | undefined): string | null {
  const clean = (name || '').trim()
  return clean && clean.toLowerCase() !== GENERIC_COURIER ? clean : null
}

/** "1,2 kg" ili "850 g" za masu paketa. */
export function formatWeight(grams: number | null | undefined): string {
  if (grams === null || grams === undefined || !(grams > 0)) return '—'
  return grams < 1000 ? `${integer.format(grams)} g` : `${new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: 2 }).format(grams / 1000)} kg`
}

/** Adresa u jednom redu iz odvojenih polja. */
export function composeAddress(street: string | null, houseNumber: string | null, extra: string | null): string | null {
  const first = [street, houseNumber].filter(Boolean).join(' ')
  return [first, extra].filter(Boolean).join(', ') || null
}

/** Rečenica o ceni dostave za prikaz kupcu. */
export function deliveryFeeSentence(opts: {
  deliveryFee: number | null
  freeDeliveryOver: number | null
  courierName: string
}): string {
  if (opts.deliveryFee === null) {
    const named = courierDisplayName(opts.courierName)
    return `Troškove dostave plaćate kuriru prilikom preuzimanja, po cenovniku kurirske službe${named ? ` (${named})` : ''}.`
  }
  if (opts.deliveryFee === 0) return 'Dostava je besplatna.'
  const free =
    opts.freeDeliveryOver !== null && opts.freeDeliveryOver > 0
      ? ` Za porudžbine od ${formatRsd(opts.freeDeliveryOver)} dostava je besplatna.`
      : ''
  return `Dostava kurirom košta ${formatRsd(opts.deliveryFee)}.${free}`
}

/** Množina za srpski: 1 artikal, 2 artikla, 5 artikala. */
export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function itemsLabel(n: number): string {
  return `${formatNumber(n)} ${plural(n, 'artikal', 'artikla', 'artikala')}`
}
