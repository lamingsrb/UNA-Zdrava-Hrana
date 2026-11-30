'use client'

// Kontrolna tabla — lista svih porudžbina: statusi sa brojevima, pretraga, način isporuke, period,
// najnovije prve, "Učitaj još". Podaci: GET /api/pult/porudzbine (isti API kao Pult).
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  ChevronRight,
  Clock,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  Scale,
  ShoppingBag,
  Store,
  Truck,
  User,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { handleSessionError } from '@/components/admin/ui/session'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  EmptyState,
  IconButton,
  SearchInput,
  SegmentedControl,
  SkeletonRows,
  buttonClasses,
  useDebouncedValue,
  useToast,
  type SegmentOption,
} from '@/components/admin/ui'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiGet, errorMessage, isAbortError, withQuery } from '@/lib/shop/api-client'
import { formatDate, formatDateTime, formatNumber, formatRsd, orderCodeLabel, plural, timeAgo } from '@/lib/shop/format'
import { ORDER_STATUSES, STATUS_META } from '@/lib/shop/order-status'
import type { DeliveryMethod, StaffOrderCounts, StaffOrderListItem } from '@/lib/shop/types'
import { itemMotion } from './motion'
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

function fetchOrders(filters: OrderFilters, offset: number, limit: number, signal?: AbortSignal) {
  return apiGet<OrdersResponse>(withQuery('/api/pult/porudzbine', orderApiParams(filters, offset, limit)), signal)
}

function mergeOrders(current: StaffOrderListItem[], next: StaffOrderListItem[]): StaffOrderListItem[] {
  const seen: Record<string, true> = {}
  for (const order of current) seen[order.id] = true
  return current.concat(next.filter((order) => !seen[order.id]))
}

function todayLocal(): string {
  const now = new Date()
  const month = ('0' + (now.getMonth() + 1)).slice(-2)
  const day = ('0' + now.getDate()).slice(-2)
  return `${now.getFullYear()}-${month}-${day}`
}

function emptyCopy(filters: OrderFilters): { title: string; description: string } {
  if (hasExtraFilters(filters)) {
    return {
      title: 'Nema porudžbina za ove filtere',
      description: 'Proverite pretragu, način isporuke i period ili poništite filtere.',
    }
  }
  if (filters.status === 'aktivne') {
    return {
      title: 'Nema aktivnih porudžbina',
      description: 'Sve je obrađeno. Nove porudžbine se pojavljuju ovde čim stignu.',
    }
  }
  if (filters.status === 'sve') {
    return { title: 'Još nema porudžbina', description: 'Prva porudžbina iz prodavnice pojaviće se ovde.' }
  }
  return {
    title: `Nema porudžbina sa statusom „${STATUS_META[filters.status].label}“`,
    description: 'Izaberite drugi status iznad liste.',
  }
}

