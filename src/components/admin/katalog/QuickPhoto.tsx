'use client'

// Fotografisanje redom: telefon u ruci, prolazak kroz police. Red čine aktivni proizvodi bez
// fotografije (najprodavaniji prvi, po izboru samo jedna kategorija). „Fotografiši" otvara kameru,
// slika se smanjuje u pregledaču, šalje i prikazuje, pa ekran sam prelazi na sledeći proizvod.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Camera, CheckCircle2, ChevronRight, Loader2, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ADMIN, AdminPageHeader, Button, EmptyState, Select, buttonClasses } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { apiGet, apiUpload, errorMessage, isAbortError, withQuery } from '@/lib/shop/api-client'
import { formatNumber } from '@/lib/shop/format'
import { productImageUrl } from '@/lib/shop/urls'
import { photoFormData } from './image-resize'
import {
  PRODUCTS_API,
  PRODUCTS_PATH,
  productEditPath,
  productImageApiPath,
  type AdminCategory,
  type AdminProductListItem,
  type AdminProductListResult,
  type ProductImageResult,
} from './shared'

const QUEUE_SIZE = 100
const ADVANCE_MS = 1300

type Phase = 'idle' | 'uploading' | 'saved'

export function QuickPhoto({ categories, initialCategory }: { categories: AdminCategory[]; initialCategory: number | null }) {
  const reduce = useReducedMotion()
  const [category, setCategory] = useState<number | null>(initialCategory)
  const [queue, setQueue] = useState<AdminProductListItem[] | null>(null)
  const [index, setIndex] = useState(0)
  const [total, setTotal] = useState<number | null>(null)
  const [done, setDone] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [savedImage, setSavedImage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const skippedRef = useRef<Record<number, true>>({})
  const fileRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef(0)
  /** redni broj izabrane kategorije: odgovor iz prethodne se zanemaruje */
  const runRef = useRef(0)

  const load = useCallback(
    async (cat: number | null, signal?: AbortSignal, resetTotal = false) => {
      setLoadError(null)
      try {
        const result = await apiGet<AdminProductListResult>(
          withQuery(PRODUCTS_API, {
            status: 'aktivni',
            foto: 'bez',
            sort: 'popularno',
            velicina: QUEUE_SIZE,
            kategorija: cat === null ? null : cat,
          }),
          signal,
        )
        const skipped = skippedRef.current
        const items = result.items.filter((p) => !p.imageId && !skipped[p.id])
        setQueue(items)
        setIndex(0)
        if (resetTotal) setTotal(result.total)
      } catch (err) {
        if (isAbortError(err)) return
        setLoadError(errorMessage(err, 'Lista proizvoda nije učitana.'))
        setQueue((current) => current || [])
      }
    },
    [],
  )

  useEffect(() => {
    // prelazak na sledeći proizvod zakazan u prethodnoj kategoriji više ne važi
    window.clearTimeout(timerRef.current)
    runRef.current += 1
    setPhase('idle')
    setSavedImage(null)
    const controller = new AbortController()
    skippedRef.current = {}
    setQueue(null)
    setDone(0)
    setTotal(null)
    void load(category, controller.signal, true)
    return () => controller.abort()
  }, [category, load])

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const current = queue && index < queue.length ? queue[index] : null
  const upNext = queue ? queue.slice(index + 1, index + 4) : []

  function advance() {
    window.clearTimeout(timerRef.current)
    setPhase('idle')
    setSavedImage(null)
    setError(null)
    if (queue && index + 1 < queue.length) {
      setIndex(index + 1)
    } else {
      // kraj ove strane reda — učitaj ponovo (urađeni više nisu „bez fotografije")
      setQueue(null)
      void load(category)
    }
  }

  function skip() {
    if (!current || phase === 'uploading') return
    skippedRef.current[current.id] = true
    advance()
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file || !current) return
    setError(null)
    setPhase('uploading')
    const run = runRef.current
    try {
      const form = await photoFormData(file)
      const result = await apiUpload<ProductImageResult>(productImageApiPath(current.id), form)
      // slika je sačuvana, ali je u međuvremenu izabrana druga kategorija: njen red se ne dira
      if (run !== runRef.current) return
      setSavedImage(result.imageId)
      setPhase('saved')
      setDone((n) => n + 1)
      timerRef.current = window.setTimeout(advance, reduce ? 600 : ADVANCE_MS)
    } catch (err) {
      if (run !== runRef.current) return
      setPhase('idle')
      setError(errorMessage(err, 'Fotografija nije sačuvana. Pokušajte ponovo.'))
    }
  }

  const goal = total === null ? null : Math.max(total, done)
  const pct = goal ? Math.min(100, Math.round((done / goal) * 100)) : 0

  return (
    <div data-testid="admin-quick-photo">
      <AdminPageHeader
        title="Fotografisanje"
        description={<span className="max-sm:hidden">Prođite kroz police: dodirnite „Fotografiši”, uslikajte proizvod i ekran sam prelazi na sledeći.</span>}
        backHref={PRODUCTS_PATH}
        backLabel="Proizvodi"
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 sm:items-center sm:gap-5">
            <Select
              id="qp-category"
              aria-label="Kategorija"
              value={category === null ? '' : String(category)}
              onChange={(e) => setCategory(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Sve kategorije</option>
              {categories
                .filter((c) => c.activeProductCount > 0)
                .map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
            </Select>
            <div className="flex items-center gap-3 px-1">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-forest-900/[0.07]">
                <motion.div
                  className="h-full rounded-full bg-leaf-600"
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={reduce ? { duration: 0 } : { duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-forest-900" aria-live="polite">
                {goal === null ? 'Brojim…' : `Urađeno ${formatNumber(done)} od ${formatNumber(goal)}`}
              </p>
            </div>
          </div>

          {loadError ? (
            <p role="alert" className="rounded-2xl bg-rose-100 px-4 py-3 text-sm text-rose-800">
              {loadError}{' '}
              <button type="button" className={ADMIN.link} onClick={() => void load(category, undefined, true)}>
                Pokušaj ponovo
              </button>
            </p>
          ) : null}

          {queue === null ? (
            <div className={`${ADMIN.card} flex min-h-[22rem] items-center justify-center p-6`} role="status">
              <Loader2 className="h-8 w-8 animate-spin text-leaf-700" aria-hidden="true" />
              <span className="sr-only">Učitavanje proizvoda bez fotografije…</span>
            </div>
          ) : !current ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
              title={done > 0 ? 'Svi iz reda su slikani' : 'Nema proizvoda bez fotografije'}
              description={
                Object.keys(skippedRef.current).length > 0
                  ? 'Preskočeni se vraćaju u red kad ponovo otvorite ovu stranu.'
                  : category !== null
                    ? 'U ovoj kategoriji svi aktivni proizvodi imaju fotografiju. Izaberite drugu kategoriju.'
                    : 'Svi aktivni proizvodi imaju fotografiju.'
              }
              action={
                <Link href={PRODUCTS_PATH} className={buttonClasses('primary', 'md')}>
                  Nazad na proizvode
                </Link>
              }
            />
          ) : (
            <>
              <AnimatePresence mode="wait" initial={false}>
                <motion.section
                  key={current.id}
                  aria-label={`Proizvod: ${current.name}`}
                  initial={reduce ? false : { opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
                  transition={{ duration: reduce ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className={`${ADMIN.card} overflow-hidden`}
                >
                  <div className="relative h-[clamp(9rem,27dvh,15rem)] w-full bg-forest-900/[0.035] sm:h-auto sm:aspect-[16/9]">
                    {savedImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={productImageUrl(savedImage, 'm')}
                        alt={`Nova fotografija: ${current.name}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ProductImage
                        imageId={null}
                        name={current.name}
                        unit={current.unit}
                        brand={current.brand}
                        tone={current.categoryTone}
                        icon={current.categoryIcon}
                        className="h-full w-full"
                      />
                    )}
                    {phase === 'uploading' ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/90" role="status">
                        <Loader2 className="h-10 w-10 animate-spin text-leaf-700" aria-hidden="true" />
                        <span className="text-sm font-semibold text-forest-900">Čuvam fotografiju…</span>
                      </div>
                    ) : null}
                    {phase === 'saved' ? (
                      <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-leaf-700 px-3 py-1.5 text-sm font-bold text-white" role="status">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Sačuvano
                      </div>
                    ) : null}
                  </div>

                  <div className="px-4 py-4 sm:p-6">
                    <h2 className={`${ADMIN.title} text-[22px] leading-tight sm:text-3xl`}>{current.name}</h2>
                    <p className={`mt-1.5 text-sm ${ADMIN.muted}`}>
                      {current.categoryName ? `${current.categoryName}, ` : ''}
                      šifra {current.sku}
                      {current.barcode ? `, barkod ${current.barcode}` : ''}
                    </p>
                    {error ? (
                      <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
                        {error}
                      </p>
                    ) : (
                      <p className={`mt-3 ${ADMIN.hint} ${done > 0 ? 'max-sm:hidden' : ''}`}>Slikajte ga spreda, na svetlu, da se naziv vidi.</p>
                    )}
                    <Link href={productEditPath(current.id)} className={`mt-3 inline-block text-sm ${ADMIN.link}`}>
                      Otvori proizvod
                    </Link>
                  </div>
                </motion.section>
              </AnimatePresence>

              <div className="sticky bottom-[calc(4.75rem_+_env(safe-area-inset-bottom))] z-20 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 lg:static">
                <input
                  ref={fileRef}
                  id="qp-file"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="peer sr-only"
                  onChange={(e) => void onFile(e)}
                  disabled={phase !== 'idle'}
                />
                <label
                  htmlFor="qp-file"
                  className={`${buttonClasses('primary', 'lg', 'min-h-[60px] w-full cursor-pointer text-lg shadow-lift peer-focus-visible:ring-2 peer-focus-visible:ring-leaf-600 peer-focus-visible:ring-offset-2')} ${
                    phase !== 'idle' ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <Camera className="h-6 w-6" aria-hidden="true" />
                  Fotografiši
                </label>
                <Button
                  variant="secondary"
                  size="lg"
                  className="min-h-[60px] !px-4 shadow-lift sm:!px-6"
                  onClick={phase === 'saved' ? advance : skip}
                  disabled={phase === 'uploading'}
                  iconRight={<ChevronRight className="h-5 w-5" aria-hidden="true" />}
                >
                  {phase === 'saved' ? 'Sledeći' : 'Preskoči'}
                </Button>
              </div>
            </>
          )}
        </div>

        <aside className={`${ADMIN.card} p-5 max-lg:hidden`} aria-label="Sledeći u redu">
          <h2 className="text-lg font-extrabold tracking-tight text-forest-900">Sledeći u redu</h2>
          {upNext.length === 0 ? (
            <p className={`mt-3 text-sm ${ADMIN.muted}`}>Ovo je poslednji.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {upNext.map((p, i) => (
                <li key={p.id} className={`${ADMIN.inset} flex items-center gap-3 px-3 py-2.5`}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-900/[0.06] text-xs font-bold text-forest-900">
                    {i + 1}
                  </span>
                  <span className="min-w-0 truncate text-sm text-forest-900">{p.name}</span>
                </li>
              ))}
            </ol>
          )}
          <p className={`mt-4 text-xs ${ADMIN.hint}`}>Redosled: najprodavaniji proizvodi prvi.</p>
        </aside>
      </div>
    </div>
  )
}
