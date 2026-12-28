'use client'

// Kontrolna tabla: sve porudžbine. Koraci sa brojevima, pretraga, način isporuke i period; najnovije prve.
// Podaci: GET /api/pult/porudzbine (isti API kao Pult), izvoz za knjigovođu: GET /api/admin/izvoz.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ChevronRight, Download, MessageCircle, Phone, RefreshCw, Scale, ShoppingBag, Store, Truck } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  EmptyState,
  Field,
  IconButton,
  Modal,
  SearchInput,
  SegmentedControl,
  Select,
  SkeletonRows,
  TextInput,
  buttonClasses,
  useDebouncedValue,
  useToast,
  type SegmentOption,
} from '@/components/admin/ui'
import { handleSessionError } from '@/components/admin/ui/session'
import { orderStage } from '@/components/pult/OrderCard'
import { PULT_NEW_ORDER } from '@/components/pult/shared'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiGet, errorMessage, isAbortError, withQuery } from '@/lib/shop/api-client'
import { formatDateTime, formatNumber, formatRsd, itemsLabel, orderCodeLabel, plural, timeAgo } from '@/lib/shop/format'
import { ORDER_STATUSES, STATUS_META } from '@/lib/shop/order-status'
import type { DeliveryMethod, StaffOrderCounts, StaffOrderListItem } from '@/lib/shop/types'
import {
  ORDERS_PAGE_PATH,
  hasExtraFilters,
  orderApiParams,
  orderFiltersSearch,
  type OrderFilters,
  type OrderStatusFilter,
} from './order-filters'

const PAGE_SIZE = 30
const REFRESH_MS = 45000
const MAX_REFRESH_ROWS = 200

interface OrdersResponse {
  orders: StaffOrderListItem[]
  counts: StaffOrderCounts
  serverTime: string
}

type MethodFilter = 'sve' | DeliveryMethod
type PeriodKey = 'sve' | 'danas' | 'juce' | 'sedam' | 'mesec' | 'prosli' | 'dani'

function fetchOrders(filters: OrderFilters, offset: number, limit: number, signal?: AbortSignal) {
  return apiGet<OrdersResponse>(withQuery('/api/pult/porudzbine', orderApiParams(filters, offset, limit)), signal)
}

function mergeOrders(current: StaffOrderListItem[], next: StaffOrderListItem[]): StaffOrderListItem[] {
  const seen: Record<string, true> = {}
  for (const order of current) seen[order.id] = true
  return current.concat(next.filter((order) => !seen[order.id]))
}

