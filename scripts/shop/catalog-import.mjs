#!/usr/bin/env node
// Uvoz kataloga: POS izvoz (CSV) + očišćeni redovi (JSONL, batch_*.jsonl) → SQL za shop.products.
// Ne povezuje se na bazu i nema zavisnosti (čist Node 24). Pravi catalog_001.sql, catalog_002.sql, …
// (svaki fajl je jedna transakcija) i summary.json SAMO sa brojevima — redovi proizvoda se nigde ne
// ispisuju. Pravi izvoz i izlaz se drže VAN repozitorijuma (ili u scripts/shop/out/, koji je u
// .gitignore); iz repozitorijuma se čitaju samo sintetički primeri iz scripts/shop/fixtures/.
//
// Upotreba:
//   node scripts/shop/catalog-import.mjs --csv <katalog.csv> --clean <folder sa batch_*.jsonl> --out <folder>
//        [--chunk 200] [--include-excluded]
//   node scripts/shop/catalog-import.mjs --self-test
//
// slugify / buildSearchText / oznake se učitavaju iz src/lib/shop/search.ts i tags.ts (Node 24 type
// stripping), da bi search_text bio identičan onom koji pravi aplikacija. Ako učitavanje ne uspe,
// koristi se ugrađena kopija istih funkcija (provera pariteta je u --self-test).

import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(HERE, '..', '..')
export const CATEGORIES_SQL = join(ROOT, 'db', 'migrations', '0002_seed_categories.sql')
const REPO_OUT_DIR = resolve(ROOT, 'scripts', 'shop', 'out')
const REPO_FIXTURES_DIR = resolve(ROOT, 'scripts', 'shop', 'fixtures')

export const CSV_COLUMNS = [
  'sifra',
  'pos_naziv',
  'jm',
  'bar_kod',
  'proizvodjac',
  'kategorija',
  'cena',
  'stanje_radnja',
  'stanje_magacin',
  'poslednja_prodaja',
  'prodato_90d',
]

// Rashlađeni artikli: opis kategorije u 0002 kaže "samo za lično preuzimanje u radnji".
const PICKUP_ONLY_CATEGORY = 'mlecni-i-rashladjeni'
const FEATURED_PER_CATEGORY = 2
const FEATURED_MAX = 24
const MAX_QTY = 1000
const PRICE_MAX = 9999999999.99
const INT_MAX = 2147483647
const CONFIDENCE = ['high', 'medium', 'low']

const HELP = `Uvoz kataloga u SQL fajlove (bez konekcije na bazu).

  node scripts/shop/catalog-import.mjs --csv <katalog.csv> --clean <folder> --out <folder> [opcije]

Opcije:
  --csv <fajl>          POS izvoz, UTF-8 (BOM dozvoljen), zarez, navodnici; kolone:
                        ${CSV_COLUMNS.join(',')}
  --clean <folder>      folder sa batch_*.jsonl (jedan red po šifri: sifra, include, name, category,
                        unit, confidence, brand?, pickup_only?, tags?, qty_step?, min_qty?,
                        max_per_order?, exclude_reason?, note?)
  --out <folder>        izlaz: catalog_NNN.sql i summary.json (van repozitorijuma ili scripts/shop/out/)
  --chunk <n>           artikala po SQL fajlu (podrazumevano 200)
  --include-excluded    upiši i isključene artikle (include=false), ali kao neaktivne
  --self-test           provera parsera, pravila i pariteta sa src/lib/shop (bez ulaznih fajlova)
  --help                ova poruka`

function fail(message, code = 1) {
  process.stderr.write(`catalog-import: ${message}\n`)
  process.exit(code)
}

// ---------------------------------------------------------------- pretraga, slug, oznake (kopija)
// Mora ostati identično src/lib/shop/search.ts i src/lib/shop/tags.ts (proverava --self-test).

const CYRILLIC = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z', з: 'z', и: 'i', ј: 'j', к: 'k',
  л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's',
}
const LATIN = { đ: 'dj', č: 'c', ć: 'c', š: 's', ž: 'z' }

function portNormalizeSearch(input) {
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

function portBuildSearchText(parts) {
  const raw = [parts.name, parts.brand, parts.posName, parts.category, parts.sku, parts.barcode]
    .concat(parts.tags || [])
    .filter((p) => Boolean(p))
    .join(' ')
  const primary = portNormalizeSearch(raw)
  const alt = portNormalizeSearch(raw.replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/ђ/g, 'd').replace(/Ђ/g, 'D'))
  return alt && alt !== primary ? `${primary} ${alt}` : primary
}

function portSlugify(input, maxLength = 100) {
  const base = portNormalizeSearch(input).replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return base.slice(0, maxLength).replace(/-$/g, '') || 'artikal'
}

const PORT_PRODUCT_TAGS = ['bez-glutena', 'vegansko', 'bez-secera', 'organsko', 'bez-laktoze', 'integralno', 'keto', 'proteinsko']
const PORT_TAG_LABELS = {
  'bez-glutena': 'Bez glutena',
  vegansko: 'Vegansko',
  'bez-secera': 'Bez šećera',
  organsko: 'Organsko',
  'bez-laktoze': 'Bez laktoze',
  integralno: 'Integralno',
  keto: 'Keto',
  proteinsko: 'Proteinsko',
}
function portCleanTags(tags) {
  if (!tags || !tags.length) return []
  return PORT_PRODUCT_TAGS.filter((tag) => tags.indexOf(tag) >= 0)
}

