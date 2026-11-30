#!/usr/bin/env node
// Probni katalog i podešavanja prodavnice SAMO za automatske testove (tests/e2e.sh).
//
// Upisuje očigledno lažne artikle ("Test …", šifre "E2E-…") iz
// scripts/shop/fixtures/e2e-products.json i podešava prodavnicu (otvorena, dostava 390 RSD,
// besplatna dostava od 5000 RSD). Odbija rad osim ako je E2E_ALLOW_SEED=1, baza je na
// localhost / 127.0.0.1 / ::1, označena kao probna (comment on database … is 'una-e2e', postavlja
// tests/e2e.sh) i u njoj nema nijednog artikla koji nije probni — poslednja dva štite i od SSH
// tunela ka pravoj (i još praznoj) bazi koji bi izgledao kao localhost.
// Ponovno pokretanje je bezbedno: artikli se usklađuju po šifri, probni artikli kojih više
// nema u fixture-u se isključuju. Ispisuje samo brojeve — nikad URL baze ni lozinku.

import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { CATEGORIES_SQL, ROOT, loadSearchHelpers, parseCategoriesSql } from './catalog-import.mjs'
import { isLocalDatabase, loadPostgres, makeRedactor, sslOption, waitForDatabase } from './migrate.mjs'

export { isLocalDatabase }

export const DEFAULT_FIXTURE = join(ROOT, 'scripts', 'shop', 'fixtures', 'e2e-products.json')
export const SKU_RE = /^E2E-[A-Z0-9-]{1,36}$/
const SLUG_RE = /^[a-z0-9-]{2,120}$/
const TEMP_SLUG_PREFIX = 'e2e-tmp-'
// tests/e2e.sh označava probnu bazu: comment on database … is 'una-e2e'
export const E2E_DB_MARKER = 'una-e2e'
const UNITS = ['kom', 'kg']
const STOCK = ['na_stanju', 'malo', 'nema']
const PRICE_MAX = 1000000
const DELIVERY_FEE_MAX = 100000
const QTY_MAX = 1000
const INT_MAX = 2147483647
const MAX_PRODUCTS = 500
const DESCRIPTION_DEFAULT = 'Probni artikal za automatske testove. Nije u prodaji.'
const DEFAULT_QTY = {
  kom: { qtyStep: 1, minQty: 1, maxPerOrder: 20 },
  kg: { qtyStep: 0.1, minQty: 0.1, maxPerOrder: 5 },
}
const PRODUCT_KEYS = new Set([
  'sku',
  'slug',
  'name',
  'brand',
  'category',
  'description',
  'price',
  'compareAtPrice',
  'unit',
  'qtyStep',
  'minQty',
  'maxPerOrder',
  'active',
  'featured',
  'pickupOnly',
  'stockStatus',
  'tags',
  'popularity',
])
const SETTINGS_KEYS = new Set([
  'storeOpen',
  'closedMessage',
  'minOrder',
  'courierEnabled',
  'pickupEnabled',
  'deliveryFee',
  'freeDeliveryOver',
])

const HELP = `Probni katalog prodavnice za automatske testove — NIKAD na pravoj bazi.

Upotreba:
  E2E_ALLOW_SEED=1 node scripts/shop/seed-fake.mjs [--url <postgres-url>] [--fixture <json>] [--wait <s>]
  node scripts/shop/seed-fake.mjs --dry-run      provera fixture-a bez baze

Baza: --url, inače ADMIN_DATABASE_URL, inače DATABASE_URL (vlasnik šeme shop).
Uslovi za upis: E2E_ALLOW_SEED=1, host baze localhost / 127.0.0.1 / ::1 i nijedan
artikal u bazi sa šifrom koja ne počinje sa "E2E-".
DATABASE_SSL=disable (ili ?sslmode=disable u URL-u) isključuje TLS za lokalni kontejner.

Opcije:
  --fixture <fajl>  JSON sa artiklima i podešavanjima
                    (podrazumevano scripts/shop/fixtures/e2e-products.json)
  --wait <s>        čeka do s sekundi da baza postane dostupna (podrazumevano 0)
  --dry-run         samo proverava fixture i računa slugove (kategorije iz 0002)
  --help            ova poruka`