export function OrdersBoard({ initialFilters }: { initialFilters: OrderFilters }) {
  const reduce = useReducedMotion()
  const toast = useToast()

  const [status, setStatus] = useState<OrderStatusFilter>(initialFilters.status)
  const [method, setMethod] = useState<DeliveryMethod | null>(initialFilters.method)
  const [from, setFrom] = useState<string | null>(initialFilters.from)
  const [to, setTo] = useState<string | null>(initialFilters.to)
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
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [today, setToday] = useState<string | null>(null)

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
    setToday(todayLocal())
  }, [])

  // prva strana za trenutne filtere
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
        setUpdatedAt(Date.now())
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

  // adresa stranice prati filtere (bez novog učitavanja stranice). Pretraga (ime, e-mail, telefon kupca) ne
  // ide u adresu: ne sme da ostane u istoriji pregledača ni u povratnoj adresi posle ponovne prijave.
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
        setHasMore(res.orders.length === limit)
        setCounts(res.counts)
        setUpdatedAt(Date.now())
        setError(null)
      } catch (err) {
        // istekla prijava u pozadinskom osvežavanju: na prijavu, umesto da lista i broj novih tiho stoje
        if (handleSessionError(err)) return
        if (manual) toast.error('Lista nije osvežena', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      } finally {
        busyRef.current = false
        setRefreshing(false)
        setNow(Date.now())
      }
    },
    [toast],
  )

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') void refresh(false)
    }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now())
        void refresh(false)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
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
      toast.error('Nisu učitane starije porudžbine', errorMessage(err, 'Pokušajte ponovo.'))
    } finally {
      busyRef.current = false
      setLoadingMore(false)
    }
  }

  const resetFilters = () => {
    setQInput('')
    setMethod(null)
    setFrom(null)
    setTo(null)
  }

  const sumAll = counts
    ? ORDER_STATUSES.reduce((sum, s) => sum + (counts[s] || 0), 0)
    : null

  const statusOptions: SegmentOption<OrderStatusFilter>[] = [
    { value: 'aktivne', label: 'Aktivne', count: counts ? counts.aktivne : null },
  ]
  for (const s of ORDER_STATUSES) {
    statusOptions.push({ value: s, label: STATUS_META[s].label, count: counts ? counts[s] : null })
  }
  statusOptions.push({ value: 'sve', label: 'Sve', count: sumAll })

  const methodOptions: SegmentOption<MethodFilter>[] = [
    { value: 'sve', label: 'Svi načini' },
    { value: 'kurir', label: 'Kurir', icon: <Truck aria-hidden="true" /> },
    { value: 'preuzimanje', label: 'Preuzimanje', icon: <Store aria-hidden="true" /> },
  ]

  const showList = orders.length > 0
  const stale = loading && loadedKey !== filterKey
  const empty = emptyCopy(filters)
  const extra = hasExtraFilters({ status, q: qInput.trim(), method, from, to })

  return (
    <>
      <AdminPageHeader
        eyebrow="Prodaja"
        title="Porudžbine"
        description="Sve porudžbine prodavnice — od prijema do isporuke. Pakovanje se radi u Pultu."
        actions={
          <>
            <Link href="/pult" className={buttonClasses('secondary', 'md')}>
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Otvori Pult
            </Link>
            <IconButton
              label="Osveži listu"
              variant="secondary"
              onClick={() => void refresh(true)}
              disabled={refreshing || loading}
              icon={<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />}
            />
          </>
        }
      />

      <section aria-label="Filteri porudžbina" className={`${ADMIN.card} p-3 sm:p-4`}>
        <SegmentedControl<OrderStatusFilter>
          value={status}
          onChange={setStatus}
          options={statusOptions}
          ariaLabel="Status porudžbine"
          className="w-full"
        />
        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
          <SearchInput
            value={qInput}
            onChange={setQInput}
            placeholder="Ime, telefon ili broj porudžbine"
            ariaLabel="Pretraga porudžbina"
          />
          <SegmentedControl<MethodFilter>
            value={method || 'sve'}
            onChange={(value) => setMethod(value === 'sve' ? null : value)}
            options={methodOptions}
            ariaLabel="Način isporuke"
            size="sm"
          />
          <fieldset className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
            <legend className="sr-only">Period porudžbine</legend>
            <label className="block min-w-0">
              <span className={`mb-1 block ${ADMIN.hint}`}>Od</span>
              <input
                type="date"
                value={from || ''}
                max={to || today || undefined}
                onChange={(event) => setFrom(event.target.value || null)}
                className={`${ADMIN.input} min-h-[44px] [color-scheme:dark]`}
              />
            </label>
            <label className="block min-w-0">
              <span className={`mb-1 block ${ADMIN.hint}`}>Do</span>
              <input
                type="date"
                value={to || ''}
                min={from || undefined}
                max={today || undefined}
                onChange={(event) => setTo(event.target.value || null)}
                className={`${ADMIN.input} min-h-[44px] [color-scheme:dark]`}
              />
            </label>
            <IconButton
              label="Poništi period"
              variant="ghost"
              disabled={!from && !to}
              onClick={() => {
                setFrom(null)
                setTo(null)
              }}
              icon={<X className="h-4 w-4" aria-hidden="true" />}
            />
          </fieldset>
        </div>
        {extra ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-cream-100/[0.06] pt-3 text-xs">
            <span className={ADMIN.subtle}>Filteri:</span>
            {qInput.trim() ? <Chip tone="sky">„{qInput.trim()}“</Chip> : null}
            {method ? (
              <Chip tone="violet" icon={method === 'kurir' ? <Truck aria-hidden="true" /> : <Store aria-hidden="true" />}>
                {method === 'kurir' ? 'Kurir' : 'Preuzimanje'}
              </Chip>
            ) : null}
            {from || to ? (
              <Chip tone="honey" icon={<Clock aria-hidden="true" />}>
                {from ? formatDate(from + 'T12:00:00') : 'početak'} – {to ? formatDate(to + 'T12:00:00') : 'danas'}
              </Chip>
            ) : null}
            <button
              type="button"
              onClick={resetFilters}
              className={`ml-auto inline-flex min-h-[44px] items-center rounded-xl px-3 font-semibold text-leaf-300 transition hover:text-leaf-200 ${ADMIN.focus}`}
            >
              Poništi filtere
            </button>
          </div>
        ) : null}
        {extra && counts ? (
          <p className={`mt-1 text-[11px] ${ADMIN.subtle}`}>Brojevi na karticama statusa su ukupni, bez filtera.</p>
        ) : null}
      </section>

      <section aria-label="Lista porudžbina" className="mt-5">
        {error && !showList ? (
          <div role="alert" className={`${ADMIN.card} flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center`}>
            <AlertCircle className="h-6 w-6 shrink-0 text-rose-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-cream-50">Porudžbine nisu učitane</p>
              <p className={`mt-1 text-sm ${ADMIN.muted}`}>{error}</p>
            </div>
            <Button variant="secondary" onClick={() => void refresh(true)} icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}>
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
              icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
              title={empty.title}
              description={empty.description}
              action={
                hasExtraFilters(filters) ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Poništi filtere
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}

        {showList ? (
          <div className={`${ADMIN.card} overflow-hidden transition-opacity duration-300 ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
            <div
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_9.5rem] gap-4 border-b border-cream-100/[0.06] px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-cream-200/45 lg:grid"
            >
              <span>Porudžbina i kupac</span>
              <span>Stavke i isporuka</span>
              <span className="text-right">Iznos</span>
            </div>
            <ul data-testid="admin-orders-table" className="divide-y divide-cream-100/[0.06]">
              {orders.map((order, index) => (
                <motion.li key={order.id} {...itemMotion(reduce, index % PAGE_SIZE)}>
                  <OrderRow order={order} now={now} />
                </motion.li>
              ))}
            </ul>
          </div>
        ) : null}

        {showList ? (
          <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
            <p className={`text-xs tabular-nums ${ADMIN.subtle}`} aria-live="polite">
              Prikazano {formatNumber(orders.length)} {plural(orders.length, 'porudžbina', 'porudžbine', 'porudžbina')}
              {updatedAt ? ` · osveženo ${timeAgo(new Date(updatedAt), now)}` : ''}
            </p>
            {hasMore ? (
              <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                Učitaj još
              </Button>
            ) : (
              <p className={`text-xs ${ADMIN.subtle}`}>To su sve porudžbine za izabrane filtere.</p>
            )}
          </div>
        ) : null}
      </section>
    </>
  )
}

function OrderRow({ order, now }: { order: StaffOrderListItem; now: number }) {
  const name = `${order.firstName} ${order.lastName}`.trim()
  const okItems = Math.max(0, order.itemCount - order.missingCount)
  const packing = order.status === 'u_pripremi' && okItems > 0
  const progress = okItems > 0 ? Math.round((Math.min(order.pickedCount, okItems) / okItems) * 100) : 0

  return (
    <Link
      href={`/admin/porudzbine/${order.code}`}
      data-testid="admin-order-row"
      data-code={String(order.code)}
      className={`group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 px-4 py-4 transition-colors hover:bg-cream-100/[0.04] sm:px-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_9.5rem] lg:items-center ${ADMIN.focus} focus-visible:ring-inset focus-visible:ring-offset-0`}
    >
      <div className="col-start-1 row-start-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-bold tracking-wide text-cream-50">{orderCodeLabel(order.code)}</span>
          <StatusBadge status={order.status} method={order.deliveryMethod} theme="dark" size="sm" pulse={order.status === 'nova'} />
        </div>
        <p className="mt-1 truncate text-[15px] font-semibold text-cream-100">{name || 'Kupac bez imena'}</p>
        <p className={`truncate text-xs ${ADMIN.muted}`}>
          {order.deliveryMethod === 'kurir' ? order.city || 'Grad nije upisan' : 'Lično preuzimanje u radnji'}
        </p>
      </div>

      <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 lg:col-span-1 lg:col-start-2 lg:row-start-1">
        <Chip tone="gray" icon={order.deliveryMethod === 'kurir' ? <Truck aria-hidden="true" /> : <Store aria-hidden="true" />}>
          {order.deliveryMethod === 'kurir' ? 'Kurir' : 'Preuzimanje'}
        </Chip>
        <Chip tone="gray">
          {formatNumber(order.itemCount)} {plural(order.itemCount, 'artikal', 'artikla', 'artikala')}
        </Chip>
        {packing ? (
          <Chip tone="sky" title="Spakovano od artikala koji su na stanju">
            <span className="tabular-nums">
              spakovano {Math.min(order.pickedCount, okItems)}/{okItems}
            </span>
            <span aria-hidden="true" className="ml-1.5 inline-block h-1.5 w-10 overflow-hidden rounded-full bg-sky-400/20 align-middle">
              <span className="block h-full rounded-full bg-sky-300" style={{ width: `${progress}%` }} />
            </span>
          </Chip>
        ) : null}
        {order.missingCount > 0 ? (
          <Chip tone="rose" icon={<AlertCircle aria-hidden="true" />}>
            nema {order.missingCount}
          </Chip>
        ) : null}
        {order.hasWeighted ? (
          <Chip tone="honey" icon={<Scale aria-hidden="true" />} title="Ima artikle na meru — iznos se menja posle merenja">
            na meru
          </Chip>
        ) : null}
        {order.note ? (
          <Chip tone="violet" icon={<MessageCircle aria-hidden="true" />} title={order.note}>
            napomena
          </Chip>
        ) : null}
        {order.assignedToName ? (
          <Chip tone="leaf" icon={<User aria-hidden="true" />} title="Zadužena za pakovanje">
            {order.assignedToName}
          </Chip>
        ) : null}
      </div>

      <div className="col-start-2 row-start-1 flex items-start justify-end gap-2 text-right lg:col-start-3">
        <div>
          <p className="text-[15px] font-bold tabular-nums text-cream-50">{formatRsd(order.total)}</p>
          <p className={`mt-0.5 text-xs ${ADMIN.subtle}`}>
            <time dateTime={order.createdAt} title={formatDateTime(order.createdAt)}>
              {timeAgo(order.createdAt, now)}
            </time>
          </p>
        </div>
        <ChevronRight
          className="mt-0.5 h-4 w-4 shrink-0 text-cream-200/30 transition group-hover:translate-x-0.5 group-hover:text-cream-100/70"
          aria-hidden="true"
        />
      </div>
    </Link>
  )
}