const PORT_HELPERS = {
  normalizeSearch: portNormalizeSearch,
  buildSearchText: portBuildSearchText,
  slugify: portSlugify,
  PRODUCT_TAGS: PORT_PRODUCT_TAGS,
  TAG_LABELS: PORT_TAG_LABELS,
  cleanTags: portCleanTags,
}

const PARITY_SAMPLES = [
  'Čokolada 70% (100 g)',
  'Đumbir čaj',
  'ЧОКОЛАДА са лешницима',
  'Džem od šljiva — bez šećera',
  'ŽITNE PAHULJICE 500g',
  '  Mešavina orašastih plodova & semenki  ',
  'Café crème ñ',
  'ђумбир у праху',
  '100% sok od jabuke 1,5 l',
  'x',
  '!!!',
  '',
]

function parityMismatches(a, b) {
  const out = []
  for (const s of PARITY_SAMPLES) {
    if (a.normalizeSearch(s) !== b.normalizeSearch(s)) out.push(`normalizeSearch(${JSON.stringify(s)})`)
    if (a.slugify(s) !== b.slugify(s)) out.push(`slugify(${JSON.stringify(s)})`)
    const parts = { name: s, brand: 'Probni brend', posName: s.toUpperCase(), category: 'Čajevi i kafa', sku: '000123', barcode: '2000000000015', tags: ['Bez šećera'] }
    if (a.buildSearchText(parts) !== b.buildSearchText(parts)) out.push(`buildSearchText(${JSON.stringify(s)})`)
  }
  if (a.slugify('a'.repeat(150), 40) !== b.slugify('a'.repeat(150), 40)) out.push('slugify(maxLength)')
  if (a.PRODUCT_TAGS.join(',') !== b.PRODUCT_TAGS.join(',')) out.push('PRODUCT_TAGS')
  for (const t of b.PRODUCT_TAGS) if (a.TAG_LABELS[t] !== b.TAG_LABELS[t]) out.push(`TAG_LABELS.${t}`)
  const tagsIn = ['keto', 'nepoznato', 'bez-glutena', 'keto']
  if (a.cleanTags(tagsIn).join(',') !== b.cleanTags(tagsIn).join(',')) out.push('cleanTags')
  return out
}

let warningsFiltered = false
/** Node 24 upozorava kad .ts fajl bez "type" u package.json učita kao ES modul — to ovde nije važno. */
function filterTypeStrippingWarnings() {
  if (warningsFiltered) return
  warningsFiltered = true
  const previous = process.listeners('warning')
  process.removeAllListeners('warning')
  process.on('warning', (warning) => {
    const code = warning && warning.code
    const message = String((warning && warning.message) || '')
    if (code === 'MODULE_TYPELESS_PACKAGE_JSON') return
    if (warning && warning.name === 'ExperimentalWarning' && /type strip|typescript/i.test(message)) return
    for (const listener of previous) listener(warning)
  })
}

let helpersPromise = null
/** Funkcije iz src/lib/shop (izvor istine); ako ne mogu da se učitaju — ugrađena kopija. */
export function loadSearchHelpers() {
  if (!helpersPromise) {
    helpersPromise = (async () => {
      try {
        filterTypeStrippingWarnings()
        const search = await import(pathToFileURL(join(ROOT, 'src', 'lib', 'shop', 'search.ts')).href)
        const tags = await import(pathToFileURL(join(ROOT, 'src', 'lib', 'shop', 'tags.ts')).href)
        const loaded = {
          normalizeSearch: search.normalizeSearch,
          buildSearchText: search.buildSearchText,
          slugify: search.slugify,
          PRODUCT_TAGS: tags.PRODUCT_TAGS,
          TAG_LABELS: tags.TAG_LABELS,
          cleanTags: tags.cleanTags,
        }
        for (const key of Object.keys(loaded)) {
          if (!loaded[key]) throw new Error(`nedostaje ${key}`)
        }
        return { ...loaded, source: 'src/lib/shop/search.ts + tags.ts', parity: parityMismatches(loaded, PORT_HELPERS) }
      } catch (err) {
        return { ...PORT_HELPERS, source: 'ugrađena kopija', loadError: String((err && err.message) || err), parity: [] }
      }
    })()
  }
  return helpersPromise
}

// ---------------------------------------------------------------- kategorije iz 0002

export function parseCategoriesSql(text) {
  const re = /\(\s*'([a-z0-9-]+)'\s*,\s*'((?:[^']|'')*)'/g
  const out = new Map()
  let m
  let order = 0
  while ((m = re.exec(text))) {
    out.set(m[1], { slug: m[1], name: m[2].replace(/''/g, "'"), order: order++ })
  }
  if (!out.size) throw new Error('0002_seed_categories.sql: nije pronađena nijedna kategorija')
  return out
}

// ---------------------------------------------------------------- CSV i brojevi

export function parseCsv(input) {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      field += ch
      i += 1
      continue
    }
    if (ch === '"' && field === '') {
      inQuotes = true
      i += 1
      continue
    }
    if (ch === ',') {
      row.push(field)
      field = ''
      i += 1
      continue
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += 1
      continue
    }
    field += ch
    i += 1
  }
  if (inQuotes) throw new Error('CSV: navodnik nije zatvoren')
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''))
}