let activeRedact = (message) => String(message || '')

function fail(message, code = 1) {
  process.stderr.write(`seed-fake: ${activeRedact(message)}\n`)
  process.exit(code)
}

function refusal(message) {
  const err = new Error(message)
  err.refusal = true
  return err
}

function parseArgs(argv) {
  const opts = { url: null, fixture: DEFAULT_FIXTURE, wait: 0, dryRun: false, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const value = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) fail(`opcija ${arg} traži vrednost`)
      i += 1
      return v
    }
    if (arg === '--url') opts.url = value()
    else if (arg === '--fixture') opts.fixture = resolve(value())
    else if (arg === '--wait') {
      const n = Number(value())
      if (!Number.isInteger(n) || n < 0 || n > 600) fail('--wait mora biti ceo broj od 0 do 600')
      opts.wait = n
    } else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else {
      // vrednost se ne ispisuje: mogla bi biti URL baze sa lozinkom
      const shown = /^--[a-z-]{1,30}$/.test(arg) ? arg : '(vrednost sakrivena)'
      fail(`nepoznata opcija ${shown} — pogledajte --help`)
    }
  }
  return opts
}

function isNumber(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Iznos sa najviše dve decimale (para). */
function isCents(v) {
  return isNumber(v) && Math.abs(Math.round(v * 100) - v * 100) < 1e-6
}

function round2(v) {
  return Math.round(v * 100) / 100
}

/** Literal niza za ::text[] — oznake i šifre su već proverene (bez zareza, navodnika i razmaka). */
export function textArrayLiteral(values) {
  return `{${values.join(',')}}`
}

/**
 * Proverava i dopunjuje artikle iz fixture-a.
 * categories: Map slug → { id, name } (id je null u --dry-run režimu).
 * Vraća { products, problems } — upis se radi samo kad je problems prazan.
 */
export function prepareProducts(data, { categories, helpers }) {
  const problems = []
  const products = []
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { products, problems: ['fixture mora biti JSON objekat'] }
  }
  const list = Array.isArray(data.products) ? data.products : null
  if (!list || list.length === 0) problems.push('fixture nema neprazan niz "products"')
  else if (list.length > MAX_PRODUCTS) problems.push(`previše artikala (najviše ${MAX_PRODUCTS})`)
  const knownTags = new Set(helpers.PRODUCT_TAGS)
  const skus = new Set()
  const slugs = new Set()

  ;(list || []).forEach((raw, index) => {
    const label = raw && typeof raw === 'object' && typeof raw.sku === 'string' ? ` (${raw.sku})` : ''
    const bad = (message) => problems.push(`products[${index}]${label}: ${message}`)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      bad('nije objekat')
      return
    }
    for (const key of Object.keys(raw)) {
      if (!PRODUCT_KEYS.has(key)) bad(`nepoznato polje "${key}"`)
    }

    const sku = raw.sku
    if (typeof sku !== 'string' || !SKU_RE.test(sku)) bad('šifra mora biti oblika "E2E-…" (A–Z, 0–9, crtica)')
    else if (skus.has(sku)) bad('šifra se ponavlja')
    else skus.add(sku)

    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    if (name.length < 2 || name.length > 160) bad('naziv mora imati 2–160 znakova')
    else if (!name.startsWith('Test ')) bad('naziv mora počinjati sa "Test " (očigledno probni artikal)')

    const category = typeof raw.category === 'string' ? categories.get(raw.category) : undefined
    if (!category) bad('nepoznata kategorija (slug iz db/migrations/0002)')

    const unit = raw.unit === undefined ? 'kom' : raw.unit
    if (!UNITS.includes(unit)) bad('jedinica mora biti "kom" ili "kg"')
    const defaults = DEFAULT_QTY[unit] || DEFAULT_QTY.kom

    const price = raw.price
    if (!isCents(price) || price <= 0 || price > PRICE_MAX) bad(`cena mora biti 0,01–${PRICE_MAX} sa najviše dve decimale`)

    const compareAtPrice = raw.compareAtPrice === undefined ? null : raw.compareAtPrice
    if (compareAtPrice !== null) {
      if (!isCents(compareAtPrice) || compareAtPrice > PRICE_MAX) bad('stara cena mora biti iznos sa najviše dve decimale')
      else if (isNumber(price) && compareAtPrice <= price) bad('stara cena mora biti veća od cene')
    }

    const qty = {}
    for (const key of ['qtyStep', 'minQty', 'maxPerOrder']) {
      const v = raw[key] === undefined ? defaults[key] : raw[key]
      if (!isNumber(v) || v <= 0 || v > QTY_MAX) bad(`${key} mora biti broj veći od 0 i najviše ${QTY_MAX}`)
      else if (unit === 'kom' && !Number.isInteger(v)) bad(`${key} mora biti ceo broj za artikle na komad`)
      else if (unit === 'kg' && !isCents(v)) bad(`${key} mora biti umnožak 0,01 kg`)
      qty[key] = isNumber(v) ? round2(v) : v
    }
    if (isNumber(qty.minQty) && isNumber(qty.maxPerOrder) && qty.maxPerOrder < qty.minQty) {
      bad('maxPerOrder mora biti najmanje minQty')
    }

    const flags = {}
    for (const [key, fallback] of [['active', true], ['featured', false], ['pickupOnly', false]]) {
      const v = raw[key] === undefined ? fallback : raw[key]
      if (typeof v !== 'boolean') bad(`${key} mora biti true ili false`)
      flags[key] = v === true
    }

    const stockStatus = raw.stockStatus === undefined ? 'na_stanju' : raw.stockStatus
    if (!STOCK.includes(stockStatus)) bad(`stockStatus mora biti jedno od: ${STOCK.join(', ')}`)

    const tags = raw.tags === undefined ? [] : raw.tags
    if (!Array.isArray(tags)) bad('tags mora biti niz')
    else {
      const seen = new Set()
      for (const tag of tags) {
        if (typeof tag !== 'string' || !knownTags.has(tag)) bad(`nepoznata oznaka "${String(tag)}"`)
        else if (seen.has(tag)) bad(`oznaka "${tag}" se ponavlja`)
        seen.add(tag)
      }
    }

    const popularity = raw.popularity === undefined ? Math.max(1, 100 - index) : raw.popularity
    if (!Number.isInteger(popularity) || popularity < 0 || popularity > INT_MAX) bad('popularity mora biti ceo broj ≥ 0')

    const brand = raw.brand === undefined || raw.brand === null ? null : raw.brand
    if (brand !== null && (typeof brand !== 'string' || brand.trim().length < 1 || brand.length > 80)) {
      bad('brend mora imati 1–80 znakova')
    }

    const description = raw.description === undefined ? DESCRIPTION_DEFAULT : raw.description
    if (description !== null && (typeof description !== 'string' || description.length > 4000)) {
      bad('opis može imati najviše 4000 znakova')
    }

    let slug = raw.slug === undefined ? (name ? helpers.slugify(name) : '') : raw.slug
    if (typeof slug !== 'string' || !SLUG_RE.test(slug)) {
      bad('slug mora odgovarati ^[a-z0-9-]{2,120}$')
      slug = ''
    } else if (slug.startsWith(TEMP_SLUG_PREFIX)) bad(`slug ne sme počinjati sa "${TEMP_SLUG_PREFIX}"`)
    else if (slugs.has(slug)) bad(`slug "${slug}" se ponavlja`)
    else slugs.add(slug)

    const cleanTags = Array.isArray(tags) ? tags.filter((t) => knownTags.has(t)) : []
    products.push({
      sku,
      slug,
      name,
      brand: brand === null ? null : brand.trim(),
      categorySlug: raw.category,
      categoryId: category ? category.id : null,
      categoryName: category ? category.name : null,
      description,
      price: isNumber(price) ? round2(price) : price,
      compareAtPrice: isNumber(compareAtPrice) ? round2(compareAtPrice) : compareAtPrice,
      unit,
      qtyStep: qty.qtyStep,
      minQty: qty.minQty,
      maxPerOrder: qty.maxPerOrder,
      active: flags.active,
      featured: flags.featured,
      pickupOnly: flags.pickupOnly,
      stockStatus,
      tags: cleanTags,
      popularity,
      searchText: name
        ? helpers.buildSearchText({
            name,
            brand,
            posName: null,
            category: category ? category.name : null,
            sku,
            barcode: null,
            tags: cleanTags.map((t) => helpers.TAG_LABELS[t]),
          })
        : '',
    })
  })

  if (products.length > 0 && !products.some((p) => p.active && p.stockStatus !== 'nema' && !p.pickupOnly)) {
    problems.push('nijedan artikal nije aktivan, na stanju i dostupan za dostavu — testovi ne bi mogli da poruče')
  }
  return { products, problems }
}

