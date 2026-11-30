// Oznake artikala — zatvoren skup. Vlasnik ih bira u Kontrolnoj tabli, izlog ih prikazuje kao značke.
// Bez runtime zavisnosti (bezbedno i za klijent i za server).

export const PRODUCT_TAGS = [
  'bez-glutena',
  'vegansko',
  'bez-secera',
  'organsko',
  'bez-laktoze',
  'integralno',
  'keto',
  'proteinsko',
] as const

export type ProductTag = (typeof PRODUCT_TAGS)[number]

export const TAG_LABELS: Record<ProductTag, string> = {
  'bez-glutena': 'Bez glutena',
  vegansko: 'Vegansko',
  'bez-secera': 'Bez šećera',
  organsko: 'Organsko',
  'bez-laktoze': 'Bez laktoze',
  integralno: 'Integralno',
  keto: 'Keto',
  proteinsko: 'Proteinsko',
}

export function isProductTag(value: unknown): value is ProductTag {
  return typeof value === 'string' && (PRODUCT_TAGS as readonly string[]).indexOf(value) >= 0
}

/** Natpis oznake; nepoznatu oznaku vraća neizmenjenu. */
export function tagLabel(tag: string): string {
  return isProductTag(tag) ? TAG_LABELS[tag] : tag
}

/** Samo dozvoljene oznake, bez ponavljanja, u redosledu PRODUCT_TAGS. */
export function cleanTags(tags: readonly unknown[] | null | undefined): ProductTag[] {
  if (!tags || !tags.length) return []
  return PRODUCT_TAGS.filter((tag) => tags.indexOf(tag) >= 0)
}