/** Decimalni broj sa tačkom (dozvoljen i jedan decimalni zarez); '' → null; ostalo → NaN. */
export function parseDecimal(raw) {
  const s = String(raw == null ? '' : raw).replace(/[\s ]/g, '')
  if (s === '') return null
  if (/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s)) return Number(s)
  if (/^[+-]?\d+,\d+$/.test(s)) return Number(s.replace(',', '.'))
  return NaN
}

/** Cena u dinarima: > 0, najviše 2 decimale, u opsegu numeric(12,2). */
export function parsePrice(raw) {
  const n = parseDecimal(raw)
  if (n === null || !Number.isFinite(n) || n <= 0 || n > PRICE_MAX) return null
  const cents = Math.round(n * 100)
  if (Math.abs(cents - n * 100) > 1e-6) return null
  return cents / 100
}

function cleanText(value) {
  if (value == null) return ''
  return String(value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function clip(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trim()
}

function toNumber(value) {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return parseDecimal(value)
  return NaN
}

function positiveOrNull(value) {
  if (value == null) return null
  const n = toNumber(value)
  return Number.isFinite(n) && n > 0 ? n : NaN
}

const round2 = (n) => Math.round(n * 100) / 100

// ---------------------------------------------------------------- pravila

/** Podrazumevane količine: kom → korak 1, min 1, max 20 (50 ispod 150 RSD); kg → 0,1 / 0,1 / 5. */
export function defaultQuantities(unit, price) {
  if (unit === 'kg') return { qtyStep: 0.1, minQty: 0.1, maxPerOrder: 5 }
  return { qtyStep: 1, minQty: 1, maxPerOrder: price < 150 ? 50 : 20 }
}

/**
 * JSONL vrednosti imaju prednost; rezultat se usklađuje sa pravilima porudžbine (createOrder):
 * kom — cele količine; kg — umnošci 0,01; max ≥ min; najviše 1000.
 */
export function resolveQuantities(unit, price, overrides) {
  const base = defaultQuantities(unit, price)
  const reqStep = positiveOrNull(overrides.qty_step)
  const reqMin = positiveOrNull(overrides.min_qty)
  const reqMax = positiveOrNull(overrides.max_per_order)
  let invalid = Number.isNaN(reqStep) || Number.isNaN(reqMin) || Number.isNaN(reqMax)
  let step = reqStep > 0 ? reqStep : base.qtyStep
  let min = reqMin > 0 ? reqMin : base.minQty
  let max = reqMax > 0 ? reqMax : base.maxPerOrder
  const before = `${step}|${min}|${max}`
  if (unit === 'kom') {
    step = Math.max(1, Math.round(step))
    min = Math.max(1, Math.ceil(min))
    max = Math.floor(max)
  } else {
    step = Math.max(0.01, round2(step))
    min = Math.max(0.01, round2(min))
    max = round2(max)
  }
  if (max > MAX_QTY) max = MAX_QTY
  if (min > MAX_QTY) min = MAX_QTY
  if (max < min) max = min
  const adjusted = invalid || before !== `${step}|${min}|${max}`
  return { qtyStep: step, minQty: min, maxPerOrder: max, adjusted }
}

function bump(obj, key, n = 1) {
  obj[key] = (obj[key] || 0) + n
}

function sortedObject(obj) {
  const out = {}
  for (const key of Object.keys(obj).sort()) out[key] = obj[key]
  return out
}

function lookupClassification(map, sku) {
  if (map.has(sku)) return { key: sku, row: map.get(sku) }
  const stripped = sku.replace(/^0+(?=.)/, '')
  if (stripped !== sku && map.has(stripped)) return { key: stripped, row: map.get(stripped) }
  for (const [key, row] of map) {
    if (key.replace(/^0+(?=.)/, '') === stripped) return { key, row }
  }
  return null
}

/** Čita batch_*.jsonl; poslednji red za istu šifru ima prednost. */
export function readCleanEntries(files, warnings) {
  const map = new Map()
  for (const { name, text } of files) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/)
    for (const line of lines) {
      if (!line.trim()) continue
      let obj
      try {
        obj = JSON.parse(line)
      } catch {
        bump(warnings, 'jsonl_invalid_line')
        continue
      }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        bump(warnings, 'jsonl_invalid_line')
        continue
      }
      const sku = obj.sifra == null ? '' : cleanText(obj.sifra)
      if (!sku) {
        bump(warnings, 'jsonl_missing_sifra')
        continue
      }
      if (map.has(sku)) bump(warnings, 'jsonl_duplicate_sifra')
      map.set(sku, obj)
    }
    if (!name) bump(warnings, 'jsonl_unnamed_file')
  }
  return map
}

function skuSuffix(sku, slugify) {
  return slugify(sku.replace(/^0+(?=.)/, ''), 40)
}

function withSuffix(base, suffix) {
  const room = 120 - suffix.length - 1
  return `${base.slice(0, room).replace(/-+$/g, '')}-${suffix}`
}

/**
 * Glavna obrada: CSV redovi + JSONL klasifikacija → lista artikala za upis + brojevi za summary.
 * Ne baca grešku zbog pojedinačnog reda — loš red se preskače i broji.
 */
