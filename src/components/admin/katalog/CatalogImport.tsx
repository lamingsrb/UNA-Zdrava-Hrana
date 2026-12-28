'use client'

// Katalog dobavljača: 1) spisak artikala kojima nedostaju podaci, za slanje dobavljaču; 2) uvoz tabele i
// fotografija koje je vratio. Tabela se čita u pregledaču, a poklapa se samo po barkodu. Ništa se ne
// upisuje dok vlasnik ne pritisne dugme, a cene se iz kataloga nikad ne uzimaju.
import { Check, Copy, Download, FileSpreadsheet, ImagePlus, Loader2, X } from 'lucide-react'
import { useMemo, useState, type ChangeEvent } from 'react'
import { ADMIN, AdminPageHeader, Button, Chip, Field, Select, TextInput, Toggle, buttonClasses, useToast } from '@/components/admin/ui'
import { apiPost, apiUpload, errorMessage } from '@/lib/shop/api-client'
import { formatNumber, plural } from '@/lib/shop/format'
import { SpreadsheetError, readSpreadsheet } from '@/lib/shop/spreadsheet'
import {
  CATALOG_FIELDS,
  FIELD_LABELS,
  eanFromFileName,
  parseNet,
  readCatalog,
  type CatalogField,
  type CatalogItem,
  type CatalogMatch,
  type CatalogTable,
} from '@/lib/shop/supplier-catalog'
import { photoFormData } from './image-resize'
import { PRODUCTS_API, PRODUCTS_PATH, productImageApiPath, type ProductImageResult } from './shared'

const API = `${PRODUCTS_API}/uvoz`
const BATCH = 100
const PREVIEW = 60

const REQUEST_TEXT = `Poštovani,

vaše proizvode prodajemo u prodavnici UNA Zdrava Hrana u Kragujevcu i na sajtu prodavnica.unazdravahrana.com. Želimo da kupci tamo vide tačne podatke i fotografije, pa vas molimo za katalog koji možemo da povežemo sa sajtom.

U prilogu je spisak vaših artikala koje držimo. Molimo vas da dopunite opis, sastojke, alergene, neto količinu, proizvođača, zemlju porekla i uslove čuvanja. Ako već imate svoj katalog u Excel-u sa barkodovima, pošaljite nam njega, ne morate ništa da prepisujete.

Potrebne su nam i fotografije proizvoda, najmanje 1000 × 1000 piksela, sa barkodom u nazivu fajla, na primer 8600123456789.jpg.

Molimo vas i da potvrdite da fotografije i opise smemo da objavimo na svom sajtu i društvenim mrežama.

Hvala,
UNA Zdrava Hrana, Kragujevac`

const fileButton = buttonClasses('secondary', 'md', 'min-h-12 w-full cursor-pointer focus-within:ring-2 focus-within:ring-leaf-600')

interface Loaded {
  name: string
  table: CatalogTable
}

/** Barkod fotografije: iz naziva fajla ili iz kolone „Fotografija" u tabeli. */
function photoEan(photo: File, table: CatalogTable | null): string | null {
  const fromName = eanFromFileName(photo.name)
  if (fromName || !table) return fromName
  const wanted = photo.name.toLowerCase()
  const row = table.rows.filter((r) => r.ean && r.image && r.image.toLowerCase().split(/[\\/]/).slice(-1)[0].split('?')[0] === wanted)[0]
  return row ? row.ean : null
}

interface Outcome {
  products: number
  photos: number
  failed: string[]
}

