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

/**
 * Tvrdnja o sastavu sme na sajt samo ako piše u nazivu ili je neko proverio deklaraciju. Oznake iz uvoza
 * potiču od grupe u kasi, a „bez brašna" nije isto što i „bez glutena". Isti obrazac radi u JS-u i u bazi
 * (poredi se sa tekstom bez kvačica).
 */
export const TAG_EVIDENCE: Record<ProductTag, string> = {
  'bez-glutena': '(^| )(bez gluten|bezgluten|gluten ?free|glutenfree|gf )',
  vegansko: '(^| )(vegan)',
  'bez-secera': '(^| )(bez (dodatog |dodatnog |dodatka )?secer|sugar ?free|no sugar|zero)',
  organsko: '(^| )(organsk|organic|bio )',
  'bez-laktoze': '(^| )(bez laktoz|lactose ?free)',
  integralno: '(^| )(integral)',
  keto: '(^| )(keto)',
  proteinsko: '(^| )(protein|whey|high pro)',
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

/** Oznake koje kupac sme da vidi: potvrđene nazivom ili proverenom deklaracijom. */
export function provenTags(tags: readonly unknown[] | null | undefined, plainName: string, declarationChecked: boolean): ProductTag[] {
  const all = cleanTags(tags)
  return declarationChecked ? all : all.filter((tag) => new RegExp(TAG_EVIDENCE[tag]).test(`${plainName} `))
}
