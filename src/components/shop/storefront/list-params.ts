// Parametri liste artikala u adresi (?q=, ?sort=, ?strana=) i linkovi koji čuvaju ostale parametre.
// Bez 'use client' — koriste ih i serverske stranice i klijentske komponente.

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
}

/**
 * Link liste sa zadatim parametrima; podrazumevane vrednosti se izostavljaju
 * (sort "popularno", strana 1) da bi adrese ostale kratke i kanonske.
 */
export function listHref(basePath: string, query: ListQuery): string {
  const parts: string[] = []
  if (query.akcije) parts.push('akcije=1')
  const q = query.q ? cleanSearch(query.q) : ''
  if (q) parts.push(`q=${encodeURIComponent(q)}`)
  if (query.sort && query.sort !== 'popularno') parts.push(`sort=${encodeURIComponent(query.sort)}`)
  if (query.strana && query.strana > 1) parts.push(`strana=${query.strana}`)
  return parts.length ? `${basePath}?${parts.join('&')}` : basePath
}

/** Brojevi strana za prikaz: 1 … 4 5 [6] 7 8 … 20 (null = tri tačke). */
export function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) {
    const all: number[] = []
    for (let i = 1; i <= total; i++) all.push(i)
    return all
  }
  const out: (number | null)[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) out.push(null)
  for (let i = start; i <= end; i++) out.push(i)
  if (end < total - 1) out.push(null)
  out.push(total)
  return out
}
