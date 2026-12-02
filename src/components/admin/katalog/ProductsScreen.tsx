'use client'
// Lista proizvoda Kontrolne table: pretraga i filteri (čuvaju se u adresi stranice), izmena cene,
// stanja, aktivnosti i isticanja direktno u redu (prikazuje se odmah, vraća se ako čuvanje ne uspe),
// masovne izmene izabranih proizvoda i pregled spremnosti kataloga. Na telefonu je svaki red kartica.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Boxes,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  ImageOff,
  Layers,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Tags,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ADMIN,
  Button,
  EmptyState,
  IconButton,
  Modal,
  Pagination,
  SearchInput,
  SegmentedControl,
  Select,
  buttonClasses,
  iconButtonClasses,
  useConfirm,
  useDebouncedValue,
  useToast,
  type SegmentOption,
} from '@/components/admin/ui'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { apiGet, apiPatch, apiPost, errorMessage, isAbortError } from '@/lib/shop/api-client'
import { formatNumber, formatRsd, plural } from '@/lib/shop/format'
import type { StockStatus } from '@/lib/shop/types'
import { PriceCell } from './PriceCell'
import { ProductThumb } from './ProductThumb'
import { FeaturedStar, RowSwitch, SelectBox, StockSelect } from './RowControls'
import {
  ADMIN_SORTS,
  DEFAULT_PRODUCT_QUERY,
  NEW_PRODUCT_PATH,
  PRODUCTS_API,
  PRODUCTS_PATH,
  QUICK_PHOTO_PATH,
  STOCK_LABELS,
  STOCK_STATUSES,
  adminProductQueryString,
  adminTone,
  hasActiveFilters,
  productApiPath,
  productEditPath,
  withQueryString,
  type AdminCategory,
  type AdminPhotoFilter,
  type AdminProduct,
  type AdminProductListItem,
  type AdminProductListResult,
  type AdminProductQuery,
  type AdminStatusFilter,
  type BulkAction,
  type BulkResult,
} from './shared'
import { CountUp, EASE_OUT_EXPO, LoadingBar, ProgressRing, Reveal } from './widgets'

/* ---------------------------------------------------------------- pomoćne funkcije */

type RowField = 'price' | 'active' | 'featured' | 'stockStatus'
type RowPatch = Partial<Pick<AdminProductListItem, RowField>>
type BulkDialog = 'menu' | 'category' | 'stock' | null
type Preset = 'aktivni' | 'bez-foto' | 'bez-kategorije' | 'istaknuti'
type PresetFilters = Pick<AdminProductQuery, 'status' | 'photo' | 'category' | 'featured'>

const PRESETS: Record<Preset, PresetFilters> = {
  aktivni: { status: 'aktivni', photo: 'sve', category: null, featured: false },
  'bez-foto': { status: 'aktivni', photo: 'bez', category: null, featured: false },
  'bez-kategorije': { status: 'sve', photo: 'sve', category: 'bez', featured: false },
  istaknuti: { status: 'sve', photo: 'sve', category: null, featured: true },
}

const TILE_TONES = {
  leaf: { icon: 'bg-leaf-400/15 text-leaf-200 ring-leaf-400/30', pressed: 'bg-leaf-400/[0.12] ring-leaf-400/50' },
  honey: { icon: 'bg-honey-400/15 text-honey-200 ring-honey-400/30', pressed: 'bg-honey-400/[0.12] ring-honey-400/50' },
  sky: { icon: 'bg-sky-400/15 text-sky-200 ring-sky-400/30', pressed: 'bg-sky-400/[0.12] ring-sky-400/50' },
  violet: { icon: 'bg-violet-400/15 text-violet-200 ring-violet-400/30', pressed: 'bg-violet-400/[0.12] ring-violet-400/50' },
} as const

const STOCK_DOTS: Record<StockStatus, string> = {
  na_stanju: 'bg-leaf-400',
  malo: 'bg-honey-400',
  nema: 'bg-rose-400',
}

/** Ista normalizacija kao pri čitanju adrese (parseAdminProductQuery). */
function normalizeSearch(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 100)
}

function presetMatches(query: AdminProductQuery, preset: Preset): boolean {
  const p = PRESETS[preset]
  return (
    !query.q &&
    query.status === p.status &&
    query.photo === p.photo &&
    query.category === p.category &&
    query.featured === p.featured
  )
}

function productsWord(count: number): string {
  return plural(count, 'proizvod', 'proizvoda', 'proizvoda')
}

function fieldsOf(patch: RowPatch): RowField[] {
  const fields: RowField[] = []
  if (patch.price !== undefined) fields.push('price')
  if (patch.active !== undefined) fields.push('active')
  if (patch.featured !== undefined) fields.push('featured')
  if (patch.stockStatus !== undefined) fields.push('stockStatus')
  return fields
}

function pickFields(item: AdminProductListItem, fields: RowField[]): RowPatch {
  const out: RowPatch = {}
  if (fields.indexOf('price') >= 0) out.price = item.price
  if (fields.indexOf('active') >= 0) out.active = item.active
  if (fields.indexOf('featured') >= 0) out.featured = item.featured
  if (fields.indexOf('stockStatus') >= 0) out.stockStatus = item.stockStatus
  return out
}

function withFields(item: AdminProductListItem, values: RowPatch, fields: RowField[]): AdminProductListItem {
  const next: AdminProductListItem = { ...item }
  if (fields.indexOf('price') >= 0 && values.price !== undefined) next.price = values.price
  if (fields.indexOf('active') >= 0 && values.active !== undefined) next.active = values.active
  if (fields.indexOf('featured') >= 0 && values.featured !== undefined) next.featured = values.featured
  if (fields.indexOf('stockStatus') >= 0 && values.stockStatus !== undefined) next.stockStatus = values.stockStatus
  return next
}

