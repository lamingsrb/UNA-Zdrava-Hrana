// Parametri liste artikala u adresi (?q=, ?sort=, ?strana=) i linkovi koji čuvaju ostale parametre.
// Bez 'use client' — koriste ih i serverske stranice i klijentske komponente.
import { isProductTag } from '@/lib/shop/tags'

export type SearchParamsInput = Record<string, string | string[] | undefined>

export const PAGE_SIZE = 24
export const SEARCH_MAX_LENGTH = 100

export function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value.length ? String(value[0]) : ''
  return typeof value === 'string' ? value : ''
}

/** Upit pretrage: jedan razmak između reči, najviše 100 znakova. */
export function cleanSearch(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX_LENGTH)
}

/** ?strana= — ceo broj 1–500, sve ostalo je prva strana. */
export function parsePage(value: string): number {
  if (!/^\d{1,3}$/.test(value)) return 1
  const n = Number(value)
  return n >= 1 && n <= 500 ? n : 1
}

const SLUG_RE = /^[a-z0-9-]{2,120}$/

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug)
}

export interface ListQuery {
  q?: string
  sort?: string
  strana?: number
  akcije?: boolean
  /** samo roba koja se meri (?na-meru=1) */
  naMeru?: boolean
  /** jedna potvrđena oznaka (?oznaka=bez-glutena) */
  oznaka?: string
  /** cela ponuda umesto početne strane (?sve=1), samo na /prodavnica */
  sve?: boolean
}

/** Šta je u adresi. `list` = kupac je tražio listu, a ne početnu stranu. */
export interface ListState extends Required<Omit<ListQuery, 'strana'>> {
  page: number
  list: boolean
}

export function readListState(params: SearchParamsInput): ListState {
  const q = cleanSearch(firstParam(params.q))
  const page = parsePage(firstParam(params.strana))
  const akcije = firstParam(params.akcije) === '1'
  const naMeru = firstParam(params['na-meru']) === '1'
  const oznakaRaw = firstParam(params.oznaka)
  const oznaka = isProductTag(oznakaRaw) ? oznakaRaw : ''
  const sort = firstParam(params.sort)
  const sve = firstParam(params.sve) === '1'
  return { q, page, akcije, naMeru, oznaka, sort, sve, list: Boolean(q || akcije || naMeru || oznaka || sort || sve || page > 1) }
}

/**
 * Link liste sa zadatim parametrima; podrazumevane vrednosti se izostavljaju
 * (sort "popularno", strana 1) da bi adrese ostale kratke i kanonske.
 */
export function listHref(basePath: string, query: ListQuery): string {
  const parts: string[] = []
  if (query.akcije) parts.push('akcije=1')
  if (query.naMeru) parts.push('na-meru=1')
  if (query.oznaka) parts.push(`oznaka=${encodeURIComponent(query.oznaka)}`)
  const q = query.q ? cleanSearch(query.q) : ''
  if (q) parts.push(`q=${encodeURIComponent(q)}`)
  if (query.sve && !parts.length) parts.push('sve=1')
  if (query.sort && query.sort !== 'popularno') parts.push(`sort=${encodeURIComponent(query.sort)}`)
  if (query.strana && query.strana > 1) parts.push(`strana=${query.strana}`)
  return parts.length ? `${basePath}?${parts.join('&')}` : basePath
}
