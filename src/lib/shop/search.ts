// Pretraga bez obzira na dijakritike i pismo: "čokolada", "cokolada", "чоколада" -> "cokolada".
// products.search_text se gradi ovom funkcijom (uvoz i izmene u Kontrolnoj tabli).

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z', з: 'z', и: 'i', ј: 'j', к: 'k',
  л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's',
}

const LATIN: Record<string, string> = { đ: 'dj', č: 'c', ć: 'c', š: 's', ž: 'z' }

export function normalizeSearch(input: string | null | undefined): string {
  if (!input) return ''
  const lower = input.toLowerCase()
  let out = ''
  for (let i = 0; i < lower.length; i++) {
    const ch = lower.charAt(i)
    const mapped = CYRILLIC[ch] !== undefined ? CYRILLIC[ch] : LATIN[ch]
    out += mapped !== undefined ? mapped : ch
  }
  return out
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Reči upita (najviše 8, svaka bar 1 znak). */
export function searchTokens(query: string | null | undefined): string[] {
  const norm = normalizeSearch(query)
  if (!norm) return []
  return norm.split(' ').filter(Boolean).slice(0, 8)
}

export function buildSearchText(parts: {
  name: string
  brand?: string | null
  posName?: string | null
  category?: string | null
  sku?: string | null
  barcode?: string | null
  tags?: string[] | null
}): string {
  const raw = [parts.name, parts.brand, parts.posName, parts.category, parts.sku, parts.barcode]
    .concat(parts.tags || [])
    .filter((p): p is string => Boolean(p))
    .join(' ')
  const primary = normalizeSearch(raw)
  // varijanta đ -> d ("djumbir" i "dumbir" oba pogađaju)
  const alt = normalizeSearch(raw.replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/ђ/g, 'd').replace(/Ђ/g, 'D'))
  return alt && alt !== primary ? `${primary} ${alt}` : primary
}

/** Escapuje % i _ za ILIKE obrasce. */
export function likePattern(token: string): string {
  return `%${token.replace(/[\\%_]/g, (m) => `\\${m}`)}%`
}

/** Slug od naziva: "Čokolada 70% (100 g)" -> "cokolada-70-100-g". */
export function slugify(input: string, maxLength = 100): string {
  const base = normalizeSearch(input).replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return base.slice(0, maxLength).replace(/-$/g, '') || 'artikal'
}