/** Podešavanja prodavnice iz fixture-a; nenavedeno = otvorena, kurir i preuzimanje, 390 / 5000 RSD. */
export function prepareSettings(raw) {
  const problems = []
  const s = raw === undefined || raw === null ? {} : raw
  if (typeof s !== 'object' || Array.isArray(s)) return { settings: null, problems: ['settings mora biti objekat'] }
  for (const key of Object.keys(s)) {
    if (!SETTINGS_KEYS.has(key)) problems.push(`settings: nepoznato polje "${key}"`)
  }
  const pick = (key, fallback) => (s[key] === undefined ? fallback : s[key])
  const settings = {
    storeOpen: pick('storeOpen', true),
    closedMessage: pick('closedMessage', null),
    minOrder: pick('minOrder', 0),
    courierEnabled: pick('courierEnabled', true),
    pickupEnabled: pick('pickupEnabled', true),
    deliveryFee: pick('deliveryFee', 390),
    freeDeliveryOver: pick('freeDeliveryOver', 5000),
  }
  for (const key of ['storeOpen', 'courierEnabled', 'pickupEnabled']) {
    if (typeof settings[key] !== 'boolean') problems.push(`settings.${key} mora biti true ili false`)
  }
  if (settings.closedMessage !== null && (typeof settings.closedMessage !== 'string' || settings.closedMessage.length > 300)) {
    problems.push('settings.closedMessage mora biti null ili tekst do 300 znakova')
  }
  if (!isCents(settings.minOrder) || settings.minOrder < 0 || settings.minOrder > PRICE_MAX) {
    problems.push('settings.minOrder mora biti iznos ≥ 0')
  }
  if (settings.deliveryFee !== null && (!isCents(settings.deliveryFee) || settings.deliveryFee < 0 || settings.deliveryFee > DELIVERY_FEE_MAX)) {
    problems.push(`settings.deliveryFee mora biti null ili iznos 0–${DELIVERY_FEE_MAX}`)
  }
  if (
    settings.freeDeliveryOver !== null &&
    (!isCents(settings.freeDeliveryOver) || settings.freeDeliveryOver < 0 || settings.freeDeliveryOver > PRICE_MAX)
  ) {
    problems.push('settings.freeDeliveryOver mora biti null ili iznos ≥ 0')
  }
  if (!settings.courierEnabled && !settings.pickupEnabled) problems.push('settings: bar jedan način isporuke mora biti uključen')
  return { settings, problems }
}