export function buildCatalog({ csvText, cleanMap, categories, helpers, includeExcluded = false }) {
  const stats = {
    total: 0,
    included: 0,
    excluded: 0,
    excludedByReason: {},
    lowConfidence: 0,
    written: 0,
    active: 0,
    inactive: 0,
    inactiveReasons: {},
    featured: 0,
    perCategory: {},
    skipped: {},
    warnings: {},
  }
  const rows = parseCsv(csvText)
  if (!rows.length) throw new Error('CSV je prazan')
  const header = new Map()
  rows[0].forEach((name, i) => header.set(cleanText(name).toLowerCase(), i))
  const missing = CSV_COLUMNS.filter((c) => !header.has(c))
  if (missing.length) throw new Error(`CSV: nedostaju kolone ${missing.join(', ')}`)

  const usedKeys = new Set()
  const seenSku = new Set()
  const products = []

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r]
    const get = (col) => {
      const v = cells[header.get(col)]
      return v == null ? '' : v
    }
    stats.total += 1

    const sku = cleanText(get('sifra'))
    if (!sku) {
      bump(stats.skipped, 'missing_sku')
      continue
    }
    if (sku.length > 40) {
      bump(stats.skipped, 'invalid_sku')
      continue
    }
    if (seenSku.has(sku)) {
      bump(stats.skipped, 'duplicate_sku')
      continue
    }
    seenSku.add(sku)

    const found = lookupClassification(cleanMap, sku)
    if (!found) {
      bump(stats.skipped, 'no_classification')
      continue
    }
    usedKeys.add(found.key)
    const cls = found.row
    const include = cls.include === true
    if (typeof cls.include !== 'boolean') bump(stats.warnings, 'include_not_boolean')

    if (include) {
      stats.included += 1
    } else {
      stats.excluded += 1
      const reason = cleanText(cls.exclude_reason).toLowerCase().slice(0, 60) || 'bez_razloga'
      bump(stats.excludedByReason, reason)
      if (!includeExcluded) continue
    }

    let confidence = cleanText(cls.confidence).toLowerCase()
    if (CONFIDENCE.indexOf(confidence) < 0) {
      bump(stats.warnings, 'unknown_confidence_treated_low')
      confidence = 'low'
    }
    if (include && confidence === 'low') stats.lowConfidence += 1

    const price = parsePrice(get('cena'))
    if (price === null) {
      bump(stats.skipped, 'invalid_price')
      continue
    }
    const radnja = parseDecimal(get('stanje_radnja'))
    const magacin = parseDecimal(get('stanje_magacin'))
    const sold = parseDecimal(get('prodato_90d'))
    if (Number.isNaN(radnja) || Number.isNaN(magacin) || Number.isNaN(sold)) {
      bump(stats.skipped, 'invalid_number')
      continue
    }
    const stock = Math.max(0, radnja || 0) + Math.max(0, magacin || 0)
    const sales = Math.max(0, sold || 0)

    let name = cleanText(cls.name)
    if (!name && !include) name = cleanText(get('pos_naziv'))
    if (name.length > 160) {
      name = clip(name, 160)
      bump(stats.warnings, 'name_truncated')
    }
    if (name.length < 2) {
      bump(stats.skipped, 'invalid_name')
      continue
    }

    const categorySlug = cleanText(cls.category).toLowerCase()
    const category = categories.get(categorySlug) || null
    if (!category) bump(stats.warnings, include ? 'unknown_category' : 'unknown_category_excluded')

    let unit = cleanText(cls.unit).toLowerCase()
    if (unit !== 'kom' && unit !== 'kg') {
      unit = cleanText(get('jm')).toLowerCase() === 'kg' ? 'kg' : 'kom'
      bump(stats.warnings, 'unit_from_csv')
    }

    const qty = resolveQuantities(unit, price, cls)
    if (qty.adjusted) bump(stats.warnings, 'qty_adjusted')

    const tags = helpers.cleanTags(Array.isArray(cls.tags) ? cls.tags : [])
    if (Array.isArray(cls.tags) && tags.length !== cls.tags.length) bump(stats.warnings, 'tags_dropped')

    let barcode = cleanText(get('bar_kod')).split(/[\s,;|]+/)[0] || ''
    if (barcode && !/^[A-Za-z0-9-]{1,40}$/.test(barcode)) {
      bump(stats.warnings, 'barcode_dropped')
      barcode = ''
    }

    const brandRaw = cleanText(cls.brand)
    const posRaw = cleanText(get('pos_naziv'))
    const pickupOnly = typeof cls.pickup_only === 'boolean' ? cls.pickup_only : categorySlug === PICKUP_ONLY_CATEGORY

    let inactiveReason = null
    if (!include) inactiveReason = 'excluded'
    else if (confidence === 'low') inactiveReason = 'low_confidence'
    else if (!category) inactiveReason = 'unknown_category'
    else if (!(sales > 0 || stock > 0)) inactiveReason = 'no_sales_no_stock'

    products.push({
      sku,
      name,
      posName: posRaw ? clip(posRaw, 160) : null,
      brand: brandRaw ? clip(brandRaw, 80) : null,
      barcode: barcode || null,
      categorySlug: category ? category.slug : null,
      categoryName: category ? category.name : null,
      categoryOrder: category ? category.order : 9999,
      price,
      unit,
      qtyStep: qty.qtyStep,
      minQty: qty.minQty,
      maxPerOrder: qty.maxPerOrder,
      active: inactiveReason === null,
      inactiveReason,
      include,
      featured: false,
      pickupOnly,
      tags,
      sales,
      popularity: Math.min(INT_MAX, Math.max(0, Math.round(sales))),
      slug: '',
      searchText: '',
    })
  }

  for (const key of cleanMap.keys()) if (!usedKeys.has(key)) bump(stats.warnings, 'jsonl_without_csv_row')

  // istaknuto: najviše 2 aktivna po kategoriji (po prodaji u 90 dana), ukupno najviše 24
  const byCategory = new Map()
  for (const p of products) {
    if (!p.active || !p.categorySlug) continue
    if (!byCategory.has(p.categorySlug)) byCategory.set(p.categorySlug, [])
    byCategory.get(p.categorySlug).push(p)
  }
  const bySales = (a, b) => b.sales - a.sales || (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0)
  const candidates = []
  for (const list of byCategory.values()) candidates.push(...list.sort(bySales).slice(0, FEATURED_PER_CATEGORY))
  candidates.sort((a, b) => bySales(a, b) || a.categoryOrder - b.categoryOrder)
  for (const p of candidates.slice(0, FEATURED_MAX)) p.featured = true

  // slugovi: jedinstveni u ovom uvozu; prednost imaju aktivni i popularni
  const order = products.slice().sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      Number(b.include) - Number(a.include) ||
      b.popularity - a.popularity ||
      (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0),
  )
  const used = new Set()
  for (const p of order) {
    const suffix = skuSuffix(p.sku, helpers.slugify)
    let slug = helpers.slugify(p.name)
    if (slug.length < 2) slug = withSuffix(slug, suffix)
    if (used.has(slug)) {
      slug = withSuffix(slug, suffix)
      bump(stats.warnings, 'slug_suffixed')
      let n = 2
      while (used.has(slug)) slug = withSuffix(helpers.slugify(p.name), `${suffix}-${n++}`)
    }
    used.add(slug)
    p.slug = slug
    p.slugAlt = withSuffix(slug, suffix)
    p.searchText = helpers.buildSearchText({
      name: p.name,
      brand: p.brand,
      posName: p.posName,
      category: p.categoryName,
      sku: p.sku,
      barcode: p.barcode,
      tags: p.tags.map((t) => helpers.TAG_LABELS[t]),
    })
  }

  for (const p of products) {
    stats.written += 1
    if (p.active) stats.active += 1
    else {
      stats.inactive += 1
      bump(stats.inactiveReasons, p.inactiveReason)
    }
    if (p.featured) stats.featured += 1
    const key = p.categorySlug || '(bez kategorije)'
    if (!stats.perCategory[key]) stats.perCategory[key] = { total: 0, active: 0, featured: 0 }
    stats.perCategory[key].total += 1
    if (p.active) stats.perCategory[key].active += 1
    if (p.featured) stats.perCategory[key].featured += 1
  }

  stats.excludedByReason = sortedObject(stats.excludedByReason)
  stats.inactiveReasons = sortedObject(stats.inactiveReasons)
  stats.perCategory = sortedObject(stats.perCategory)
  stats.skipped = sortedObject(stats.skipped)
  stats.warnings = sortedObject(stats.warnings)
  return { products, stats }
}

