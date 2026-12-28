// Samo za klijentske komponente: poslednje pretrage na ovom uređaju (nikad se ne šalju serveru).
const STORAGE_KEY = 'una-pretrage-v1'
const MAX = 6

export function recentSearches(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, MAX) : []
  } catch {
    return []
  }
}

export function rememberSearch(query: string): void {
  const text = query.trim()
  if (text.length < 2) return
  const next = [text].concat(recentSearches().filter((x) => x.toLowerCase() !== text.toLowerCase())).slice(0, MAX)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // privatni režim: pretraga radi i bez pamćenja
  }
}

export function forgetSearches(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // privatni režim
  }
}
