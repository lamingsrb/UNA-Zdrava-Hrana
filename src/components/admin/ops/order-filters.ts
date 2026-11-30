// Filteri liste porudžbina u Kontrolnoj tabli. Bez 'use client': čita ih i serverska stranica (searchParams).
// URL stranice: ?status=<status>|aktivne|sve, ?q=, ?nacin=kurir|preuzimanje, ?od=GGGG-MM-DD, ?do=GGGG-MM-DD
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'
import { isOrderStatus } from './labels'

export type OrderStatusFilter = OrderStatus | 'aktivne' | 'sve'

export interface OrderFilters {
  status: OrderStatusFilter
  q: string
  method: DeliveryMethod | null
  /** GGGG-MM-DD, uključivo */
  from: string | null
  /** GGGG-MM-DD, uključivo (ceo dan) */
  to: string | null
}

export const DEFAULT_ORDER_FILTERS: OrderFilters = { status: 'aktivne', q: '', method: null, from: null, to: null }

export const ORDERS_PAGE_PATH = '/admin/porudzbine'

type SearchParamsInput = Record<string, string | string[] | undefined> | URLSearchParams

function firstParam(input: SearchParamsInput, key: string): string | null {
  if (typeof URLSearchParams !== 'undefined' && input instanceof URLSearchParams) return input.get(key)
  const record = input as Record<string, string | string[] | undefined>
  const value = record[key]
  if (Array.isArray(value)) return value.length ? value[0] : null
  return typeof value === 'string' ? value : null
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Ispravan kalendarski datum u obliku GGGG-MM-DD ili null. */
export function validDateParam(value: string | null | undefined): string | null {
  if (!value) return null
  const match = DATE_RE.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return null
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null
  return match[0]
}

export function isOrderStatusFilter(value: string | null | undefined): value is OrderStatusFilter {
  return value === 'aktivne' || value === 'sve' || isOrderStatus(value)
}

export function parseOrderFilters(input: SearchParamsInput): OrderFilters {
  const statusRaw = firstParam(input, 'status')
  const methodRaw = firstParam(input, 'nacin')
  let from = validDateParam(firstParam(input, 'od'))
  let to = validDateParam(firstParam(input, 'do'))
  if (from && to && from > to) {
    const swap = from
    from = to
    to = swap
  }
  return {
    status: isOrderStatusFilter(statusRaw) ? statusRaw : 'aktivne',
    q: (firstParam(input, 'q') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    method: methodRaw === 'kurir' || methodRaw === 'preuzimanje' ? methodRaw : null,
    from,
    to,
  }
}

export function hasExtraFilters(filters: OrderFilters): boolean {
  return Boolean(filters.q || filters.method || filters.from || filters.to)
}

/** Query string stranice (bez podrazumevanih vrednosti), npr. "?status=nova&nacin=kurir". */
export function orderFiltersSearch(filters: OrderFilters): string {
  const params: string[] = []
  if (filters.status !== 'aktivne') params.push(`status=${encodeURIComponent(filters.status)}`)
  if (filters.q) params.push(`q=${encodeURIComponent(filters.q)}`)
  if (filters.method) params.push(`nacin=${filters.method}`)
  if (filters.from) params.push(`od=${filters.from}`)
  if (filters.to) params.push(`do=${filters.to}`)
  return params.length ? `?${params.join('&')}` : ''
}

/** Razlika Europe/Belgrade − UTC u minutima u datom trenutku (60 zimi, 120 leti). */
function belgradeOffsetMinutes(utcMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Belgrade',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const value: Record<string, number> = {}
  for (let i = 0; i < parts.length; i++) value[parts[i].type] = Number(parts[i].value)
  const asUtc = Date.UTC(value.year, value.month - 1, value.day, value.hour, value.minute, value.second)
  return Math.round((asUtc - utcMs) / 60000)
}

/**
 * Početak dana GGGG-MM-DD po beogradskom vremenu kao ISO (ne po zoni uređaja ni servera);
 * plusDays=1 daje početak sledećeg dana. Ponoć nije u satu promene letnjeg vremena (02–03 h).
 */
function localDayStartIso(date: string, plusDays: number): string | null {
  const match = DATE_RE.exec(date)
  if (!match) return null
  const guess = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plusDays, 0, 0, 0, 0)
  if (isNaN(guess)) return null
  return new Date(guess - belgradeOffsetMinutes(guess) * 60000).toISOString()
}

/** Parametri za GET /api/pult/porudzbine (najnovije prve). API "to" je isključiv → šalje se početak sledećeg dana. */
export function orderApiParams(
  filters: OrderFilters,
  offset: number,
  limit: number,
): Record<string, string | number | null> {
  return {
    status: filters.status,
    q: filters.q || null,
    method: filters.method,
    from: filters.from ? localDayStartIso(filters.from, 0) : null,
    to: filters.to ? localDayStartIso(filters.to, 1) : null,
    order: 'newest',
    limit,
    offset,
  }
}
