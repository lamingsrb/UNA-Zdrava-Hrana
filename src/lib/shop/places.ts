// Mesta i poštanski brojevi za predloge pri upisu adrese (samo server).
import { getSql } from './db'
import { normalizeSearch } from './search'

export interface PlaceSuggestion {
  name: string
  postalCode: string
}

/** Najviše 8 mesta koja počinju upisanim tekstom ili poštanskim brojem; veća mesta su prva. */
export async function suggestPlaces(query: string): Promise<PlaceSuggestion[]> {
  const text = normalizeSearch(query).slice(0, 60)
  if (text.length < 2) return []
  const sql = getSql()
  const digits = /^\d{2,5}$/.test(text)
  const pattern = `${text.replace(/[\\%_]/g, '')}%`
  const rows = await sql<{ name: string; postal_code: string }[]>`
    select name, postal_code from shop.places
    where ${digits ? sql`postal_code like ${pattern}` : sql`search_text like ${pattern}`}
    order by rank desc, char_length(name), name, postal_code
    limit 8
  `
  return rows.map((r) => ({ name: r.name, postalCode: r.postal_code }))
}