/** GGGG-MM-DD u vremenu uređaja, pomeren za dati broj dana. */
function localDay(shift = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + shift)
  return isoDay(d)
}

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${('0' + (d.getMonth() + 1)).slice(-2)}-${('0' + d.getDate()).slice(-2)}`
}

function monthRange(shift: number): { from: string; to: string } {
  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() + shift + 1, 0)
  return { from: isoDay(new Date(now.getFullYear(), now.getMonth() + shift, 1)), to: shift === 0 ? localDay() : isoDay(last) }
}

function periodRange(key: PeriodKey): { from: string | null; to: string | null } {
  if (key === 'danas') return { from: localDay(), to: localDay() }
  if (key === 'juce') return { from: localDay(-1), to: localDay(-1) }
  if (key === 'sedam') return { from: localDay(-6), to: localDay() }
  if (key === 'mesec') return monthRange(0)
  if (key === 'prosli') return monthRange(-1)
  return { from: null, to: null }
}

function periodOf(from: string | null, to: string | null): PeriodKey {
  if (!from && !to) return 'sve'
  const keys: PeriodKey[] = ['danas', 'juce', 'sedam', 'mesec', 'prosli']
  for (const key of keys) {
    const range = periodRange(key)
    if (range.from === from && range.to === to) return key
  }
  return 'dani'
}

function emptyCopy(filters: OrderFilters): { title: string; description: string } {
  if (hasExtraFilters(filters)) {
    return { title: 'Ništa ne odgovara izboru', description: 'Promenite pretragu, način isporuke ili period.' }
  }
  if (filters.status === 'aktivne') {
    return { title: 'Sve je obrađeno', description: 'Nova porudžbina se pojavljuje ovde čim stigne.' }
  }
  if (filters.status === 'sve') {
    return { title: 'Još nema porudžbina', description: 'Prva porudžbina iz prodavnice pojaviće se ovde.' }
  }
  return { title: `Nema porudžbina u koraku „${STATUS_META[filters.status].label}“`, description: 'Izaberite drugi korak iznad spiska.' }
}

export function OrdersBoard({ initialFilters }: { initialFilters: OrderFilters }) {
  const reduce = useReducedMotion()
  const toast = useToast()

  const [status, setStatus] = useState<OrderStatusFilter>(initialFilters.status)
  const [method, setMethod] = useState<DeliveryMethod | null>(initialFilters.method)
  const [from, setFrom] = useState<string | null>(initialFilters.from)
  const [to, setTo] = useState<string | null>(initialFilters.to)
  const [period, setPeriod] = useState<PeriodKey>(initialFilters.from || initialFilters.to ? 'dani' : 'sve')
  const [qInput, setQInput] = useState(initialFilters.q)
  const debouncedQ = useDebouncedValue(qInput.replace(/\s+/g, ' ').trim().slice(0, 80), 300)

  const filters = useMemo<OrderFilters>(
    () => ({ status, q: debouncedQ, method, from, to }),
    [status, debouncedQ, method, from, to],
  )
  const filterKey = orderFiltersSearch(filters)

  const [orders, setOrders] = useState<StaffOrderListItem[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [counts, setCounts] = useState<StaffOrderCounts | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  // vreme se zna tek u pregledaču: na serveru bi ispis bio drugačiji
  const [now, setNow] = useState<number | null>(null)

  const filtersRef = useRef(filters)
  filtersRef.current = filters
  const keyRef = useRef(filterKey)
  keyRef.current = filterKey
  const ordersRef = useRef(orders)
  ordersRef.current = orders
  const loadingRef = useRef(loading)
  loadingRef.current = loading
  const busyRef = useRef(false)

  useEffect(() => {
    setNow(Date.now())
    setPeriod(periodOf(initialFilters.from, initialFilters.to))
  }, [initialFilters])

  // prva strana za izabrane filtere
  useEffect(() => {
    const controller = new AbortController()
    const key = filterKey
    setLoading(true)
    setError(null)
    fetchOrders(filtersRef.current, 0, PAGE_SIZE, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return
        setOrders(res.orders)
        setLoadedKey(key)
        setHasMore(res.orders.length === PAGE_SIZE)
        setCounts(res.counts)
        setNow(Date.now())
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return
        if (handleSessionError(err)) return
        setError(errorMessage(err, 'Porudžbine se trenutno ne mogu učitati.'))
        setLoading(false)
      })
    return () => controller.abort()
  }, [filterKey])

  // Adresa stranice prati izbor. Pretraga (ime, telefon kupca) ne ide u adresu, da ne ostane u istoriji pregledača.
  const urlKey = orderFiltersSearch({ ...filters, q: '' })
  useEffect(() => {
    const target = ORDERS_PAGE_PATH + urlKey
    if (window.location.pathname + window.location.search !== target) {
      window.history.replaceState(null, '', target)
    }
  }, [urlKey])

  const refresh = useCallback(
    async (manual: boolean) => {
      if (busyRef.current || loadingRef.current) return
      const current = ordersRef.current
      if (!manual && current.length > MAX_REFRESH_ROWS) return
      const limit = Math.min(MAX_REFRESH_ROWS, Math.max(PAGE_SIZE, current.length))
      const key = keyRef.current
      busyRef.current = true
      setRefreshing(true)
      try {
        const res = await fetchOrders(filtersRef.current, 0, limit)
        if (keyRef.current !== key) return
        setOrders(res.orders)
        setLoadedKey(key)
        setHasMore(res.orders.length === limit)
        setCounts(res.counts)
        setError(null)
      } catch (err) {
        // istekla prijava u pozadinskom osvežavanju vodi na prijavu, umesto da spisak tiho stoji
        if (handleSessionError(err)) return
        if (manual) toast.error('Spisak nije osvežen', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      } finally {
        busyRef.current = false
        setRefreshing(false)
        setNow(Date.now())
      }
    },
    [toast],
  )

  useEffect(() => {
    const wake = () => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') void refresh(false)
    }
    const tick = window.setInterval(wake, REFRESH_MS)
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [refresh])

  const loadMore = async () => {
    if (loadingMore || !hasMore || busyRef.current) return
    const key = keyRef.current
    busyRef.current = true
    setLoadingMore(true)
    try {
      const res = await fetchOrders(filtersRef.current, ordersRef.current.length, PAGE_SIZE)
      if (keyRef.current !== key) return
      setOrders((prev) => mergeOrders(prev, res.orders))
      setHasMore(res.orders.length === PAGE_SIZE)
      setCounts(res.counts)
    } catch (err) {
      toast.error('Starije porudžbine nisu učitane', errorMessage(err, 'Pokušajte ponovo.'))
    } finally {
      busyRef.current = false
      setLoadingMore(false)
    }
  }

  const choosePeriod = (key: PeriodKey) => {
    setPeriod(key)
    if (key === 'dani') return
    const range = periodRange(key)
    setFrom(range.from)
    setTo(range.to)
  }

  const resetFilters = () => {
    setQInput('')
    setMethod(null)
    choosePeriod('sve')
  }

  const statusOptions: SegmentOption<OrderStatusFilter>[] = [
    { value: 'aktivne', label: 'Aktivne', count: counts ? counts.aktivne : null },
  ]
  for (const s of ORDER_STATUSES) statusOptions.push({ value: s, label: STATUS_META[s].label, count: counts ? counts[s] : null })
  statusOptions.push({
    value: 'sve',
    label: 'Sve',
    count: counts ? ORDER_STATUSES.reduce((sum, s) => sum + (counts[s] || 0), 0) : null,
  })

  const showList = orders.length > 0
  // dok izabrani filter ne stigne (ili ne uspe), na ekranu je još stari spisak i mora da izgleda tako
  const stale = loadedKey !== filterKey
  const empty = emptyCopy(filters)

  return (
    <>
      <AdminPageHeader
        title="Porudžbine"
        actions={
          <>
            <Link href={PULT_NEW_ORDER} className={buttonClasses('secondary', 'md')}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              Nova telefonom
            </Link>
            <IconButton
              label="Izvoz za knjigovođu"
              variant="secondary"
              onClick={() => setExportOpen(true)}
              icon={<Download className="h-4 w-4" aria-hidden="true" />}
            />
            <IconButton
              label="Osveži spisak"
              variant="secondary"
              onClick={() => void refresh(true)}
              disabled={refreshing || loading}
              icon={<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />}
            />
          </>
        }
      />

      <section aria-label="Izbor porudžbina" className="space-y-3">
        <SegmentedControl<OrderStatusFilter>
          value={status}
          onChange={setStatus}
          options={statusOptions}
          ariaLabel="Korak porudžbine"
          wide
        />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_13rem_12rem]">
          <SearchInput
            value={qInput}
            onChange={setQInput}
            placeholder="Ime, telefon ili broj"
            ariaLabel="Pretraga porudžbina"
            className="col-span-2 lg:col-span-1"
          />
          <Select aria-label="Način isporuke" value={method || 'sve'} onChange={(e) => setMethod(e.target.value === 'sve' ? null : (e.target.value as MethodFilter as DeliveryMethod))}>
            <option value="sve">Kurir i preuzimanje</option>
            <option value="kurir">Samo kurir</option>
            <option value="preuzimanje">Samo preuzimanje</option>
          </Select>
          <Select aria-label="Period" value={period} onChange={(e) => choosePeriod(e.target.value as PeriodKey)}>
            <option value="sve">Bilo kada</option>
            <option value="danas">Danas</option>
            <option value="juce">Juče</option>
            <option value="sedam">Poslednjih 7 dana</option>
            <option value="mesec">Ovaj mesec</option>
            <option value="prosli">Prošli mesec</option>
            <option value="dani">Izaberi dane</option>
          </Select>
        </div>
        <AnimatePresence initial={false}>
          {period === 'dani' ? (
            <motion.div
              key="dani"
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduce ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <DayRange from={from} to={to} onChange={(a, b) => (setFrom(a), setTo(b))} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      <section aria-label="Porudžbine" className="mt-4">
        {error && (!showList || stale) ? (
          <div role="alert" className={`${ADMIN.card} mb-3 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center`}>
            <AlertCircle className="h-6 w-6 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-forest-900">Porudžbine nisu učitane</p>
              <p className={`mt-0.5 text-sm ${ADMIN.muted}`}>
                {error}
                {showList ? ' Ispod je i dalje prethodni spisak.' : ''}
              </p>
            </div>
            <Button variant="secondary" onClick={() => void refresh(true)}>
              Pokušaj ponovo
            </Button>
          </div>
        ) : null}

        {!showList && loading ? (
          <div className={`${ADMIN.card} p-5`} aria-busy="true" aria-live="polite">
            <span className="sr-only">Učitavam porudžbine…</span>
            <SkeletonRows rows={6} />
          </div>
        ) : null}

        {!showList && !loading && !error ? (
          <div className={ADMIN.card}>
            <EmptyState
              icon={<ShoppingBag aria-hidden="true" />}
              title={empty.title}
              description={empty.description}
              action={
                hasExtraFilters(filters) ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Prikaži sve
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}

        {showList ? (
          <>
            <ul
              data-testid="admin-orders-table"
              aria-busy={stale && loading}
              className={`${ADMIN.card} divide-y divide-forest-900/[0.06] overflow-hidden transition-opacity duration-200 ${stale ? 'opacity-60' : ''}`}
            >
              {orders.map((order) => (
                <li key={order.id}>
                  <OrderRow order={order} now={now} />
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className={`text-sm tabular-nums ${ADMIN.subtle}`} aria-live="polite">
                {formatNumber(orders.length)} {plural(orders.length, 'porudžbina', 'porudžbine', 'porudžbina')}
              </p>
              {hasMore ? (
                <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                  Učitaj još
                </Button>
              ) : null}
            </div>
          </>
        ) : null}
      </section>

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
    </>
  )
}

function DayRange({ from, to, onChange }: { from: string | null; to: string | null; onChange: (from: string | null, to: string | null) => void }) {
  return (
    <div className="grid max-w-md grid-cols-2 gap-2 p-0.5">
      <Field label="Od" htmlFor="period-od">
        <TextInput id="period-od" type="date" value={from || ''} max={to || localDay()} onChange={(e) => onChange(e.target.value || null, to)} />
      </Field>
      <Field label="Do" htmlFor="period-do">
        <TextInput id="period-do" type="date" value={to || ''} min={from || undefined} max={localDay()} onChange={(e) => onChange(from, e.target.value || null)} />
      </Field>
    </div>
  )
}

/** Tabela porudžbina za knjigovođu: podrazumevano prošli mesec do petog, inače ovaj. */
function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [range, setRange] = useState<{ from: string | null; to: string | null }>({ from: null, to: null })
  useEffect(() => {
    if (open) setRange(monthRange(new Date().getDate() <= 5 ? -1 : 0))
  }, [open])
  const ready = Boolean(range.from && range.to && range.from <= range.to)
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Izvoz za knjigovođu"
      description="Tabela za Excel: roba, dostava, računi, otkupnina i povrat za svaku porudžbinu."
      size="sm"
      footer={
        <a
          href={ready ? `/api/admin/izvoz?od=${range.from}&do=${range.to}` : undefined}
          aria-disabled={!ready}
          download
          onClick={() => window.setTimeout(onClose, 300)}
          className={buttonClasses('primary', 'md', `w-full ${ready ? '' : 'pointer-events-none opacity-50'}`)}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Preuzmi tabelu
        </a>
      }
    >
      <DayRange from={range.from} to={range.to} onChange={(a, b) => setRange({ from: a, to: b })} />
    </Modal>
  )
}

function OrderRow({ order, now }: { order: StaffOrderListItem; now: number | null }) {
  const name = `${order.firstName} ${order.lastName}`.trim() || 'Kupac bez imena'
  const kurir = order.deliveryMethod === 'kurir'
  const Way = kurir ? Truck : Store
  const line = orderStage(order)
  const picked = Math.min(order.pickedCount, order.itemCount)
  const text =
    order.status === 'u_pripremi'
      ? `Spakovano ${picked} od ${order.itemCount}${order.assignedToName ? `, radi ${order.assignedToName}` : ''}`
      : line
        ? line.text
        : ''

  return (
    <Link
      href={`/admin/porudzbine/${order.code}`}
      data-testid="admin-order-row"
      data-code={String(order.code)}
      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3.5 transition-colors hover:bg-forest-900/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 sm:px-5 lg:grid-cols-[11.5rem_minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_7.5rem_1rem] lg:gap-x-4"
    >
      <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 lg:col-start-1">
        <span className="shrink-0 text-[15px] font-extrabold tabular-nums tracking-tight text-forest-900">{orderCodeLabel(order.code)}</span>
        <StatusBadge status={order.status} method={order.deliveryMethod} size="sm" />
      </span>
      <span className="col-start-1 row-start-2 mt-1 min-w-0 truncate text-[15px] font-bold text-forest-900 lg:col-start-2 lg:row-start-1 lg:mt-0">{name}</span>
      <span className="col-start-1 row-start-3 mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-forest-900/65 lg:col-start-3 lg:row-start-1 lg:mt-0">
        <Way className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{kurir ? order.city || 'Kurirom' : 'U radnji'}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{itemsLabel(order.itemCount)}</span>
        {order.hasWeighted ? <Scale className="h-4 w-4 shrink-0 text-leaf-700" aria-label="Ima robe na meru" /> : null}
        {order.source === 'telefon' ? <Phone className="h-4 w-4 shrink-0 text-sky-700" aria-label="Upisana telefonom" /> : null}
        {order.note ? <MessageCircle className="h-4 w-4 shrink-0 text-honey-700" aria-label={`Napomena: ${order.note}`} /> : null}
      </span>
      <span
        className={`col-span-2 row-start-4 min-w-0 truncate text-sm font-semibold lg:col-span-1 lg:col-start-4 lg:row-start-1 ${text || order.missingCount ? 'mt-0.5 lg:mt-0' : 'hidden lg:block'} ${
          order.missingCount > 0 || (line && line.warn) ? 'text-rose-700' : 'text-forest-900/70'
        }`}
      >
        {order.missingCount > 0 ? `${order.missingCount} ${plural(order.missingCount, 'artikal nije', 'artikla nisu', 'artikala nije')} na stanju${text ? '. ' : ''}` : ''}
        {text}
      </span>
      <span className="col-start-2 row-span-2 row-start-1 self-start text-right lg:col-start-5 lg:row-span-1 lg:self-center">
        <span className="block text-[15px] font-extrabold tabular-nums text-forest-900">{formatRsd(order.total)}</span>
        <time dateTime={order.createdAt} title={formatDateTime(order.createdAt)} className="mt-0.5 block text-[13px] text-forest-900/55">
          {now === null ? formatDateTime(order.createdAt) : timeAgo(order.createdAt, now)}
        </time>
      </span>
      <ChevronRight className="hidden h-4 w-4 text-forest-900/30 transition group-hover:text-forest-900/70 lg:block" aria-hidden="true" />
    </Link>
  )
}