// ---------------------------------------------------------------- SQL

export function sqlText(value) {
  if (value == null) return 'null'
  return `'${String(value).replace(/\u0000/g, '').replace(/'/g, "''")}'`
}

function sqlQty(n) {
  return String(Number(n.toFixed(3)))
}

function sqlTags(tags) {
  return tags.length ? `array[${tags.map(sqlText).join(', ')}]::text[]` : `'{}'::text[]`
}

export const INSERT_COLUMNS =
  'sku, slug, name, pos_name, brand, barcode, category_id, price, unit, qty_step, min_qty, max_per_order, ' +
  'active, featured, pickup_only, stock_status, tags, popularity, search_text'

// Stara cena (akcija iz Kontrolne table) ostaje samo dok je veća od nove cene iz kase — inače bi
// provera compare_at_price > price oborila ceo paket od 200 artikala. search_text postojećih artikala
// se ne dira (u njemu su i izmene iz Kontrolne table); nov naziv sa kase ulazi u pretragu pri sledećoj
// izmeni artikla.
export const ON_CONFLICT =
  'on conflict (sku) do update set pos_name = excluded.pos_name, price = excluded.price, ' +
  'compare_at_price = case when p.compare_at_price > excluded.price then p.compare_at_price end, ' +
  'barcode = excluded.barcode, popularity = excluded.popularity'

function productTuple(p) {
  // Slug zauzet u bazi drugim artiklom (druga šifra) → slug sa šifrom, da uvoz ne padne.
  const slug =
    `(case when exists (select 1 from shop.products x where x.slug = ${sqlText(p.slug)} and x.sku <> ${sqlText(p.sku)}) ` +
    `then ${sqlText(p.slugAlt)} else ${sqlText(p.slug)} end)`
  const category = p.categorySlug ? `(select id from shop.categories where slug = ${sqlText(p.categorySlug)})` : 'null'
  return (
    `(${sqlText(p.sku)}, ${slug}, ${sqlText(p.name)}, ${sqlText(p.posName)}, ${sqlText(p.brand)}, ` +
    `${sqlText(p.barcode)}, ${category}, ${p.price.toFixed(2)}, ${sqlText(p.unit)}, ${sqlQty(p.qtyStep)}, ` +
    `${sqlQty(p.minQty)}, ${sqlQty(p.maxPerOrder)}, ${p.active}, ${p.featured}, ${p.pickupOnly}, 'na_stanju', ` +
    `${sqlTags(p.tags)}, ${p.popularity}, ${sqlText(p.searchText)})`
  )
}