export function summarize(products) {
  const c = { total: products.length, active: 0, inactive: 0, kg: 0, pickupOnly: 0, nema: 0, malo: 0, featured: 0, onSale: 0 }
  const categories = new Set()
  for (const p of products) {
    if (p.active) c.active += 1
    else c.inactive += 1
    if (p.unit === 'kg') c.kg += 1
    if (p.pickupOnly) c.pickupOnly += 1
    if (p.stockStatus === 'nema') c.nema += 1
    if (p.stockStatus === 'malo') c.malo += 1
    if (p.featured) c.featured += 1
    if (p.compareAtPrice !== null) c.onSale += 1
    categories.add(p.categorySlug)
  }
  c.categories = categories.size
  return c
}

function describeProducts(c) {
  return (
    `Probni katalog: ${c.total} artikala u ${c.categories} kategorija — aktivnih ${c.active}, neaktivnih ${c.inactive}, ` +
    `na meru (kg) ${c.kg}, samo preuzimanje ${c.pickupOnly}, nema na stanju ${c.nema}, još malo ${c.malo}, ` +
    `izdvojenih ${c.featured}, na akciji ${c.onSale}.`
  )
}

function describeSettings(s) {
  const amount = (v) => (v === null ? 'nije postavljeno' : `${v} RSD`)
  const methods = [s.courierEnabled ? 'kurir' : null, s.pickupEnabled ? 'preuzimanje' : null].filter(Boolean).join(' i ')
  return (
    `Podešavanja: prodavnica ${s.storeOpen ? 'otvorena' : 'zatvorena'}, načini: ${methods}, ` +
    `dostava ${amount(s.deliveryFee)}, besplatna dostava od ${amount(s.freeDeliveryOver)}, ` +
    `minimalna porudžbina ${s.minOrder} RSD.`
  )
}