export function CatalogImport({ brands }: { brands: { brand: string; missing: number }[] }) {
  const toast = useToast()
  const [brand, setBrand] = useState('')
  const [copied, setCopied] = useState(false)
  const [file, setFile] = useState<Loaded | null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [matches, setMatches] = useState<CatalogMatch[]>([])
  const [source, setSource] = useState('')
  const [skip, setSkip] = useState<Partial<Record<CatalogField | 'photo', true>>>({})
  const [overwrite, setOverwrite] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const plan = useMemo(() => {
    const byEan: Record<string, CatalogMatch[]> = {}
    matches.forEach((m) => (byEan[m.ean] = (byEan[m.ean] || []).concat(m)))
    const available: Partial<Record<CatalogField | 'photo', number>> = {}
    const count = (key: CatalogField | 'photo') => (available[key] = (available[key] || 0) + 1)
    const items: Record<number, { match: CatalogMatch; values: CatalogItem['values']; photo: File | null }> = {}
    const entry = (match: CatalogMatch) => (items[match.productId] = items[match.productId] || { match, values: {}, photo: null })
    let unknown = 0
    let withoutEan = 0
    if (file) {
      file.table.rows.forEach((row) => {
        if (!row.ean) {
          withoutEan++
          return
        }
        const found = byEan[row.ean]
        if (!found) {
          unknown++
          return
        }
        found.forEach((match) => {
          CATALOG_FIELDS.forEach((field) => {
            const raw = row.values[field]
            if (!raw || (!overwrite && match.filled.indexOf(field) >= 0)) return
            const net = field === 'net' ? parseNet(raw, file.table.columns.net) : null
            const value = field === 'net' ? (net ? `${String(net.amount).replace('.', ',')} ${net.unit}` : '') : raw
            if (!value) return
            count(field)
            if (!skip[field]) entry(match).values[field] = value
          })
        })
      })
    }
    let namelessPhotos = 0
    photos.forEach((photo) => {
      const ean = photoEan(photo, file ? file.table : null)
      const found = ean ? byEan[ean] : undefined
      if (!found) {
        namelessPhotos++
        return
      }
      found.forEach((match) => {
        if (match.hasImage && !overwrite) return
        const already = items[match.productId] && items[match.productId].photo
        if (already) return
        count('photo')
        if (!skip.photo) entry(match).photo = photo
      })
    })
    const list = Object.keys(items)
      .map((id) => items[Number(id)])
      .filter((item) => item.photo || Object.keys(item.values).length)
    return { list, available, unknown, withoutEan, namelessPhotos }
  }, [file, photos, matches, skip, overwrite])

  async function match(table: CatalogTable | null, files: File[]) {
    const seen: Record<string, true> = {}
    if (table) table.rows.forEach((row) => row.ean && (seen[row.ean] = true))
    files.forEach((photo) => {
      const ean = photoEan(photo, table)
      if (ean) seen[ean] = true
    })
    const eans = Object.keys(seen)
    if (!eans.length) return setMatches([])
    const data = await apiPost<{ matches: CatalogMatch[] }>(API, { action: 'poklopi', eans })
    setMatches(data.matches)
  }

  async function read(work: () => Promise<void>) {
    setReading(true)
    setError(null)
    setOutcome(null)
    try {
      await work()
    } catch (err) {
      setError(err instanceof SpreadsheetError ? err.message : errorMessage(err, 'Fajl nije pročitan. Proverite ga i pokušajte ponovo.'))
    } finally {
      setReading(false)
    }
  }

  function onTable(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!picked) return
    void read(async () => {
      const table = readCatalog(await readSpreadsheet(picked))
      if (!table) throw new SpreadsheetError('U tabeli nema kolone sa barkodom (EAN). Bez njega artikli ne mogu pouzdano da se povežu.')
      await match(table, photos)
      setFile({ name: picked.name, table })
      if (!source) setSource(picked.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80))
    })
  }

  function onPhotos(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files ? Array.prototype.slice.call(event.target.files) as File[] : []
    event.target.value = ''
    if (!picked.length) return
    void read(async () => {
      const all = photos.concat(picked.filter((p) => !photos.some((q) => q.name === p.name && q.size === p.size)))
      await match(file ? file.table : null, all)
      setPhotos(all)
    })
  }

  async function apply() {
    const work = plan.list
    const texts = work.filter((item) => Object.keys(item.values).length)
    const pictures = work.filter((item) => item.photo)
    const total = texts.length + pictures.length
    if (!total || progress) return
    setProgress({ done: 0, total })
    setError(null)
    const result: Outcome = { products: 0, photos: 0, failed: [] }
    let done = 0
    try {
      for (let i = 0; i < texts.length; i += BATCH) {
        const part = texts.slice(i, i + BATCH)
        const saved = await apiPost<{ updated: number }>(API, {
          action: 'upisi',
          source: source.trim() || 'Dobavljač',
          overwrite,
          items: part.map((item): CatalogItem => ({ productId: item.match.productId, values: item.values })),
        })
        result.products += saved.updated
        done += part.length
        setProgress({ done, total })
      }
      for (let i = 0; i < pictures.length; i++) {
        const { photo, match: product } = pictures[i]
        try {
          await apiUpload<ProductImageResult>(productImageApiPath(product.productId), await photoFormData(photo as File))
          result.photos++
        } catch (err) {
          result.failed.push(`${product.name}: ${errorMessage(err, 'fotografija nije sačuvana')}`)
        }
        done++
        setProgress({ done, total })
      }
      setOutcome(result)
      setFile(null)
      setPhotos([])
      setMatches([])
      toast.success('Katalog je upisan')
    } catch (err) {
      setError(errorMessage(err, 'Upis je prekinut. Već upisani podaci su sačuvani; pokušajte ponovo.'))
      await match(file ? file.table : null, photos).catch(() => undefined)
    } finally {
      setProgress(null)
    }
  }

  const loaded = file !== null || photos.length > 0
  const options = (CATALOG_FIELDS as readonly (CatalogField | 'photo')[]).concat('photo').filter((key) => plan.available[key])
  const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div data-testid="admin-catalog-import" className={loaded ? 'pb-24 lg:pb-0' : ''}>
      <AdminPageHeader title="Katalog dobavljača" backHref={PRODUCTS_PATH} backLabel="Proizvodi" />

      {outcome ? (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-[24px] bg-leaf-100 p-4 text-forest-900">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-leaf-700" strokeWidth={3} aria-hidden="true" />
          <div className="min-w-0 text-[15px] leading-relaxed">
            <p className="font-bold">
              Dopunjeno {formatNumber(outcome.products)} {plural(outcome.products, 'artikal', 'artikla', 'artikala')}, dodato {formatNumber(outcome.photos)}{' '}
              {plural(outcome.photos, 'fotografija', 'fotografije', 'fotografija')}.
            </p>
            {outcome.products ? <p>Sastojke i alergene uporedite sa pakovanjem, pa na strani artikla potvrdite deklaraciju.</p> : null}
            {outcome.failed.slice(0, 5).map((line) => (
              <p key={line} className="font-semibold text-rose-700">
                {line}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
        <section aria-labelledby="trazite" className={`${ADMIN.card} p-4 sm:p-5`}>
          <h2 id="trazite" className={`text-lg ${ADMIN.title}`}>
            Tražite podatke
          </h2>
          <p className={`mt-1 text-[15px] leading-relaxed ${ADMIN.muted}`}>Spisak artikala bez fotografije, opisa ili sastojaka. Dobavljač ga dopuni i vrati.</p>
          <Field label="Za koji brend" htmlFor="uvoz-brend" className="mt-3">
            <Select id="uvoz-brend" value={brand} onChange={(event) => setBrand(event.target.value)}>
              <option value="">Svi artikli sa barkodom</option>
              {brands.map((b) => (
                <option key={b.brand} value={b.brand}>
                  {b.brand} ({b.missing})
                </option>
              ))}
            </Select>
          </Field>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <a href={`${API}${brand ? `?brend=${encodeURIComponent(brand)}` : ''}`} download className={buttonClasses('primary', 'md', 'min-h-12')}>
              <Download className="h-5 w-5" aria-hidden="true" />
              Preuzmi Excel
            </a>
            <Button
              variant="secondary"
              className="min-h-12"
              icon={copied ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
              onClick={() => {
                navigator.clipboard
                  .writeText(REQUEST_TEXT)
                  .then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 2500)
                  })
                  .catch(() => toast.error('Tekst nije kopiran', 'Pregledač nije dozvolio pristup.'))
              }}
            >
              {copied ? 'Kopirano' : 'Kopiraj poruku'}
            </Button>
          </div>
        </section>

        <section aria-labelledby="ubacite" className={`${ADMIN.card} p-4 sm:p-5`}>
          <h2 id="ubacite" className={`text-lg ${ADMIN.title}`}>
            Ubacite šta je poslao
          </h2>
          <p className={`mt-1 text-[15px] leading-relaxed ${ADMIN.muted}`}>Povezuje se po barkodu. Cene iz kataloga se ne koriste.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className={fileButton}>
              <input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={onTable} data-testid="catalog-file" />
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              Excel ili CSV
            </label>
            <label className={fileButton}>
              <input type="file" accept="image/*" multiple className="sr-only" onChange={onPhotos} data-testid="catalog-photos" />
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
              Fotografije
            </label>
          </div>
          {loaded || reading ? (
            <ul className="mt-3 flex flex-wrap gap-2" aria-live="polite">
              {reading ? (
                <li className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-forest-900/65">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Čitam…
                </li>
              ) : null}
              {file ? (
                <li>
                  <Picked label={`${file.name}, ${formatNumber(file.table.rows.length)} ${plural(file.table.rows.length, 'red', 'reda', 'redova')}`} onRemove={() => setFile(null)} />
                </li>
              ) : null}
              {photos.length ? (
                <li>
                  <Picked label={`${formatNumber(photos.length)} ${plural(photos.length, 'fotografija', 'fotografije', 'fotografija')}`} onRemove={() => setPhotos([])} />
                </li>
              ) : null}
            </ul>
          ) : (
            <p className={`mt-3 text-[13px] ${ADMIN.subtle}`}>Fotografija se prepoznaje po barkodu u nazivu, npr. 8600123456789.jpg.</p>
          )}
          {error ? (
            <p role="alert" className={`mt-3 ${ADMIN.error}`}>
              {error}
            </p>
          ) : null}
        </section>
      </div>

      {loaded && !reading ? (
        <section aria-labelledby="pregled" className={`${ADMIN.card} mt-3 p-4 sm:p-5 lg:mt-4`}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="pregled" className={`text-lg ${ADMIN.title}`} data-testid="catalog-summary">
              {plan.list.length
                ? `Za upis: ${formatNumber(plan.list.length)} ${plural(plan.list.length, 'artikal', 'artikla', 'artikala')}`
                : 'Nema ničeg novog za upis'}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {plan.unknown ? <Chip tone="gray">{formatNumber(plan.unknown)} nema u prodavnici</Chip> : null}
              {plan.withoutEan ? <Chip tone="honey">{formatNumber(plan.withoutEan)} bez ispravnog barkoda</Chip> : null}
              {plan.namelessPhotos ? <Chip tone="honey">{formatNumber(plan.namelessPhotos)} fotografija bez para</Chip> : null}
              {file && file.table.tooLong ? <Chip tone="honey">{formatNumber(file.table.tooLong)} predugačkih tekstova preskočeno</Chip> : null}
            </div>
          </div>

          {options.length ? (
            <div role="group" aria-label="Šta se upisuje" className="mt-3 flex flex-wrap gap-2">
              {options.map((key) => {
                const on = !skip[key]
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSkip((prev) => ({ ...prev, [key]: on ? true : undefined }))}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition ${ADMIN.focus} ${
                      on ? 'bg-forest-900 text-white' : 'bg-white text-forest-900/70 ring-1 ring-inset ring-forest-900/15'
                    }`}
                  >
                    {on ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : null}
                    {key === 'photo' ? 'Fotografije' : FIELD_LABELS[key]}
                    <span className="tabular-nums opacity-70">{formatNumber(plan.available[key] || 0)}</span>
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-6">
            <Field label="Dobavljač" htmlFor="uvoz-izvor" hint="Upisuje se u dnevnik, da se zna odakle su podaci.">
              <TextInput id="uvoz-izvor" value={source} maxLength={80} onChange={(event) => setSource(event.target.value)} />
            </Field>
            <Toggle
              checked={overwrite}
              onChange={setOverwrite}
              label="Zameni i postojeće podatke"
              description="Inače se dopunjuje samo ono što je prazno."
              className="lg:pt-6"
            />
          </div>

          {plan.list.length ? (
            <ul className="mt-4 divide-y divide-forest-900/[0.06]" data-testid="catalog-preview">
              {plan.list.slice(0, PREVIEW).map(({ match: product, values, photo }) => (
                <li key={product.productId} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                  <span className="min-w-0 text-[15px] font-semibold text-forest-900">{product.name}</span>
                  <span className="text-[13px] font-medium text-forest-900/60">
                    {CATALOG_FIELDS.filter((field) => values[field])
                      .map((field) => FIELD_LABELS[field].toLowerCase())
                      .concat(photo ? ['fotografija'] : [])
                      .join(', ')}
                  </span>
                </li>
              ))}
              {plan.list.length > PREVIEW ? <li className={`py-3 text-sm ${ADMIN.muted}`}>i još {formatNumber(plan.list.length - PREVIEW)}</li> : null}
            </ul>
          ) : null}
        </section>
      ) : null}

      {plan.list.length || progress ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-forest-900/[0.08] bg-white px-4 py-3 lg:sticky lg:bottom-4 lg:mt-4 lg:rounded-[24px] lg:border-0 lg:px-5 lg:shadow-lift lg:ring-1 lg:ring-forest-900/[0.07]">
          <div className="mx-auto flex max-w-xl items-center gap-4 lg:max-w-none lg:justify-end">
            {progress ? (
              <div className="flex min-h-12 w-full items-center gap-3" role="status">
                <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-forest-900/[0.08]">
                  <div className="h-full rounded-full bg-leaf-600 transition-[width] duration-300" style={{ width: `${pct}%` }} />
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-forest-900">
                  {formatNumber(progress.done)} od {formatNumber(progress.total)}
                </span>
              </div>
            ) : (
              <Button className="min-h-12 w-full lg:w-auto" onClick={() => void apply()} data-testid="catalog-apply">
                Upiši u prodavnicu ({formatNumber(plan.list.length)})
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Picked({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full bg-leaf-100 pl-3.5 text-sm font-semibold text-forest-900">
      <span className="min-w-0 truncate">{label}</span>
      <button type="button" onClick={onRemove} aria-label={`Ukloni: ${label}`} className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-forest-900/60 hover:text-forest-900 ${ADMIN.focus}`}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>
  )
}
