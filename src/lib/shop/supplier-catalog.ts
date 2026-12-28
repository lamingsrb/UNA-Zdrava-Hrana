// Katalog dobavljača: koja kolona je šta, čišćenje vrednosti i poklapanje po barkodu.
// Cene iz kataloga se namerno ne čitaju; prodajna cena dolazi samo iz kase.
import { PRODUCT_LIMITS } from '@/components/admin/katalog/shared'

export const CATALOG_FIELDS = ['brand', 'description', 'ingredients', 'allergens', 'net', 'producer', 'origin', 'storage'] as const
export type CatalogField = (typeof CATALOG_FIELDS)[number]
export type CatalogColumn = 'ean' | 'name' | 'image' | CatalogField

export const FIELD_LABELS: Record<CatalogField, string> = {
  brand: 'Brend',
  description: 'Opis',
  ingredients: 'Sastojci',
  allergens: 'Alergeni',
  net: 'Neto količina',
  producer: 'Proizvođač',
  origin: 'Zemlja porekla',
  storage: 'Čuvanje',
}

/** Zaglavlje spiska koji šaljemo dobavljaču; isti nazivi se prepoznaju pri uvozu. */
export const TEMPLATE_COLUMNS: { key: CatalogColumn; label: string; width: number }[] = [
  { key: 'ean', label: 'Barkod (EAN)', width: 17 },
  { key: 'name', label: 'Naziv', width: 42 },
  { key: 'brand', label: 'Brend', width: 18 },
  { key: 'description', label: 'Opis', width: 50 },
  { key: 'ingredients', label: 'Sastojci', width: 50 },
  { key: 'allergens', label: 'Alergeni', width: 26 },
  { key: 'net', label: 'Neto količina', width: 14 },
  { key: 'producer', label: 'Proizvođač', width: 30 },
  { key: 'origin', label: 'Zemlja porekla', width: 18 },
  { key: 'storage', label: 'Čuvanje', width: 30 },
  { key: 'image', label: 'Fotografija', width: 30 },
]

const plain = (value: string): string =>
  value
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// redosled je važan: „Naziv proizvođača" nije naziv artikla, a „Opis pakovanja" nije neto količina
const HEADINGS: [CatalogColumn, RegExp][] = [
  ['ean', /\b(ean\d*|gtin|bar ?(k|c)ode?|barkod)\b/],
  ['ingredients', /\b(sastoj\w*|sastav|ingredient\w*)\b/],
  ['allergens', /\b(alergen\w*|allergen\w*)\b/],
  ['producer', /\b(proizvodjac\w*|producer|manufacturer|uvoznik)\b/],
  ['origin', /\b(porekl\w*|zemlja|origin|country)\b/],
  ['storage', /\b(cuvanj\w*|skladisten\w*|uslovi cuvanja|storage)\b/],
  ['net', /\b(neto|net|gramaz\w*|zapremina)\b/],
  ['image', /\b(slika|slike|foto\w*|image\w*|picture|photo)\b/],
  ['brand', /\b(brend|brand|robna marka)\b/],
  ['description', /\b(opis\w*|description)\b/],
  ['name', /\b(naziv\w*|artikal|artikl\w*|proizvod|name|item)\b/],
]

export interface CatalogRow {
  /** red u fajlu, počinje od 1 */
  line: number
  ean: string | null
  name: string
  image: string | null
  values: Partial<Record<CatalogField, string>>
}

export interface CatalogTable {
  columns: Partial<Record<CatalogColumn, string>>
  rows: CatalogRow[]
  /** redovi sa barkodom koji nije ispravan (pogrešna kontrolna cifra ili 8,6E+12) */
  badEan: number
  /** vrednosti duže od dozvoljenog; ne skraćuju se, jer skraćen sastav može da sakrije alergen */
  tooLong: number
}