function bulkTitle(action: BulkAction, count: number, categories: AdminCategory[]): string {
  const what = `${formatNumber(count)} ${productsWord(count)}`
  switch (action.action) {
    case 'activate':
      return `Aktivirano: ${what}`
    case 'deactivate':
      return `Deaktivirano: ${what}`
    case 'feature':
      return `Istaknuto: ${what}`
    case 'unfeature':
      return `Isticanje uklonjeno: ${what}`
    case 'category': {
      if (action.categoryId === null) return `Kategorija uklonjena: ${what}`
      const target = categories.filter((category) => category.id === action.categoryId)[0]
      return target ? `Premešteno u „${target.name}“: ${what}` : `Kategorija promenjena: ${what}`
    }
    case 'stock':
      return `Stanje „${STOCK_LABELS[action.stockStatus]}“: ${what}`
    default:
      return `Sačuvano: ${what}`
  }
}

/* ---------------------------------------------------------------- pločica pregleda */

interface StatTileProps {
  label: string
  value: number
  hint: string
  icon: ReactNode
  tone: { icon: string; pressed: string }
  pressed: boolean
  index: number
  onClick: () => void
}

function StatTile({ label, value, hint, icon, tone, pressed, index, onClick }: StatTileProps) {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.45, delay: 0.08 + index * 0.06, ease: EASE_OUT_EXPO }}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      className={`relative flex min-h-[8.5rem] flex-col rounded-3xl p-4 text-left ring-1 ring-inset transition-colors sm:p-5 ${ADMIN.focus} ${
        pressed ? tone.pressed : 'bg-forest-900/60 ring-cream-100/10 hover:bg-forest-900/80 hover:ring-cream-100/25'
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ring-1 ring-inset ${tone.icon}`}>{icon}</span>
        {pressed ? <CheckCircle2 className="h-5 w-5 text-cream-50/80" aria-hidden="true" /> : null}
      </span>
      <CountUp value={value} className="mt-auto block pt-3 font-display text-3xl leading-none text-cream-50" />
      <span className="mt-2 text-sm font-semibold text-cream-100">{label}</span>
      <span className="mt-0.5 text-xs text-cream-200/55">{hint}</span>
    </motion.button>
  )
}

/* ---------------------------------------------------------------- ekran */

export interface ProductsScreenProps {
  initial: AdminProductListResult
  initialQuery: AdminProductQuery
  categories: AdminCategory[]
}

