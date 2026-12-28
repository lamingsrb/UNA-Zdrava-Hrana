'use client'

// Tabla porudžbina UNA Pulta: kartice po koracima sa živim brojevima, pretraga i porudžbine.
// Osvežava se sama na 10 s dok je kartica pregledača vidljiva, i odmah po povratku na nju.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Loader2, PackageCheck, Search, Truck, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useDebouncedValue } from '@/components/admin/ui'
import { apiGet, errorMessage, isAbortError, withQuery } from '@/lib/shop/api-client'
import { plural } from '@/lib/shop/format'
import { ORDER_STATUSES } from '@/lib/shop/order-status'
import type { StaffOrderCounts, StaffOrderListItem } from '@/lib/shop/types'
import { BoardSkeleton } from './BoardSkeleton'
import { CountUp } from './CountUp'
import { OrderCard } from './OrderCard'
import { usePultLive, useServerNow, type PultOrdersResponse } from './PultLiveProvider'
import { PushPrompt } from '@/components/staff/PushPanel'
import { SoundPrompt } from './SoundToggle'
import { handleAuthError } from './client'
import {
  ORDERS_API,
  PULT_COURIER,
  PULT_FOCUS,
  PULT_HOME,
  PULT_INPUT,
  PULT_TABS,
  PULT_TAB_EVENT,
  isPultTab,
  pultButton,
  pultTabDef,
  type PultTab,
} from './shared'

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]
const PAGE = 50
const MAX = 200
const REFRESH_MS = 10000
/** pozadinsko osvežavanje ne češće od ovoga (fokus + vidljivost stižu zajedno) */
const MIN_GAP_MS = 2500
/** zaglavljen zahtev se prekida posle ovoliko ms (osvežavanje table nastavlja sledećim krugom) */
const REQUEST_TIMEOUT_MS = 15000

/**
 * reset — promena kartice/pretrage · refresh — tajmer, fokus, povratak na karticu ·
 * sync — promenio se broj u zaglavlju · manual — dugme „Osveži" · more — „Učitaj još"
 */
type LoadMode = 'reset' | 'refresh' | 'sync' | 'manual' | 'more'

function countFor(counts: StaffOrderCounts | null, tab: PultTab): number | null {
  if (!counts) return null
  if (tab === 'sve') {
    let sum = 0
    for (const status of ORDER_STATUSES) sum += counts[status]
    return sum
  }
  return counts[tab]
}

function mergeById(current: StaffOrderListItem[], more: StaffOrderListItem[]): StaffOrderListItem[] {
  const seen: Record<string, true> = {}
  const out = current.slice()
  for (const order of current) seen[order.id] = true
  for (const order of more) {
    if (seen[order.id]) continue
    seen[order.id] = true
    out.push(order)
  }
  return out
}