export function chunkSql(chunk, index, count) {
  return [
    `-- UNA prodavnica: uvoz kataloga, deo ${index}/${count} (${chunk.length} artikala).`,
    '-- Generisao scripts/shop/catalog-import.mjs. Primena: psql -v ON_ERROR_STOP=1 -f <fajl> (ili SQL editor).',
    '-- Postojeći artikal (ista šifra) dobija samo nov POS naziv, cenu, bar-kod i popularnost (staru cenu zadržava dok je veća).',
    'begin;',
    `insert into shop.products as p (${INSERT_COLUMNS}) values`,
    chunk.map((p) => `  ${productTuple(p)}`).join(',\n'),
    `${ON_CONFLICT};`,
    'commit;',
    '',
  ].join('\n')
}

// ---------------------------------------------------------------- putanje i CLI

function isInside(child, parent) {
  const rel = relative(parent, child)
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[A-Za-z]:/.test(rel))
}

function parseArgs(argv) {
  const opts = { csv: null, clean: null, out: null, chunk: 200, includeExcluded: false, selfTest: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) fail(`opcija ${arg} traži vrednost`)
      i += 1
      return v
    }
    if (arg === '--csv') opts.csv = resolve(value())
    else if (arg === '--clean') opts.clean = resolve(value())
    else if (arg === '--out') opts.out = resolve(value())
    else if (arg === '--chunk') {
      const n = Number(value())
      if (!Number.isInteger(n) || n < 1 || n > 1000) fail('--chunk mora biti ceo broj od 1 do 1000')
      opts.chunk = n
    } else if (arg === '--include-excluded') opts.includeExcluded = true
    else if (arg === '--self-test') opts.selfTest = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else fail(`nepoznata opcija ${arg} (pogledajte --help)`)
  }
  return opts
}

function guardPaths(opts) {
  for (const [flag, path] of [
    ['--csv', opts.csv],
    ['--clean', opts.clean],
  ]) {
    if (isInside(path, ROOT) && !isInside(path, REPO_FIXTURES_DIR)) {
      fail(`${flag}: pravi katalog ne sme biti u repozitorijumu — iz repozitorijuma su dozvoljeni samo sintetički primeri (scripts/shop/fixtures/)`)
    }
  }
  if (isInside(opts.out, ROOT) && !isInside(opts.out, REPO_OUT_DIR)) {
    fail('--out: izlaz sadrži katalog — upišite ga van repozitorijuma ili u scripts/shop/out/')
  }
}

function printSummary(summary, outDir) {
  const s = summary.counts
  const w = (line) => process.stdout.write(`${line}\n`)
  w(`Pretraga/slug: ${summary.helpers}`)
  w(`CSV redova: ${s.total} · uključeno ${s.included} · isključeno ${s.excluded} · preskočeno ${summary.skippedTotal}`)
  w(`Upisano u SQL: ${s.written} (aktivno ${s.active}, neaktivno ${s.inactive}, niska pouzdanost ${s.lowConfidence}, istaknuto ${s.featured})`)
  for (const [key, n] of Object.entries(s.skipped)) w(`  preskočeno · ${key}: ${n}`)
  for (const [key, n] of Object.entries(s.inactiveReasons)) w(`  neaktivno · ${key}: ${n}`)
  for (const [key, n] of Object.entries(s.warnings)) w(`  upozorenje · ${key}: ${n}`)
  w(`Kategorije: ${Object.keys(s.perCategory).length} · fajlova: ${summary.files.length} u ${outDir}`)
  w(`Detalji (samo brojevi): ${join(outDir, 'summary.json')}`)
}

// ---------------------------------------------------------------- samoprovera