function readFixture(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
  } catch (err) {
    fail(`fixture se ne može pročitati: ${(err && err.message) || err}`)
  }
  return null
}

function reportProblems(problems) {
  const shown = problems.slice(0, 30).map((p) => `  - ${p}`)
  if (problems.length > shown.length) shown.push(`  … i još ${problems.length - shown.length}`)
  fail(`fixture nije ispravan (${problems.length}):\n${shown.join('\n')}`)
}

async function seed(sql, products, settings) {
  return sql.begin(async (tx) => {
    // privremeni slugovi sprečavaju sudar kad fixture zameni slugove između dva probna artikla
    await tx`update shop.products set slug = ${TEMP_SLUG_PREFIX} || id::text where sku like 'E2E-%'`
    let inserted = 0
    let updated = 0
    for (const p of products) {
      const [row] = await tx`
        insert into shop.products (
          sku, slug, name, pos_name, brand, barcode, category_id, description, price, compare_at_price,
          unit, qty_step, min_qty, max_per_order, active, featured, pickup_only, stock_status, tags,
          popularity, search_text
        ) values (
          ${p.sku}, ${p.slug}, ${p.name}, null, ${p.brand}, null, ${p.categoryId}, ${p.description},
          ${p.price}, ${p.compareAtPrice}, ${p.unit}, ${p.qtyStep}, ${p.minQty}, ${p.maxPerOrder},
          ${p.active}, ${p.featured}, ${p.pickupOnly}, ${p.stockStatus}, ${textArrayLiteral(p.tags)}::text[],
          ${p.popularity}, ${p.searchText}
        )
        on conflict (sku) do update set
          slug = excluded.slug,
          name = excluded.name,
          pos_name = excluded.pos_name,
          brand = excluded.brand,
          barcode = excluded.barcode,
          category_id = excluded.category_id,
          description = excluded.description,
          price = excluded.price,
          compare_at_price = excluded.compare_at_price,
          unit = excluded.unit,
          qty_step = excluded.qty_step,
          min_qty = excluded.min_qty,
          max_per_order = excluded.max_per_order,
          active = excluded.active,
          featured = excluded.featured,
          pickup_only = excluded.pickup_only,
          stock_status = excluded.stock_status,
          tags = excluded.tags,
          popularity = excluded.popularity,
          search_text = excluded.search_text,
          updated_at = now()
        returning (xmax = 0) as inserted
      `
      if (row && row.inserted) inserted += 1
      else updated += 1
    }
    const stale = await tx`
      update shop.products
      set active = false, featured = false, updated_at = now()
      where sku like 'E2E-%'
        and not (sku = any(${textArrayLiteral(products.map((p) => p.sku))}::text[]))
        and active
      returning id
    `
    await tx`insert into shop.settings (id) values (true) on conflict (id) do nothing`
    await tx`
      update shop.settings
      set
        store_open = ${settings.storeOpen},
        closed_message = ${settings.closedMessage},
        min_order = ${settings.minOrder},
        courier_enabled = ${settings.courierEnabled},
        pickup_enabled = ${settings.pickupEnabled},
        delivery_fee = ${settings.deliveryFee},
        free_delivery_over = ${settings.freeDeliveryOver},
        updated_at = now()
      where id = true
    `
    return { inserted, updated, deactivated: stale.length }
  })
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write(`${HELP}\n`)
    return
  }

  const data = readFixture(opts.fixture)
  const helpers = await loadSearchHelpers()
  const preparedSettings = prepareSettings(data && typeof data === 'object' ? data.settings : undefined)

  if (opts.dryRun) {
    const categories = new Map()
    for (const c of parseCategoriesSql(readFileSync(CATEGORIES_SQL, 'utf8')).values()) {
      categories.set(c.slug, { id: null, name: c.name })
    }
    const prepared = prepareProducts(data, { categories, helpers })
    const problems = prepared.problems.concat(preparedSettings.problems)
    if (problems.length) reportProblems(problems)
    process.stdout.write(`${describeProducts(summarize(prepared.products))}\n`)
    process.stdout.write(`${describeSettings(preparedSettings.settings)}\n`)
    process.stdout.write(`Pretraga/slug: ${helpers.source}. Provera bez baze — ništa nije upisano.\n`)
    return
  }

  if (process.env.E2E_ALLOW_SEED !== '1') {
    fail('odbijeno: postavite E2E_ALLOW_SEED=1 — skripta upisuje probne podatke i služi samo za automatske testove', 2)
  }
  const url = opts.url || process.env.ADMIN_DATABASE_URL || process.env.DATABASE_URL
  if (!url) fail('nedostaje adresa baze: --url, ADMIN_DATABASE_URL ili DATABASE_URL', 2)
  activeRedact = makeRedactor(url)
  if (!isLocalDatabase(url)) {
    fail('odbijeno: baza mora biti lokalna (postgres://…@localhost, 127.0.0.1 ili [::1])', 2)
  }

  const postgres = await loadPostgres()
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: sslOption(url),
    connect_timeout: 10,
    idle_timeout: 5,
    onnotice: () => {},
  })
  try {
    if (opts.wait > 0) await waitForDatabase(sql, opts.wait, activeRedact)
    const [schema] = await sql`
      select to_regclass('shop.products') is not null as products,
             to_regclass('shop.categories') is not null as categories,
             to_regclass('shop.settings') is not null as settings
    `
    if (!schema.products || !schema.categories || !schema.settings) {
      throw new Error('šema prodavnice ne postoji — prvo pokrenite scripts/shop/migrate.mjs')
    }
    const [{ marker }] = await sql`
      select coalesce(shobj_description(d.oid, 'pg_database'), '') as marker
      from pg_database d where d.datname = current_database()
    `
    if (marker !== E2E_DB_MARKER) {
      throw refusal(
        `odbijeno: baza nije označena kao probna (comment on database … is '${E2E_DB_MARKER}') — seed-fake radi samo na bazi iz tests/e2e.sh`,
      )
    }
    const [{ n: foreign }] = await sql`select count(*)::int as n from shop.products where sku not like 'E2E-%'`
    if (foreign > 0) {
      throw refusal(`odbijeno: baza već sadrži ${foreign} artikala koji nisu probni — seed-fake radi samo na probnoj bazi`)
    }
    const rows = await sql`select id, slug, name from shop.categories`
    const categories = new Map(rows.map((r) => [r.slug, { id: r.id, name: r.name }]))
    const prepared = prepareProducts(data, { categories, helpers })
    const problems = prepared.problems.concat(preparedSettings.problems)
    if (problems.length) reportProblems(problems)

    const result = await seed(sql, prepared.products, preparedSettings.settings)
    process.stdout.write(`${describeProducts(summarize(prepared.products))}\n`)
    process.stdout.write(
      `Upisano: novih ${result.inserted}, ažuriranih ${result.updated}, isključenih zastarelih probnih ${result.deactivated}.\n`,
    )
    process.stdout.write(`${describeSettings(preparedSettings.settings)}\n`)
    process.stdout.write(`Pretraga/slug: ${helpers.source}.\n`)
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {})
  }
}

const invokedDirectly = (() => {
  if (!process.argv[1]) return false
  const self = import.meta.url
  const invoked = pathToFileURL(resolve(process.argv[1])).href
  return process.platform === 'win32' ? self.toLowerCase() === invoked.toLowerCase() : self === invoked
})()

if (invokedDirectly) {
  main().catch((err) => {
    const detail = err && err.detail ? ` (${err.detail})` : ''
    process.stderr.write(`seed-fake: ${activeRedact(`${(err && err.message) || err}${detail}`)}\n`)
    process.exit(err && err.refusal ? 2 : 1)
  })
}