export function ProductsScreen({ initial, initialQuery, categories }: ProductsScreenProps) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()

  const [query, setQuery] = useState<AdminProductQuery>(() => ({ ...initialQuery, page: initial.page }))
  const [searchDraft, setSearchDraft] = useState(initialQuery.q)
  const debouncedSearch = useDebouncedValue(normalizeSearch(searchDraft), 300)
  const [data, setData] = useState<AdminProductListResult>(initial)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkDialog, setBulkDialog] = useState<BulkDialog>(null)
  const [bulkCategory, setBulkCategory] = useState('')
  const [bulkStock, setBulkStock] = useState<StockStatus>('na_stanju')

  const queryKey = adminProductQueryString(query)
  const queryRef = useRef(query)
  queryRef.current = query
  const dataRef = useRef(data)
  dataRef.current = data
  const listRef = useRef<HTMLElement>(null)
  const firstRunRef = useRef(true)
  const skipFetchRef = useRef(false)
  const loadSeqRef = useRef(0)
  const versionsRef = useRef<Record<string, number>>({})
  const countsTimerRef = useRef<number | null>(null)
  const countsAbortRef = useRef<AbortController | null>(null)

  // Pretraga kreće posle kratke pauze u kucanju (Enter traži odmah).
  useEffect(() => {
    setQuery((prev) => (prev.q === debouncedSearch ? prev : { ...prev, q: debouncedSearch, page: 1 }))
  }, [debouncedSearch])

  // Izbor važi samo za trenutni prikaz liste.
  useEffect(() => {
    setSelected([])
  }, [queryKey])

  // Adresa stranice prati filtere; lista se učitava pri svakoj promeni (prvi prikaz stiže sa servera).
  useEffect(() => {
    const pageUrl = withQueryString(PRODUCTS_PATH, queryKey)
    try {
      if (window.location.pathname + window.location.search !== pageUrl) {
        window.history.replaceState(window.history.state, '', pageUrl)
      }
    } catch {
      // adresa ostaje ista; lista radi i bez toga
    }
    if (firstRunRef.current) {
      firstRunRef.current = false
      return
    }
    if (skipFetchRef.current) {
      skipFetchRef.current = false
      return
    }
    const controller = new AbortController()
    const seq = ++loadSeqRef.current
    setLoading(true)
    setLoadError(null)
    apiGet<AdminProductListResult>(withQueryString(PRODUCTS_API, queryKey), controller.signal)
      .then((result) => {
        if (seq !== loadSeqRef.current) return
        setData(result)
        setSelected((prev) => prev.filter((id) => result.items.some((item) => item.id === id)))
        if (result.page !== queryRef.current.page) {
          // tražena strana više ne postoji (npr. posle filtera) — server je vratio poslednju
          skipFetchRef.current = true
          setQuery((prev) => ({ ...prev, page: result.page }))
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (isAbortError(err) || seq !== loadSeqRef.current) return
        setLoadError(errorMessage(err, 'Lista proizvoda trenutno ne može da se učita.'))
        setLoading(false)
      })
    return () => controller.abort()
  }, [queryKey, reloadKey])

  useEffect(
    () => () => {
      if (countsTimerRef.current !== null) window.clearTimeout(countsTimerRef.current)
      countsAbortRef.current?.abort()
    },
    [],
  )

  /** Posle izmene u redu osveži samo brojke (filteri, pregled) — redovi ostaju gde jesu. */
  const scheduleCountsRefresh = useCallback(() => {
    if (countsTimerRef.current !== null) window.clearTimeout(countsTimerRef.current)
    countsTimerRef.current = window.setTimeout(() => {
      countsTimerRef.current = null
      countsAbortRef.current?.abort()
      const controller = new AbortController()
      countsAbortRef.current = controller
      const seq = loadSeqRef.current
      const qs = adminProductQueryString({ ...queryRef.current, page: 1, pageSize: 10 })
      apiGet<AdminProductListResult>(withQueryString(PRODUCTS_API, qs), controller.signal)
        .then((result) => {
          if (seq !== loadSeqRef.current) return
          setData((prev) => ({ ...prev, counts: result.counts, overview: result.overview }))
        })
        .catch(() => {
          // brojke ostaju do sledećeg učitavanja liste
        })
    }, 700)
  }, [])

  /** Izmena jednog proizvoda u redu: odmah u prikazu, a vraća se ako server odbije. */
  const mutateRow = async (id: number, patch: RowPatch): Promise<boolean> => {
    const current = dataRef.current.items.filter((item) => item.id === id)[0]
    if (!current) return false
    const fields = fieldsOf(patch)
    if (fields.length === 0) return true
    const previous = pickFields(current, fields)
    // svaka izmena polja dobija redni broj; stariji odgovor ne sme da pregazi noviju izmenu
    const tickets = fields.map((field) => {
      const key = `${id}:${field}`
      const ticket = (versionsRef.current[key] || 0) + 1
      versionsRef.current[key] = ticket
      return ticket
    })
    const stillMine = () => fields.filter((field, index) => versionsRef.current[`${id}:${field}`] === tickets[index])

    setData((prev) => ({ ...prev, items: prev.items.map((item) => (item.id === id ? withFields(item, patch, fields) : item)) }))
    try {
      const updated = await apiPatch<AdminProduct>(productApiPath(id), patch)
      const own = stillMine()
      setData((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === id ? { ...withFields(item, updated, own), updatedAt: updated.updatedAt } : item,
        ),
      }))
      if (fields.some((field) => field !== 'price')) scheduleCountsRefresh()
      return true
    } catch (err) {
      const own = stillMine()
      if (own.length > 0) {
        setData((prev) => ({
          ...prev,
          items: prev.items.map((item) => (item.id === id ? withFields(item, previous, own) : item)),
        }))
      }
      toast.error('Izmena nije sačuvana', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      return false
    }
  }

  const savePrice = async (item: AdminProductListItem, next: number): Promise<boolean> => {
    const saved = await mutateRow(item.id, { price: next })
    if (saved) toast.success('Cena je sačuvana', `${item.name}: ${formatRsd(next)}${item.unit === 'kg' ? ' po kg' : ''}`)
    return saved
  }

  const runBulk = async (action: BulkAction) => {
    const ids = selected.slice()
    if (ids.length === 0 || bulkPending) return
    if (action.action === 'deactivate') {
      const ok = await confirm({
        title: `Deaktivirati ${formatNumber(ids.length)} ${productsWord(ids.length)}?`,
        description: 'Kupci ih više neće videti u prodavnici dok ih ponovo ne aktivirate.',
        confirmLabel: 'Deaktiviraj',
        tone: 'danger',
      })
      if (!ok) return
    } else if (action.action === 'activate' || action.action === 'feature' || action.action === 'unfeature') {
      // jedan pogrešan klik bi kupcima odmah prikazao (ili istakao) do 50 proizvoda
      const count = `${formatNumber(ids.length)} ${productsWord(ids.length)}`
      const ok = await confirm(
        action.action === 'activate'
          ? {
              title: `Aktivirati ${count}?`,
              description: 'Kupci će ih odmah videti u prodavnici. Proverite cene i nazive pre aktiviranja.',
              confirmLabel: 'Aktiviraj',
            }
          : action.action === 'feature'
            ? {
                title: `Istaći ${count}?`,
                description: 'Biće prikazani među istaknutim proizvodima u prodavnici.',
                confirmLabel: 'Istakni',
              }
            : {
                title: `Ukloniti isticanje za ${count}?`,
                description: 'Više neće biti prikazani među istaknutim proizvodima.',
                confirmLabel: 'Ukloni isticanje',
              },
      )
      if (!ok) return
    }
    setBulkPending(true)
    try {
      const result = await apiPost<BulkResult>(`${PRODUCTS_API}/masovno`, { ...action, ids })
      if (result.updated === 0) {
        toast.info('Bez izmena', 'Izabrani proizvodi su već bili tako podešeni.')
      } else {
        toast.success(
          bulkTitle(action, result.updated, categories),
          result.updated < ids.length ? 'Ostali izabrani proizvodi su već bili tako podešeni.' : undefined,
        )
      }
      setSelected([])
      setBulkDialog(null)
    } catch (err) {
      toast.error('Masovna izmena nije sačuvana', errorMessage(err, 'Proverite listu i pokušajte ponovo.'))
    } finally {
      setBulkPending(false)
      setReloadKey((key) => key + 1)
    }
  }

  const openBulkDialog = (kind: 'category' | 'stock') => {
    if (kind === 'category') setBulkCategory('')
    else setBulkStock('na_stanju')
    setBulkDialog(kind)
  }

  const updateQuery = (patch: Partial<AdminProductQuery>) => {
    setQuery((prev) => ({ ...prev, ...patch, page: patch.page !== undefined ? patch.page : 1 }))
  }

  const resetFilters = () => {
    setSearchDraft('')
    setQuery((prev) => ({ ...DEFAULT_PRODUCT_QUERY, sort: prev.sort, pageSize: prev.pageSize }))
  }

  const applyPreset = (preset: Preset) => {
    if (presetMatches(query, preset)) {
      resetFilters()
      return
    }
    setSearchDraft('')
    setQuery((prev) => ({ ...prev, ...PRESETS[preset], q: '', page: 1 }))
  }

  const onCategoryChange = (value: string) => {
    if (value === '') updateQuery({ category: null })
    else if (value === 'bez') updateQuery({ category: 'bez' })
    else {
      const id = parseInt(value, 10)
      if (id > 0) updateQuery({ category: id })
    }
  }

  const onSortChange = (value: string) => {
    for (let i = 0; i < ADMIN_SORTS.length; i++) {
      if (ADMIN_SORTS[i].value === value) {
        updateQuery({ sort: ADMIN_SORTS[i].value })
        return
      }
    }
  }

  const scrollToList = () => {
    const el = listRef.current
    if (!el || el.getBoundingClientRect().top >= 0) return
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  /* ---------------------------------------------------------------- izvedene vrednosti */

  const items = data.items
  const overview = data.overview
  const counts = data.counts
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const selectedCount = selected.length
  const allSelected = items.length > 0 && items.every((item) => selectedSet.has(item.id))
  const filtersActive = hasActiveFilters(query)
  const rangeFrom = (data.page - 1) * data.pageSize + 1
  const rangeTo = rangeFrom + items.length - 1
  const rangeText =
    items.length === 0
      ? loading
        ? 'Učitavanje…'
        : 'Nema rezultata'
      : `Prikazano ${formatNumber(rangeFrom)}–${formatNumber(rangeTo)} od ${formatNumber(data.total)}`

  const missing = overview.activeWithoutPhoto
  const hasActive = overview.active > 0
  const photoRatio = hasActive ? overview.activeWithPhoto / overview.active : 0
  const photoPercent = !hasActive ? 0 : missing === 0 ? 100 : Math.min(99, Math.floor(photoRatio * 100))
  const readinessCopy = !hasActive
    ? 'Još nema aktivnih proizvoda. Proizvod se pojavljuje u prodavnici kada ga aktivirate.'
    : missing === 0
      ? 'Svi aktivni proizvodi imaju fotografiju — kupci vide ceo katalog sa slikama.'
      : `${formatNumber(missing)} ${plural(
          missing,
          'aktivan proizvod još nema',
          'aktivna proizvoda još nemaju',
          'aktivnih proizvoda još nema',
        )} fotografiju. Najbrže ih sredite telefonom, redom od najprodavanijih.`

  const categoryValue = query.category === null ? '' : String(query.category)
  const unknownCategory =
    typeof query.category === 'number' && !categories.some((category) => category.id === query.category)
      ? query.category
      : null

  const statusOptions: SegmentOption<AdminStatusFilter>[] = [
    { value: 'sve', label: 'Svi', count: counts.status.sve },
    { value: 'aktivni', label: 'Aktivni', count: counts.status.aktivni },
    { value: 'neaktivni', label: 'Neaktivni', count: counts.status.neaktivni },
  ]
  const photoOptions: SegmentOption<AdminPhotoFilter>[] = [
    { value: 'sve', label: 'Sve', count: counts.photo.sve },
    { value: 'sa', label: 'Sa slikom', count: counts.photo.sa },
    { value: 'bez', label: 'Bez slike', count: counts.photo.bez },
  ]

  const tiles: Array<{ preset: Preset; label: string; value: number; hint: string; icon: ReactNode; tone: StatTileProps['tone'] }> = [
    {
      preset: 'aktivni',
      label: 'Aktivni',
      value: overview.active,
      hint: `od ${formatNumber(overview.total)} u katalogu`,
      icon: <PackageCheck className="h-5 w-5" aria-hidden="true" />,
      tone: TILE_TONES.leaf,
    },
    {
      preset: 'bez-foto',
      label: 'Bez fotografije',
      value: overview.activeWithoutPhoto,
      hint: 'među aktivnima',
      icon: <ImageOff className="h-5 w-5" aria-hidden="true" />,
      tone: TILE_TONES.honey,
    },
    {
      preset: 'bez-kategorije',
      label: 'Bez kategorije',
      value: overview.uncategorized,
      hint: 'van svih kategorija',
      icon: <Layers className="h-5 w-5" aria-hidden="true" />,
      tone: TILE_TONES.sky,
    },
    {
      preset: 'istaknuti',
      label: 'Istaknuti',
      value: overview.featured,
      hint: 'označeni zvezdicom',
      icon: <Star className="h-5 w-5" aria-hidden="true" />,
      tone: TILE_TONES.violet,
    },
  ]

  const bulkActions: Array<{ key: string; label: string; menuLabel: string; icon: ReactNode; run: () => void }> = [
    {
      key: 'activate',
      label: 'Aktiviraj',
      menuLabel: 'Aktiviraj u prodavnici',
      icon: <Eye className="h-4 w-4" aria-hidden="true" />,
      run: () => void runBulk({ action: 'activate' }),
    },
    {
      key: 'deactivate',
      label: 'Deaktiviraj',
      menuLabel: 'Deaktiviraj (sakrij iz prodavnice)',
      icon: <EyeOff className="h-4 w-4" aria-hidden="true" />,
      run: () => void runBulk({ action: 'deactivate' }),
    },
    {
      key: 'feature',
      label: 'Istakni',
      menuLabel: 'Istakni u prodavnici',
      icon: <Star className="h-4 w-4" fill="currentColor" aria-hidden="true" />,
      run: () => void runBulk({ action: 'feature' }),
    },
    {
      key: 'unfeature',
      label: 'Ukloni isticanje',
      menuLabel: 'Ukloni isticanje',
      icon: <Star className="h-4 w-4" aria-hidden="true" />,
      run: () => void runBulk({ action: 'unfeature' }),
    },
    {
      key: 'category',
      label: 'Kategorija…',
      menuLabel: 'Promeni kategoriju…',
      icon: <Tags className="h-4 w-4" aria-hidden="true" />,
      run: () => openBulkDialog('category'),
    },
    {
      key: 'stock',
      label: 'Stanje…',
      menuLabel: 'Promeni stanje zaliha…',
      icon: <Boxes className="h-4 w-4" aria-hidden="true" />,
      run: () => openBulkDialog('stock'),
    },
  ]

  /* ---------------------------------------------------------------- red liste */

  const renderRow = (item: AdminProductListItem) => {
    const isSelected = selectedSet.has(item.id)
    const editHref = productEditPath(item.id)
    const posName =
      item.posName && item.posName.trim().toLowerCase() !== item.name.trim().toLowerCase() ? item.posName : null
    const tone = adminTone(item.categoryTone)
    return (
      <tr
        key={item.id}
        data-testid="admin-product-row"
        data-product-id={item.id}
        data-product-slug={item.slug}
        data-selected={isSelected ? 'true' : undefined}
        className={`grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-2 rounded-2xl p-2 ring-1 ring-inset transition-colors lg:table-row lg:rounded-none lg:border-t lg:border-cream-100/[0.06] lg:p-0 lg:ring-0 ${
          isSelected
            ? 'bg-leaf-400/[0.08] ring-leaf-400/40 lg:bg-leaf-400/[0.06]'
            : 'bg-forest-900/60 ring-cream-100/10 lg:bg-transparent lg:hover:bg-cream-100/[0.03]'
        }`}
      >
        <td className="col-start-1 row-start-1 lg:w-14 lg:py-2.5 lg:pl-2">
          <SelectBox
            checked={isSelected}
            onChange={(next) =>
              setSelected((prev) =>
                next ? (prev.indexOf(item.id) >= 0 ? prev : prev.concat(item.id)) : prev.filter((id) => id !== item.id),
              )
            }
            label={`Izaberi: ${item.name}`}
          />
        </td>

        <td className="col-span-2 col-start-2 row-start-1 min-w-0 lg:py-2.5 lg:pl-1 lg:pr-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link href={editHref} tabIndex={-1} aria-hidden="true" className="shrink-0">
              <ProductThumb imageId={item.imageId} size="md" className={item.active ? '' : 'opacity-60 grayscale'} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={editHref}
                className={`line-clamp-2 rounded-md text-sm font-semibold leading-snug transition-colors hover:text-leaf-200 ${
                  item.active ? 'text-cream-50' : 'text-cream-200/70'
                } ${ADMIN.focus}`}
              >
                {item.name}
              </Link>
              {posName ? (
                <p className="mt-0.5 truncate text-xs text-cream-200/50" title={posName}>
                  Kasa: {posName}
                </p>
              ) : null}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-cream-200/55">
                <span className="tabular-nums xl:hidden">Šifra {item.sku}</span>
                <span className={`xl:hidden ${item.categoryName ? '' : 'text-honey-200/80'}`}>
                  {item.categoryName || 'Bez kategorije'}
                </span>
                {!item.active ? (
                  <span className="rounded-md bg-honey-400/15 px-1.5 py-0.5 font-semibold text-honey-200 ring-1 ring-inset ring-honey-400/25">
                    Neaktivan
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </td>

        <td className="hidden xl:table-cell xl:w-32 xl:py-2.5 xl:pr-3">
          <span className="block font-mono text-xs text-cream-100/80">{item.sku}</span>
          {item.barcode ? <span className="mt-0.5 block font-mono text-xs text-cream-200/45">{item.barcode}</span> : null}
        </td>

        <td className="hidden xl:table-cell xl:w-48 xl:py-2.5 xl:pr-3">
          {item.categoryName ? (
            <span className="inline-flex max-w-full items-center gap-2">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset ${tone.tile}`}>
                <CategoryIcon icon={item.categoryIcon} className="h-4 w-4" />
              </span>
              <span className="truncate text-sm text-cream-100/85">{item.categoryName}</span>
            </span>
          ) : (
            <span className="text-xs font-semibold text-honey-200/80">Bez kategorije</span>
          )}
        </td>

        <td className="col-span-2 col-start-1 row-start-2 min-w-0 lg:w-44 lg:py-2.5 lg:pr-2">
          <PriceCell
            name={item.name}
            price={item.price}
            compareAtPrice={item.compareAtPrice}
            unit={item.unit}
            onCommit={(next) => savePrice(item, next)}
            onInvalid={(message) => toast.warning('Cena nije sačuvana', message)}
          />
          {item.compareAtPrice !== null ? (
            <p className="mt-1 hidden text-xs text-cream-200/45 lg:block">
              Precrtano: <span className="line-through">{formatRsd(item.compareAtPrice)}</span>
            </p>
          ) : null}
        </td>

        <td className="col-start-3 row-start-2 min-w-0 lg:w-32 lg:py-2.5 lg:pr-2">
          <StockSelect
            value={item.stockStatus}
            onChange={(next) => void mutateRow(item.id, { stockStatus: next })}
            name={item.name}
            compact
          />
        </td>

        <td className="col-start-4 row-start-1 flex justify-center lg:table-cell lg:w-16 lg:py-2.5 lg:text-center">
          <RowSwitch
            checked={item.active}
            onChange={(next) => void mutateRow(item.id, { active: next })}
            label={`Aktivan u prodavnici: ${item.name}`}
          />
        </td>

        <td className="col-start-4 row-start-2 flex justify-center lg:table-cell lg:w-16 lg:py-2.5 lg:text-center">
          <FeaturedStar
            active={item.featured}
            onToggle={() => void mutateRow(item.id, { featured: !item.featured })}
            name={item.name}
          />
        </td>

        <td className="hidden lg:table-cell lg:w-14 lg:py-2.5 lg:pr-2 lg:text-right">
          <Link
            href={editHref}
            aria-label={`Izmeni: ${item.name}`}
            title="Izmeni proizvod"
            className={iconButtonClasses('ghost', 'md', 'min-h-11 min-w-11')}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Link>
        </td>
      </tr>
    )
  }

  /* ---------------------------------------------------------------- prikaz */

  return (
    <div className="space-y-6">
      <section aria-labelledby="katalog-pregled-naslov" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <h2 id="katalog-pregled-naslov" className="sr-only">
          Pregled kataloga
        </h2>

        <Reveal className="relative overflow-hidden rounded-3xl bg-forest-900/60 p-5 ring-1 ring-cream-100/10 sm:p-6">
          <div
            className={`pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl ${
              missing > 0 ? 'bg-honey-400/10' : 'bg-leaf-400/10'
            }`}
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-4 sm:gap-5">
            <ProgressRing
              value={missing === 0 && hasActive ? 1 : photoRatio}
              size={96}
              stroke={9}
              label={hasActive ? `${photoPercent}% aktivnih proizvoda ima fotografiju` : 'Nema aktivnih proizvoda'}
              barClassName={missing > 0 ? 'stroke-honey-400' : 'stroke-leaf-400'}
            >
              <span className="font-display text-2xl text-cream-50">{photoPercent}%</span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-cream-200/55">Spremnost kataloga</p>
              <h3 className={`mt-1 text-lg leading-snug ${ADMIN.title}`}>Fotografije aktivnih proizvoda</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-cream-200/70">{readinessCopy}</p>
            </div>
          </div>
          {missing > 0 ? (
            <div className="relative mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link href={QUICK_PHOTO_PATH} className={buttonClasses('honey', 'md', 'min-h-11')}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                Fotografiši preostale ({formatNumber(missing)})
              </Link>
              <button
                type="button"
                aria-pressed={presetMatches(query, 'bez-foto')}
                onClick={() => applyPreset('bez-foto')}
                className={buttonClasses('ghost', 'md', 'min-h-11')}
              >
                <ImageOff className="h-4 w-4" aria-hidden="true" />
                {presetMatches(query, 'bez-foto') ? 'Prikaži sve proizvode' : 'Prikaži bez fotografije'}
              </button>
            </div>
          ) : null}
          {overview.outOfStock > 0 ? (
            <p className="relative mt-4 flex items-center gap-2 text-xs text-cream-200/60">
              <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400" aria-hidden="true" />
              {formatNumber(overview.outOfStock)}{' '}
              {plural(
                overview.outOfStock,
                'aktivan proizvod je označen',
                'aktivna proizvoda su označena',
                'aktivnih proizvoda je označeno',
              )}{' '}
              kao „Nema na stanju“.
            </p>
          ) : null}
        </Reveal>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {tiles.map((tile, index) => (
            <StatTile
              key={tile.preset}
              label={tile.label}
              value={tile.value}
              hint={tile.hint}
              icon={tile.icon}
              tone={tile.tone}
              index={index}
              pressed={presetMatches(query, tile.preset)}
              onClick={() => applyPreset(tile.preset)}
            />
          ))}
        </div>
      </section>

      <section
        ref={listRef}
        aria-labelledby="katalog-lista-naslov"
        className="scroll-mt-20 md:rounded-3xl md:bg-forest-900/60 md:p-5 md:ring-1 md:ring-cream-100/10"
      >
        <h2 id="katalog-lista-naslov" className="sr-only">
          Lista proizvoda
        </h2>

        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_minmax(0,12rem)]">
          <SearchInput
            value={searchDraft}
            onChange={setSearchDraft}
            onSubmit={(value) => {
              const q = normalizeSearch(value)
              setQuery((prev) => (prev.q === q ? prev : { ...prev, q, page: 1 }))
            }}
            placeholder="Naziv, šifra, barkod ili brend…"
            ariaLabel="Pretraga proizvoda"
            className="sm:col-span-2 lg:col-span-1"
          />
          <div className="min-w-0">
            <label htmlFor="katalog-filter-kategorija" className="mb-1.5 block text-xs font-semibold text-cream-200/60">
              Kategorija
            </label>
            <Select
              id="katalog-filter-kategorija"
              value={categoryValue}
              onChange={(event) => onCategoryChange(event.target.value)}
              className="min-h-11"
            >
              <option value="">Sve kategorije</option>
              <option value="bez">Bez kategorije ({formatNumber(overview.uncategorized)})</option>
              {categories.map((category) => (
                <option key={category.id} value={String(category.id)}>
                  {category.name} ({formatNumber(category.productCount)}){category.active ? '' : ' — neaktivna'}
                </option>
              ))}
              {unknownCategory !== null ? <option value={String(unknownCategory)}>Kategorija više ne postoji</option> : null}
            </Select>
          </div>
          <div className="min-w-0">
            <label htmlFor="katalog-filter-redosled" className="mb-1.5 block text-xs font-semibold text-cream-200/60">
              Redosled
            </label>
            <Select
              id="katalog-filter-redosled"
              value={query.sort}
              onChange={(event) => onSortChange(event.target.value)}
              className="min-h-11"
            >
              {ADMIN_SORTS.map((sort) => (
                <option key={sort.value} value={sort.value}>
                  {sort.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="-m-0.5 max-w-full overflow-x-auto p-0.5">
            <SegmentedControl
              value={query.status}
              onChange={(value) => {
                if (value !== query.status) updateQuery({ status: value })
              }}
              options={statusOptions}
              ariaLabel="Status proizvoda"
            />
          </div>
          <div className="-m-0.5 max-w-full overflow-x-auto p-0.5">
            <SegmentedControl
              value={query.photo}
              onChange={(value) => {
                if (value !== query.photo) updateQuery({ photo: value })
              }}
              options={photoOptions}
              ariaLabel="Fotografija proizvoda"
            />
          </div>
          <button
            type="button"
            aria-pressed={query.featured}
            onClick={() => updateQuery({ featured: !query.featured })}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ring-1 ring-inset transition-colors ${ADMIN.focus} ${
              query.featured
                ? 'bg-honey-400/15 text-honey-100 ring-honey-400/45'
                : 'bg-forest-950/50 text-cream-200/75 ring-cream-100/10 hover:text-cream-50 hover:ring-cream-100/25'
            }`}
          >
            <Star className="h-4 w-4" fill={query.featured ? 'currentColor' : 'none'} aria-hidden="true" />
            Istaknuti
            <span className="rounded-full bg-cream-50/10 px-1.5 text-xs tabular-nums">{formatNumber(counts.featured)}</span>
          </button>
          <button
            type="button"
            aria-pressed={!!query.offers}
            onClick={() => updateQuery({ offers: !query.offers })}
            className={`min-h-11 rounded-xl px-3.5 text-sm font-semibold ring-1 ${ADMIN.focus} ${query.offers ? 'bg-honey-400/15 text-honey-100 ring-honey-400/45' : 'ring-cream-100/15'}`}
          >
            Akcije
          </button>
          {filtersActive || query.offers ? (
            <Button
              variant="ghost"
              className="min-h-11"
              icon={<X className="h-4 w-4" aria-hidden="true" />}
              onClick={resetFilters}
            >
              Poništi filtere
            </Button>
          ) : null}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <SelectBox
            checked={allSelected}
            indeterminate={selectedCount > 0 && !allSelected}
            onChange={(next) => setSelected(next ? items.map((item) => item.id) : [])}
            label="Izaberi sve proizvode na ovoj strani"
            disabled={items.length === 0}
          />
          <p className="min-w-0 flex-1 text-sm text-cream-200/70" aria-live="polite">
            {rangeText}
            {selectedCount > 0 ? (
              <span className="font-semibold text-leaf-200"> · izabrano {formatNumber(selectedCount)}</span>
            ) : null}
          </p>
          <Button
            variant="ghost"
            className="min-h-11 shrink-0"
            disabled={loading}
            onClick={() => setReloadKey((key) => key + 1)}
            icon={<RefreshCw className={`h-4 w-4 ${loading && !reduce ? 'animate-spin' : ''}`} aria-hidden="true" />}
          >
            <span className="sr-only sm:not-sr-only">Osveži</span>
          </Button>
        </div>
        <LoadingBar active={loading} className="mt-2" />

        <AnimatePresence initial={false}>
          {selectedCount > 0 ? (
            <motion.div
              key="masovno"
              role="region"
              aria-label="Masovne izmene"
              initial={{ opacity: 0, y: reduce ? 0 : -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : -10 }}
              transition={reduce ? { duration: 0 } : { duration: 0.25, ease: EASE_OUT_EXPO }}
              className="sticky top-[4.25rem] z-20 mt-3 lg:top-4"
            >
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-forest-800/95 p-2 pl-4 shadow-glow-leaf ring-1 ring-inset ring-leaf-400/30 backdrop-blur">
                <p className="mr-auto text-sm font-semibold text-cream-50">
                  Izabrano: <span className="tabular-nums">{formatNumber(selectedCount)}</span>
                </p>
                <div className="hidden flex-wrap items-center gap-1 sm:flex">
                  {bulkActions.map((action) => (
                    <Button
                      key={action.key}
                      variant="ghost"
                      className="min-h-11"
                      disabled={bulkPending}
                      icon={action.icon}
                      onClick={action.run}
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="min-h-11 sm:hidden"
                  disabled={bulkPending}
                  loading={bulkPending}
                  icon={<SlidersHorizontal className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setBulkDialog('menu')}
                >
                  Radnje
                </Button>
                <IconButton
                  label="Poništi izbor"
                  icon={<X className="h-4 w-4" aria-hidden="true" />}
                  className="min-h-11 min-w-11"
                  disabled={bulkPending}
                  onClick={() => setSelected([])}
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {loadError ? (
          <div
            role="alert"
            className="mt-3 flex flex-col gap-3 rounded-2xl bg-rose-500/10 p-4 ring-1 ring-inset ring-rose-400/30 sm:flex-row sm:items-center"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
            <p className="flex-1 text-sm text-rose-100">{loadError}</p>
            <Button
              variant="secondary"
              className="min-h-11"
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Pokušajte ponovo
            </Button>
          </div>
        ) : null}

        <div
          className={`mt-3 transition-opacity duration-200 ${loading ? 'opacity-60' : 'opacity-100'}`}
          aria-busy={loading || undefined}
        >
          {items.length > 0 ? (
            <div className="lg:overflow-x-auto">
              <table data-testid="admin-products-table" className="block w-full text-left text-sm lg:table lg:min-w-[42rem]">
                <caption className="sr-only">
                  Proizvodi u katalogu — {rangeText}
                </caption>
                <thead className="hidden lg:table-header-group">
                  <tr className="text-xs font-semibold uppercase tracking-wide text-cream-200/50">
                    <th scope="col" className="w-14 pb-3 pl-2 font-semibold">
                      <span className="sr-only">Izbor</span>
                    </th>
                    <th scope="col" className="pb-3 pl-1 pr-3 font-semibold">
                      Proizvod
                    </th>
                    <th scope="col" className="hidden pb-3 pr-3 font-semibold xl:table-cell">
                      Šifra
                    </th>
                    <th scope="col" className="hidden pb-3 pr-3 font-semibold xl:table-cell">
                      Kategorija
                    </th>
                    <th scope="col" className="w-44 pb-3 pr-2 font-semibold">
                      Cena
                    </th>
                    <th scope="col" className="w-32 pb-3 pr-2 font-semibold">
                      Stanje
                    </th>
                    <th scope="col" className="w-16 pb-3 text-center font-semibold">
                      Aktivan
                    </th>
                    <th scope="col" className="w-16 pb-3 text-center font-semibold">
                      <span className="sr-only">Istaknut</span>
                      <Star className="mx-auto h-4 w-4" aria-hidden="true" />
                    </th>
                    <th scope="col" className="w-14 pb-3 pr-2">
                      <span className="sr-only">Izmena</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="block space-y-3 lg:table-row-group lg:space-y-0">{items.map(renderRow)}</tbody>
              </table>
            </div>
          ) : !loading && !loadError ? (
            filtersActive ? (
              <EmptyState
                icon={<Search className="h-6 w-6" aria-hidden="true" />}
                title="Nema proizvoda za ove filtere"
                description="Probajte drugi naziv, šifru ili barkod, ili poništite filtere."
                action={
                  <Button
                    variant="secondary"
                    className="min-h-11"
                    icon={<X className="h-4 w-4" aria-hidden="true" />}
                    onClick={resetFilters}
                  >
                    Poništi filtere
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Package className="h-6 w-6" aria-hidden="true" />}
                title="Katalog je prazan"
                description="Proizvodi se uvoze iz kase, a možete ih dodati i ručno."
                action={
                  <Link href={NEW_PRODUCT_PATH} className={buttonClasses('primary', 'md', 'min-h-11')}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Dodaj proizvod
                  </Link>
                }
              />
            )
          ) : null}
        </div>

        <Pagination
          page={query.page}
          pageSize={data.pageSize}
          total={data.total}
          onChange={(page) => {
            updateQuery({ page })
            scrollToList()
          }}
          className="mt-5"
        />
      </section>

      <Modal
        open={bulkDialog === 'menu'}
        onClose={() => setBulkDialog(null)}
        title="Masovne izmene"
        description={`Izabrano: ${formatNumber(selectedCount)} ${productsWord(selectedCount)}. Izmena važi za sve izabrane.`}
        size="sm"
      >
        <ul className="grid gap-2">
          {bulkActions.map((action) => (
            <li key={action.key}>
              <button
                type="button"
                disabled={bulkPending}
                onClick={() => {
                  setBulkDialog(null)
                  action.run()
                }}
                className={`flex min-h-12 w-full items-center gap-3 rounded-2xl bg-forest-950/50 px-4 text-left text-sm font-semibold text-cream-50 ring-1 ring-inset ring-cream-100/10 transition-colors hover:bg-cream-100/[0.06] disabled:opacity-50 ${ADMIN.focus}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cream-100/[0.06] text-cream-100">
                  {action.icon}
                </span>
                {action.menuLabel}
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      <Modal
        open={bulkDialog === 'category'}
        onClose={() => {
          if (!bulkPending) setBulkDialog(null)
        }}
        title="Promena kategorije"
        description={`${formatNumber(selectedCount)} ${productsWord(selectedCount)} prelazi u kategoriju koju izaberete.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" className="min-h-11" disabled={bulkPending} onClick={() => setBulkDialog(null)}>
              Otkaži
            </Button>
            <Button
              className="min-h-11"
              loading={bulkPending}
              disabled={bulkCategory === ''}
              icon={<Tags className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                if (bulkCategory === '') return
                const categoryId = bulkCategory === 'bez' ? null : parseInt(bulkCategory, 10)
                if (categoryId !== null && !(categoryId > 0)) return
                void runBulk({ action: 'category', categoryId })
              }}
            >
              Premesti
            </Button>
          </>
        }
      >
        <label htmlFor="katalog-masovno-kategorija" className={`mb-1.5 block ${ADMIN.label}`}>
          Nova kategorija
        </label>
        <Select
          id="katalog-masovno-kategorija"
          value={bulkCategory}
          onChange={(event) => setBulkCategory(event.target.value)}
          className="min-h-11"
        >
          <option value="" disabled>
            Izaberite kategoriju…
          </option>
          {categories.map((category) => (
            <option key={category.id} value={String(category.id)}>
              {category.name}
              {category.active ? '' : ' (neaktivna)'}
            </option>
          ))}
          <option value="bez">Bez kategorije</option>
        </Select>
        <p className={`mt-2 ${ADMIN.hint}`}>Proizvodi u neaktivnoj kategoriji se ne vide u prodavnici dok je ne aktivirate.</p>
      </Modal>

      <Modal
        open={bulkDialog === 'stock'}
        onClose={() => {
          if (!bulkPending) setBulkDialog(null)
        }}
        title="Promena stanja zaliha"
        description={`Novo stanje važi za ${formatNumber(selectedCount)} ${productsWord(selectedCount)}.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" className="min-h-11" disabled={bulkPending} onClick={() => setBulkDialog(null)}>
              Otkaži
            </Button>
            <Button
              className="min-h-11"
              loading={bulkPending}
              icon={<Boxes className="h-4 w-4" aria-hidden="true" />}
              onClick={() => void runBulk({ action: 'stock', stockStatus: bulkStock })}
            >
              Primeni
            </Button>
          </>
        }
      >
        <fieldset>
          <legend className="sr-only">Novo stanje zaliha</legend>
          <div className="grid gap-2">
            {STOCK_STATUSES.map((status) => {
              const checked = bulkStock === status
              return (
                <label key={status} className="relative block cursor-pointer">
                  <input
                    type="radio"
                    name="katalog-masovno-stanje"
                    value={status}
                    checked={checked}
                    onChange={() => setBulkStock(status)}
                    className="peer sr-only"
                  />
                  <span
                    className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 py-3 ring-1 ring-inset transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-leaf-300 ${
                      checked ? 'bg-leaf-400/10 ring-leaf-400/50' : 'bg-forest-950/50 ring-cream-100/10 hover:bg-cream-100/[0.05]'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STOCK_DOTS[status]}`} aria-hidden="true" />
                    <span className="flex-1 text-sm font-semibold text-cream-50">{STOCK_LABELS[status]}</span>
                    {checked ? <CheckCircle2 className="h-5 w-5 text-leaf-300" aria-hidden="true" /> : null}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      </Modal>
    </div>
  )
}