async function selfTest() {
  const helpers = await loadSearchHelpers()
  let checks = 0
  const assert = (cond, label) => {
    checks += 1
    if (!cond) throw new Error(`self-test nije prošao: ${label}`)
  }
  const eq = (a, b, label) => assert(JSON.stringify(a) === JSON.stringify(b), `${label}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)

  // kopija funkcija — poznati rezultati
  eq(portSlugify('Čokolada 70% (100 g)'), 'cokolada-70-100-g', 'slugify primer iz search.ts')
  eq(portNormalizeSearch('ЧОКОЛАДА'), 'cokolada', 'ćirilica')
  eq(portNormalizeSearch('Café crème'), 'cafe creme', 'dijakritici')
  eq(portBuildSearchText({ name: 'Đumbir' }), 'djumbir dumbir', 'đ varijante')
  eq(portSlugify('!!!'), 'artikal', 'prazan slug')
  eq(portSlugify('a'.repeat(150)).length, 100, 'najveća dužina slug-a')
  eq(portCleanTags(['keto', 'x', 'bez-glutena', 'keto']), ['bez-glutena', 'keto'], 'cleanTags')
  // paritet sa izvorom istine
  if (helpers.loadError) {
    process.stdout.write(`napomena: src/lib/shop nije učitan (${helpers.loadError}) — proverava se samo kopija\n`)
  } else {
    eq(parityMismatches(helpers, PORT_HELPERS), [], 'paritet sa src/lib/shop/search.ts i tags.ts')
  }

  // CSV i brojevi
  const csv = parseCsv('﻿a,b,c\r\n"x, y","He said ""hi""",3\n"više\nredova",,\n\n')
  eq(csv, [['a', 'b', 'c'], ['x, y', 'He said "hi"', '3'], ['više\nredova', '', '']], 'CSV parser')
  eq(parseDecimal('12.5'), 12.5, 'decimalna tačka')
  eq(parseDecimal('12,5'), 12.5, 'decimalni zarez')
  eq(parseDecimal(' '), null, 'prazno polje')
  assert(Number.isNaN(parseDecimal('1,234.5')), 'odbija separator hiljada')
  assert(Number.isNaN(parseDecimal('abc')), 'odbija tekst')
  eq(parsePrice('189.00'), 189, 'cena')
  eq(parsePrice('0'), null, 'cena 0 se odbija')
  eq(parsePrice('1.234'), null, 'cena sa 3 decimale se odbija')
  eq(sqlText("Čaj 'Nana'"), "'Čaj ''Nana'''", 'SQL escapovanje')
  eq(sqlTags(['keto', 'bez-glutena']), "array['keto', 'bez-glutena']::text[]", 'text[]')
  eq(resolveQuantities('kom', 120, {}), { qtyStep: 1, minQty: 1, maxPerOrder: 50, adjusted: false }, 'kom ispod 150 RSD')
  eq(resolveQuantities('kom', 450, {}), { qtyStep: 1, minQty: 1, maxPerOrder: 20, adjusted: false }, 'kom')
  eq(resolveQuantities('kg', 900, {}), { qtyStep: 0.1, minQty: 0.1, maxPerOrder: 5, adjusted: false }, 'kg')
  eq(resolveQuantities('kg', 900, { qty_step: 0.25, min_qty: 0.5, max_per_order: 3 }), { qtyStep: 0.25, minQty: 0.5, maxPerOrder: 3, adjusted: false }, 'JSONL ima prednost')
  eq(resolveQuantities('kom', 300, { min_qty: 2.5, max_per_order: 1 }).maxPerOrder, 3, 'kom: max ≥ min, cele količine')

  // mala sintetička obrada od kraja do kraja
  const categories = parseCategoriesSql(readFileSync(CATEGORIES_SQL, 'utf8'))
  assert(categories.size >= 10 && categories.get('cajevi-i-kafa').name === 'Čajevi i kafa', 'kategorije iz 0002')
  const header = CSV_COLUMNS.join(',')
  const csvText = [
    header,
    '"001","PROBNI CAJ A","kom","2000000000011","Probni proizvođač","CAJ","199.00","5","0","2026-11-01","10"',
    '"002","PROBNI CAJ B","kom","","","CAJ","99.5","0","0","","0"',
    '"003","PROBNI CAJ C","kom","","","CAJ","0","3","0","","4"',
    '"004","PROBNI ORASI","kg","","","ORASI","1890","1.250","","","7.6"',
    '"005","PROBNI ARTIKAL","kom","","","OST","50","1","0","","1"',
    '"006","BEZ KLASIFIKACIJE","kom","","","OST","50","1","0","","1"',
  ].join('\n')
  const cleanMap = new Map([
    ['001', { sifra: '001', include: true, name: 'Probni čaj od nane', category: 'cajevi-i-kafa', unit: 'kom', confidence: 'high', tags: ['bez-secera'] }],
    ['002', { sifra: '002', include: true, name: 'Probni čaj od nane', category: 'cajevi-i-kafa', unit: 'kom', confidence: 'medium' }],
    ['003', { sifra: '003', include: true, name: 'Probni čaj treći', category: 'cajevi-i-kafa', unit: 'kom', confidence: 'high' }],
    ['4', { sifra: '4', include: true, name: 'Probni orasi', category: 'orasasti-plodovi-semenke', unit: 'kg', confidence: 'low' }],
    ['005', { sifra: '005', include: false, name: 'Probni artikal', category: 'za-domacinstvo', unit: 'kom', confidence: 'high', exclude_reason: 'Nije za online' }],
  ])
  const { products, stats } = buildCatalog({ csvText, cleanMap, categories, helpers })
  const bySku = new Map(products.map((p) => [p.sku, p]))
  eq(stats.total, 6, 'ukupno redova')
  eq(stats.written, 3, 'upisano (bez cene 0, isključenog i neklasifikovanog)')
  eq(stats.skipped, { invalid_price: 1, no_classification: 1 }, 'preskočeno po razlogu')
  eq(stats.excludedByReason, { 'nije za online': 1 }, 'isključeno po razlogu')
  eq(bySku.get('001').slug, 'probni-caj-od-nane', 'slug')
  eq(bySku.get('002').slug, 'probni-caj-od-nane-2', 'slug sudar → šifra bez vodećih nula')
  eq(bySku.get('002').active, false, 'bez prodaje i zaliha → neaktivan')
  eq(bySku.get('001').featured, true, 'istaknut najprodavaniji aktivan')
  eq(bySku.get('004').active, false, 'niska pouzdanost → neaktivan')
  eq(bySku.get('004').popularity, 8, 'popularnost = zaokružena prodaja')
  eq([bySku.get('004').qtyStep, bySku.get('004').minQty, bySku.get('004').maxPerOrder], [0.1, 0.1, 5], 'kg podrazumevano')
  eq(bySku.get('002').maxPerOrder, 50, 'ispod 150 RSD → max 50')
  assert(bySku.get('001').searchText.indexOf('bez secera') >= 0, 'search_text sadrži natpis oznake')
  assert(bySku.get('001').searchText.indexOf('cajevi i kafa') >= 0, 'search_text sadrži naziv kategorije')
  const sql = chunkSql(products, 1, 1)
  assert(sql.startsWith('-- ') && sql.indexOf('\nbegin;\n') > 0 && sql.trim().endsWith('commit;'), 'transakcija po fajlu')
  assert(sql.indexOf("(select id from shop.categories where slug = 'cajevi-i-kafa')") > 0, 'category_id podupit')
  assert(sql.indexOf(ON_CONFLICT) > 0, 'on conflict (sku)')
  const withExcluded = buildCatalog({ csvText, cleanMap, categories, helpers, includeExcluded: true })
  eq(withExcluded.stats.written, 4, '--include-excluded upisuje i isključene')
  eq(withExcluded.products.filter((p) => !p.include).every((p) => !p.active), true, 'isključeni su neaktivni')

  process.stdout.write(`self-test: OK (${checks} provera; pretraga/slug: ${helpers.source})\n`)
}

// ---------------------------------------------------------------- glavni tok

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write(`${HELP}\n`)
    return
  }
  if (opts.selfTest) {
    await selfTest()
    return
  }
  if (!opts.csv || !opts.clean || !opts.out) fail('potrebni su --csv, --clean i --out (pogledajte --help)')
  guardPaths(opts)

  const helpers = await loadSearchHelpers()
  if (helpers.parity && helpers.parity.length) {
    fail(`src/lib/shop i ugrađena kopija se razlikuju (${helpers.parity.join(', ')}) — uskladite scripts/shop/catalog-import.mjs`)
  }
  const categories = parseCategoriesSql(readFileSync(CATEGORIES_SQL, 'utf8'))

  let csvText
  try {
    csvText = readFileSync(opts.csv, 'utf8')
  } catch {
    fail('CSV fajl ne može da se pročita')
  }
  let cleanFiles
  try {
    cleanFiles = readdirSync(opts.clean)
      .filter((n) => /^batch_.*\.jsonl$/i.test(n) && statSync(join(opts.clean, n)).isFile())
      .sort()
      .map((n) => ({ name: n, text: readFileSync(join(opts.clean, n), 'utf8') }))
  } catch {
    fail('--clean folder ne može da se pročita')
  }
  if (!cleanFiles.length) fail('--clean folder nema batch_*.jsonl fajlova')

  const jsonlWarnings = {}
  const cleanMap = readCleanEntries(cleanFiles, jsonlWarnings)
  let result
  try {
    result = buildCatalog({ csvText, cleanMap, categories, helpers, includeExcluded: opts.includeExcluded })
  } catch (err) {
    fail(String((err && err.message) || err))
  }
  const { products, stats } = result
  for (const [key, n] of Object.entries(jsonlWarnings)) bump(stats.warnings, key, n)
  stats.warnings = sortedObject(stats.warnings)

  // isti redosled kao u CSV-u, podeljeno na delove
  mkdirSync(opts.out, { recursive: true })
  let removed = 0
  for (const n of readdirSync(opts.out)) {
    if (/^catalog_\d{3,}\.sql$/.test(n)) {
      unlinkSync(join(opts.out, n))
      removed += 1
    }
  }
  const count = Math.ceil(products.length / opts.chunk)
  const width = Math.max(3, String(count).length)
  const files = []
  for (let i = 0; i < count; i++) {
    const chunk = products.slice(i * opts.chunk, (i + 1) * opts.chunk)
    const name = `catalog_${String(i + 1).padStart(width, '0')}.sql`
    writeFileSync(join(opts.out, name), chunkSql(chunk, i + 1, count), 'utf8')
    files.push(name)
  }

  const skippedTotal = Object.values(stats.skipped).reduce((a, b) => a + b, 0)
  const summary = {
    generatedAt: new Date().toISOString(),
    helpers: helpers.source,
    chunk: opts.chunk,
    includeExcluded: opts.includeExcluded,
    jsonlFiles: cleanFiles.length,
    classifiedRows: cleanMap.size,
    skippedTotal,
    counts: stats,
    files,
    removedOldFiles: removed,
  }
  writeFileSync(join(opts.out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  printSummary(summary, opts.out)
  if (!products.length) process.exitCode = 2
}

const invokedDirectly = (() => {
  try {
    const self = fileURLToPath(import.meta.url)
    const argv1 = process.argv[1] ? resolve(process.argv[1]) : ''
    return process.platform === 'win32' ? self.toLowerCase() === argv1.toLowerCase() : self === argv1
  } catch {
    return false
  }
})()

if (invokedDirectly) {
  main().catch((err) => fail(String((err && err.message) || err)))
}