/** Ispravan EAN-8/12/13/14 bez početnih nula, ili null. */
export function cleanEan(value: string): string | null {
  const digits = value.replace(/[\s'’.-]/g, '')
  if (!/^\d{8,14}$/.test(digits)) return null
  const padded = `00000000000000${digits}`.slice(-14)
  let sum = 0
  for (let i = 0; i < 13; i++) sum += Number(padded[i]) * (i % 2 ? 1 : 3)
  if ((10 - (sum % 10)) % 10 !== Number(padded[13])) return null
  return digits.replace(/^0+/, '')
}

export interface NetContent {
  amount: number
  unit: 'g' | 'ml' | 'kom'
}

const NET_UNITS: [RegExp, NetContent['unit'], number][] = [
  [/^(kg|kilogram\w*)$/, 'g', 1000],
  [/^(g|gr|gram\w*)$/, 'g', 1],
  [/^(l|lit\w*)$/, 'ml', 1000],
  [/^dl$/, 'ml', 100],
  [/^cl$/, 'ml', 10],
  [/^ml$/, 'ml', 1],
  [/^(kom\w*|kaps\w*|tab\w*|kes\w*|filter\w*|pcs|pc)$/, 'kom', 1],
]

/** „500 g", „0,75 l", „60 kapsula"; broj bez jedinice koristi jedinicu iz zaglavlja („Neto (g)"). */
export function parseNet(value: string, heading = ''): NetContent | null {
  const m = /^\D{0,12}?(\d+(?:[.,]\d+)?)\s*([a-zčćžšđ]*)/i.exec(value.trim())
  if (!m) return null
  const amount = Number(m[1].replace(',', '.'))
  const words = m[2] ? [plain(m[2])] : plain(heading).split(' ')
  for (let i = 0; i < words.length; i++) {
    for (let k = 0; k < NET_UNITS.length; k++) {
      const [re, unit, factor] = NET_UNITS[k]
      const total = Math.round(amount * factor * 1000) / 1000
      if (re.test(words[i])) return total > 0 && total <= 100000 ? { amount: total, unit } : null
    }
  }
  return null
}

const LIMITS: Record<CatalogField, number> = {
  brand: PRODUCT_LIMITS.brandMax,
  description: PRODUCT_LIMITS.descriptionMax,
  ingredients: PRODUCT_LIMITS.ingredientsMax,
  allergens: PRODUCT_LIMITS.allergensMax,
  net: 60,
  producer: PRODUCT_LIMITS.producerMax,
  origin: PRODUCT_LIMITS.originMax,
  storage: PRODUCT_LIMITS.storageMax,
}

const EMPTY_VALUE = /^(-+|\/|n\/?a|nema podataka|0)$/i

/** Prepoznaje zaglavlje u prvih 15 redova i čita redove ispod njega. Null ako nema kolone sa barkodom. */
export function readCatalog(table: string[][]): CatalogTable | null {
  for (let h = 0; h < Math.min(15, table.length); h++) {
    const at: Partial<Record<CatalogColumn, number>> = {}
    const columns: Partial<Record<CatalogColumn, string>> = {}
    table[h].forEach((cell, index) => {
      const heading = plain(cell)
      if (!heading || heading.length > 60) return
      const found = HEADINGS.filter(([key, re]) => at[key] === undefined && re.test(heading))[0]
      if (!found) return
      at[found[0]] = index
      columns[found[0]] = cell.trim()
    })
    if (at.ean === undefined || Object.keys(at).length < 2) continue

    const cell = (row: string[], key: CatalogColumn): string => {
      const index = at[key]
      const value = index === undefined ? '' : (row[index] || '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
      return EMPTY_VALUE.test(value) ? '' : value
    }
    const rows: CatalogRow[] = []
    let badEan = 0
    let tooLong = 0
    for (let r = h + 1; r < table.length; r++) {
      const raw = cell(table[r], 'ean')
      const ean = raw ? cleanEan(raw) : null
      if (raw && !ean) badEan++
      const values: Partial<Record<CatalogField, string>> = {}
      CATALOG_FIELDS.forEach((field) => {
        const value = cell(table[r], field)
        if (!value) return
        if (value.length > LIMITS[field]) tooLong++
        else if (field !== 'net' || parseNet(value, columns.net)) values[field] = value
      })
      const name = cell(table[r], 'name')
      if (!raw && !name) continue
      rows.push({ line: r + 1, ean, name, image: cell(table[r], 'image') || null, values })
    }
    return { columns, rows, badEan, tooLong }
  }
  return null
}

/** Barkod iz naziva slike („8600123456789_1.jpg"). */
export function eanFromFileName(name: string): string | null {
  const groups = name.match(/\d{8,14}/g) || []
  for (let i = 0; i < groups.length; i++) {
    const ean = cleanEan(groups[i])
    if (ean) return ean
  }
  return null
}

// ---------------------------------------------------------------- između ekrana i servera

export interface CatalogMatch {
  ean: string
  productId: number
  name: string
  active: boolean
  hasImage: boolean
  /** polja koja su već popunjena u prodavnici */
  filled: CatalogField[]
}

export interface CatalogItem {
  productId: number
  values: Partial<Record<CatalogField, string>>
}