export function PultBoard({ initialTab }: { initialTab: PultTab }) {
  const live = usePultLive()
  const { report } = live
  const reduce = useReducedMotion()
  const now = useServerNow(30000)

  const [tab, setTab] = useState<PultTab>(initialTab)
  const [query, setQuery] = useState('')
  const q = useDebouncedValue(query.trim(), 300)
  const [orders, setOrders] = useState<StaffOrderListItem[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState<string | null>(null)
  const [busyMode, setBusyMode] = useState<LoadMode | null>(null)
  const [loadedQuery, setLoadedQuery] = useState('')

  const stateRef = useRef({ tab, q })
  stateRef.current = { tab, q }
  const ordersRef = useRef<StaffOrderListItem[] | null>(null)
  const inflightRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)
  const lastCountRef = useRef<number | null>(null)
  const lastLoadRef = useRef(0)
  const queuedRef = useRef(false)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const load = useCallback(
    (mode: LoadMode) => {
      const current = stateRef.current
      const background = mode === 'refresh' || mode === 'sync'
      if (inflightRef.current && (background || mode === 'more')) {
        // zahtev je već u toku; promenjen broj proveravamo odmah posle njega
        if (mode === 'sync') queuedRef.current = true
        return
      }
      if (mode === 'refresh' && Date.now() - lastLoadRef.current < MIN_GAP_MS) return
      if (inflightRef.current) inflightRef.current.abort()
      const controller = new AbortController()
      inflightRef.current = controller
      seqRef.current += 1
      const seq = seqRef.current
      queuedRef.current = false

      const def = pultTabDef(current.tab)
      const loaded = ordersRef.current ? ordersRef.current.length : 0
      let limit = PAGE
      let offset = 0
      if (background || mode === 'manual') limit = Math.min(MAX, Math.max(PAGE, loaded))
      if (mode === 'more') {
        limit = Math.min(PAGE, MAX - loaded)
        offset = loaded
      }
      if (limit <= 0) {
        inflightRef.current = null
        return
      }
      if (!background) setBusyMode(mode)

      // zaglavljen zahtev (npr. pri promeni Wi-Fi mreže) ne sme trajno da blokira osvežavanje table
      let timedOut = false
      const timer = window.setTimeout(() => {
        timedOut = true
        controller.abort()
      }, REQUEST_TIMEOUT_MS)

      apiGet<PultOrdersResponse>(
        withQuery(ORDERS_API, {
          status: def.query,
          q: current.q || undefined,
          order: def.order,
          limit,
          offset: offset || undefined,
        }),
        controller.signal,
      )
        .then((data) => {
          if (seq !== seqRef.current) return
          const list = mode === 'more' && ordersRef.current ? mergeById(ordersRef.current, data.orders) : data.orders
          ordersRef.current = list
          setOrders(list)
          setLoadedQuery(current.q)
          setHasMore(data.orders.length === limit && list.length < MAX)
          setError(null)
          setStale(null)
          lastLoadRef.current = Date.now()
          lastCountRef.current = countFor(data.counts, current.tab)
          report({
            counts: data.counts,
            serverTime: data.serverTime,
            // provajderu šaljemo spisak novih samo kad je sigurno ceo (zvuk za novu porudžbinu)
            novaOrders:
              current.tab === 'nova' && !current.q && mode !== 'more' && data.orders.length < limit ? data.orders : undefined,
          })
        })
        .catch((err) => {
          if (seq !== seqRef.current) return
          if (isAbortError(err) && !timedOut) return
          if (handleAuthError(err)) return
          const message = timedOut
            ? 'Veza je spora — porudžbine trenutno ne mogu da se osveže.'
            : errorMessage(err, 'Porudžbine trenutno ne mogu da se učitaju.')
          if (ordersRef.current) setStale(message)
          else setError(message)
        })
        .then(() => {
          window.clearTimeout(timer)
          if (seq !== seqRef.current) return
          inflightRef.current = null
          setBusyMode(null)
          if (queuedRef.current) {
            queuedRef.current = false
            loadRef.current('sync')
          }
        })
    },
    [report],
  )
  const loadRef = useRef(load)
  loadRef.current = load

  const selectTab = useCallback((next: PultTab) => {
    if (stateRef.current.tab === next) return
    // odgovor za prethodnu karticu više ne sme da stigne na ekran
    seqRef.current += 1
    if (inflightRef.current) inflightRef.current.abort()
    inflightRef.current = null
    queuedRef.current = false
    ordersRef.current = null
    lastCountRef.current = null
    setOrders(null)
    setHasMore(false)
    setError(null)
    setStale(null)
    setBusyMode(null)
    setTab(next)
  }, [])

  // promena kartice ili pretrage → novo učitavanje
  useEffect(() => {
    load('reset')
  }, [tab, q, load])

  // prekid zahteva pri napuštanju table
  useEffect(
    () => () => {
      seqRef.current += 1
      if (inflightRef.current) inflightRef.current.abort()
      inflightRef.current = null
    },
    [],
  )

  // samostalno osvežavanje dok je kartica vidljiva
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadRef.current('refresh')
    }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadRef.current('refresh')
    }
    const onOnline = () => loadRef.current('sync')
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  // broj u zaglavlju (provajder) se promenio — npr. stigla je nova porudžbina dok je otvorena druga kartica
  const liveCount = countFor(live.counts, tab)
  useEffect(() => {
    if (liveCount === null || lastCountRef.current === null) return
    if (liveCount !== lastCountRef.current) loadRef.current('sync')
  }, [liveCount])

  // brojač „nove" u zaglavlju prebacuje tablu bez ponovnog učitavanja strane
  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail
      if (!isPultTab(detail)) return
      selectTab(detail)
      try {
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
      } catch {
        window.scrollTo(0, 0)
      }
    }
    window.addEventListener(PULT_TAB_EVENT, onTab)
    return () => window.removeEventListener(PULT_TAB_EVENT, onTab)
  }, [selectTab, reduce])

  // link sa drugom karticom (npr. „Nazad" iz porudžbine) menja prop
  useEffect(() => {
    selectTab(initialTab)
  }, [initialTab, selectTab])

  // adresa prati karticu (povratak iz porudžbine vraća na istu karticu)
  useEffect(() => {
    if (window.location.pathname !== PULT_HOME) return
    const url = tab === 'nova' ? PULT_HOME : `${PULT_HOME}?tab=${tab}`
    if (window.location.pathname + window.location.search === url) return
    try {
      window.history.replaceState(window.history.state, '', url)
    } catch {
      // nije presudno
    }
  }, [tab])

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1
    if (event.key === 'ArrowRight') next = (index + 1) % PULT_TABS.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + PULT_TABS.length) % PULT_TABS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = PULT_TABS.length - 1
    if (next < 0) return
    event.preventDefault()
    selectTab(PULT_TABS[next].key)
    const el = tabRefs.current[next]
    if (el) el.focus()
  }

  const def = pultTabDef(tab)
  const counts = live.counts
  const searching = busyMode === 'reset' && orders !== null
  const resultCount = orders ? orders.length : 0
  const announce =
    orders && loadedQuery
      ? `${resultCount}${hasMore ? '+' : ''} ${plural(resultCount, 'rezultat', 'rezultata', 'rezultata')} za „${loadedQuery}"`
      : ''
  const inPrep = counts ? counts.u_pripremi : 0
  const forCourier = counts ? counts.zaKurira : 0

  let body
  if (orders === null) {
    body = error ? (
      <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-honey-100 text-honey-800">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-4 max-w-md text-lg font-bold text-forest-900">{error}</p>
        <button
          type="button"
          onClick={() => load('manual')}
          disabled={busyMode === 'manual'}
          className={pultButton('primary', 'mt-6 w-full sm:w-auto')}
        >
          {busyMode === 'manual' ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Pokušaj ponovo
        </button>
      </div>
    ) : (
      <BoardSkeleton />
    )
  } else if (orders.length === 0) {
    let title = def.empty
    let hint = def.emptyHint
    let action: { label: string; tab: PultTab } | null = null
    if (loadedQuery) {
      title = `Nema rezultata za „${loadedQuery}"`
      hint = 'Proverite ime, broj porudžbine (npr. UNA-1001) ili broj telefona.'
      if (tab !== 'sve') action = { label: 'Pretražite sve porudžbine', tab: 'sve' }
    } else if (tab === 'nova' && inPrep > 0) {
      title = 'Nema novih porudžbina'
      hint = `${inPrep} ${plural(inPrep, 'porudžbina je', 'porudžbine su', 'porudžbina je')} u pripremi.`
      action = { label: 'Otvori „U pripremi"', tab: 'u_pripremi' }
    }
    body = (
      <div className="flex min-h-[46vh] flex-col items-center justify-center px-6 text-center">
        <motion.span
          initial={reduce ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 20 }}
          className="flex h-20 w-20 items-center justify-center rounded-[28px] bg-leaf-100 text-leaf-700"
        >
          <PackageCheck className="h-10 w-10" strokeWidth={1.8} aria-hidden="true" />
        </motion.span>
        <h2 className="mt-5 text-xl font-extrabold leading-snug text-forest-900">{title}</h2>
        <p className="mt-1.5 max-w-sm text-[15px] leading-relaxed text-forest-900/65">{hint}</p>
        {action ? (
          <button
            type="button"
            onClick={() => selectTab(action ? action.tab : 'sve')}
            className={pultButton('secondary', 'mt-6 w-full sm:w-auto')}
          >
            {action.label}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    )
  } else {
    body = (
      <>
        <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {orders.map((order) => (
              <motion.li
                key={order.id}
                layout={reduce ? false : 'position'}
                initial={reduce ? false : { opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.98, transition: { duration: 0.2 } }}
                transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT }}
                className="min-w-0"
              >
                <OrderCard order={order} now={now} fresh={live.isFresh(order.id)} showStatus={tab === 'sve'} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {hasMore ? (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => load('more')}
              disabled={busyMode === 'more'}
              className={pultButton('secondary', 'w-full sm:w-auto')}
            >
              {busyMode === 'more' ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Učitaj još
            </button>
          </div>
        ) : null}
        {orders.length >= MAX ? (
          <p className="mt-4 text-center text-sm text-forest-900/60">Prikazano je prvih {MAX}. Suzite pretragu.</p>
        ) : null}
      </>
    )
  }

  return (
    <div data-testid="pult-board" className="space-y-3">
      <h1 className="sr-only">Porudžbine</h1>

      <div role="tablist" aria-label="Porudžbine po koraku" className="grid grid-cols-5 gap-1 rounded-[22px] bg-forest-900/[0.05] p-1">
        {PULT_TABS.map((t, index) => {
          const key = t.key
          const selected = key === tab
          const count = countFor(counts, key)
          const attention = key === 'nova' && !!count
          return (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              type="button"
              role="tab"
              id={`pult-tab-dugme-${key}`}
              aria-selected={selected}
              aria-controls="pult-tab-panel"
              tabIndex={selected ? 0 : -1}
              data-testid={`pult-tab-${key}`}
              onClick={() => selectTab(key)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={`relative flex min-h-[58px] min-w-0 flex-col items-center justify-center rounded-[18px] px-1 transition active:scale-[0.97] sm:min-h-[52px] sm:flex-row sm:gap-2 ${PULT_FOCUS} ${
                selected ? 'text-forest-900' : 'text-forest-900/60 hover:text-forest-900'
              }`}
            >
              {selected ? (
                <motion.span
                  layoutId={reduce ? undefined : 'pult-korak'}
                  className="absolute inset-0 rounded-[18px] bg-white shadow-[0_1px_6px_rgb(16_27_20/0.10)]"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              ) : null}
              <CountUp
                value={count}
                className={`relative text-lg font-extrabold leading-tight sm:order-2 sm:text-base ${
                  attention ? 'min-w-[26px] rounded-full bg-honey-400 px-1.5 text-center text-forest-950' : ''
                }`}
              />
              <span className="relative max-w-full truncate text-[11.5px] font-bold leading-tight sm:text-sm">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div role="search" className="relative">
        <label htmlFor="pult-pretraga" className="sr-only">
          Pretraga porudžbina
        </label>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-forest-900/45" aria-hidden="true" />
        <input
          id="pult-pretraga"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              setQuery('')
            }
          }}
          placeholder="Ime, broj porudžbine ili telefon"
          className={`${PULT_INPUT} min-h-[48px] appearance-none pl-12 [&::-webkit-search-cancel-button]:hidden ${query ? 'pr-20' : 'pr-4'}`}
        />
        <div className="absolute inset-y-0 right-0 flex items-center">
          {searching ? <Loader2 className="mr-1 h-5 w-5 text-forest-900/45 motion-safe:animate-spin" aria-hidden="true" /> : null}
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Obriši pretragu"
              className={`grid h-12 w-12 place-items-center rounded-2xl text-forest-900/55 transition hover:text-forest-900 ${PULT_FOCUS}`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <p role="status" className="sr-only">
          {announce}
        </p>
      </div>

      <SoundPrompt />
      {live.sound.enabled ? <PushPrompt area="/pult" /> : null}

      {tab === 'spakovana' && forCourier > 0 && !loadedQuery ? (
        <Link
          href={PULT_COURIER}
          className={`flex min-h-[56px] items-center gap-3 rounded-[20px] bg-leaf-700 px-4 text-white transition hover:bg-leaf-800 active:scale-[0.985] ${PULT_FOCUS}`}
        >
          <Truck className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">
            Predaj kuriru {forCourier} {plural(forCourier, 'paket', 'paketa', 'paketa')}
          </span>
          <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}

      {stale ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-honey-100 px-4 py-3 text-sm leading-relaxed text-honey-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <span className="font-bold">{stale}</span> Prikazani su poslednji učitani podaci.
          </p>
        </div>
      ) : null}

      <div role="tabpanel" id="pult-tab-panel" aria-labelledby={`pult-tab-dugme-${tab}`}>
        {body}
      </div>
    </div>
  )
}
