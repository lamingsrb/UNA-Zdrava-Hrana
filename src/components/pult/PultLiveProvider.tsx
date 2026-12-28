'use client'

// Živo stanje Pulta za ceo radni deo: broj novih porudžbina (zaglavlje i naslov kartice pregledača),
// otkrivanje novih porudžbina (zvuk, obaveštenje, isticanje na tabli) i podešavanje zvuka.
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiGet, isAbortError, withQuery } from '@/lib/shop/api-client'
import { formatRsd, itemsLabel, orderCodeLabel, plural } from '@/lib/shop/format'
import type { StaffOrderCounts, StaffOrderListItem } from '@/lib/shop/types'
import { createChime, type Chime } from './chime'
import { handleAuthError } from './client'
import { ORDERS_API, PULT_HOME, PULT_TAB_EVENT, methodShortLabel, pultOrderPath } from './shared'

export interface PultOrdersResponse {
  orders: StaffOrderListItem[]
  counts: StaffOrderCounts
  serverTime: string
}

export interface PultReport {
  counts: StaffOrderCounts
  serverTime: string
  /** CEO spisak porudžbina u statusu „nova" — šalje se samo kada je spisak sigurno potpun */
  novaOrders?: StaffOrderListItem[]
}

export type NotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported'

export interface PultSound {
  enabled: boolean
  supported: boolean
  unlocked: boolean
  /** zvuk je uključen ranije, ali pregledač čeka prvi dodir da bi smeo da ga pusti */
  needsGesture: boolean
  toggle: () => void
}

export interface PultLiveValue {
  counts: StaffOrderCounts | null
  /** razlika sata servera i ovog uređaja (ms) */
  serverOffset: number
  isFresh: (id: string) => boolean
  /** menja se kad stigne nova porudžbina ili istekne isticanje */
  freshVersion: number
  report: (data: PultReport) => void
  refresh: () => void
  sound: PultSound
  notifyPermission: NotifyPermission
}

const SOUND_KEY = 'una-pult-zvuk'
const VISIBLE_MS = 10000
/** sakrivena kartica: proveravamo ređe i samo ako je uključen zvuk ili obaveštenja */
const HIDDEN_MS = 30000
const FRESH_MS = 30000
/** tabla je skoro poslala ceo spisak novih — tada sopstveni krug preskačemo */
const BOARD_FEED_MS = 8000
/** dok porudžbinu niko ne preuzme, zvono se ponavlja (samo u radno vreme, da tablet ne zvoni noću) */
const REMIND_MS = 45000
const REMIND_FROM_HOUR = 7
const REMIND_TO_HOUR = 22
const TITLE_PREFIX = /^\(\d+\)\s/
const GESTURE_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']

const noop = () => undefined

const FALLBACK: PultLiveValue = {
  counts: null,
  serverOffset: 0,
  isFresh: () => false,
  freshVersion: 0,
  report: noop,
  refresh: noop,
  sound: { enabled: false, supported: false, unlocked: false, needsGesture: false, toggle: noop },
  notifyPermission: 'unsupported',
}

const PultLiveContext = createContext<PultLiveValue | null>(null)

export function usePultLive(): PultLiveValue {
  return useContext(PultLiveContext) || FALLBACK
}

/** Trenutno vreme po satu servera; null do montiranja (isti HTML na serveru i klijentu). */
export function useServerNow(intervalMs = 30000): number | null {
  const { serverOffset } = usePultLive()
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(Date.now() + serverOffset)
    tick()
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [serverOffset, intervalMs])
  return now
}

function belgradeHour(): number {
  try {
    const text = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', hour: '2-digit', hour12: false }).format(new Date())
    return Number(text)
  } catch {
    return new Date().getHours()
  }
}

interface ScreenLock {
  release: () => Promise<void>
}

function readPermission(): NotifyPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  try {
    return Notification.permission as NotifyPermission
  } catch {
    return 'unsupported'
  }
}

function sameCounts(a: StaffOrderCounts, b: StaffOrderCounts): boolean {
  return (
    a.nova === b.nova &&
    a.u_pripremi === b.u_pripremi &&
    a.spakovana === b.spakovana &&
    a.poslata === b.poslata &&
    a.isporucena === b.isporucena &&
    a.vracena === b.vracena &&
    a.otkazana === b.otkazana &&
    a.aktivne === b.aktivne &&
    a.zaKurira === b.zaKurira
  )
}

export function PultLiveProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [counts, setCounts] = useState<StaffOrderCounts | null>(null)
  const [serverOffset, setServerOffset] = useState(0)
  const [freshVersion, setFreshVersion] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [supported, setSupported] = useState(true)
  const [unlocked, setUnlocked] = useState(false)
  const [needsGesture, setNeedsGesture] = useState(false)
  const [notifyPermission, setNotifyPermission] = useState<NotifyPermission>('unsupported')

  const offsetRef = useRef(0)
  const countsAtRef = useRef(0)
  const knownRef = useRef<Record<string, true>>({})
  const baselineRef = useRef<number | null>(null)
  const freshRef = useRef<Record<string, number>>({})
  const freshTimerRef = useRef(0)
  const boardFeedRef = useRef(0)
  const soundRef = useRef(false)
  const permissionRef = useRef<NotifyPermission>('unsupported')
  const chimeRef = useRef<Chime | null>(null)
  const refreshRef = useRef<() => void>(noop)
  const disarmGestureRef = useRef<() => void>(noop)

  // ---------- obaveštenje pregledača (samo kad je kartica u pozadini; bez imena kupca) ----------
  const notify = useCallback(
    (fresh: StaffOrderListItem[]) => {
      if (permissionRef.current !== 'granted' || typeof document === 'undefined') return
      if (document.visibilityState === 'visible') return
      try {
        const first = fresh[0]
        const single = fresh.length === 1
        const title = single
          ? `Nova porudžbina ${orderCodeLabel(first.code)}`
          : `${fresh.length} ${plural(fresh.length, 'nova porudžbina', 'nove porudžbine', 'novih porudžbina')}`
        const body = single
          ? `${methodShortLabel(first.deliveryMethod)} · ${itemsLabel(first.itemCount)} · ${formatRsd(first.total)}`
          : 'Otvorite UNA Pult.'
        const notification = new Notification(title, { body, tag: single ? `una-pult-${first.code}` : 'una-pult-nove' })
        notification.onclick = () => {
          try {
            window.focus()
          } catch {
            // nije presudno
          }
          if (single) {
            router.push(pultOrderPath(first.code))
          } else {
            router.push(PULT_HOME)
            window.dispatchEvent(new CustomEvent(PULT_TAB_EVENT, { detail: 'nova' }))
          }
          notification.close()
        }
      } catch {
        // Android Chrome ne dozvoljava new Notification() bez service workera — tiho preskačemo
      }
    },
    [router],
  )

  // ---------- isticanje novih porudžbina ----------
  const expireFresh = useCallback(function expire() {
    const now = Date.now()
    const map = freshRef.current
    let next = 0
    Object.keys(map).forEach((id) => {
      if (map[id] <= now) delete map[id]
      else if (!next || map[id] < next) next = map[id]
    })
    setFreshVersion((v) => v + 1)
    window.clearTimeout(freshTimerRef.current)
    if (next) freshTimerRef.current = window.setTimeout(expire, next - now + 50)
  }, [])

  const ingest = useCallback(
    (orders: StaffOrderListItem[], serverTime: string) => {
      const known = knownRef.current
      if (baselineRef.current === null) {
        // prvo učitavanje: sve postojeće su „viđene", bez zvuka
        const st = Date.parse(serverTime)
        baselineRef.current = (isFinite(st) ? st : Date.now()) - 60000
        orders.forEach((o) => {
          known[o.id] = true
        })
        return
      }
      const baseline = baselineRef.current
      const fresh: StaffOrderListItem[] = []
      orders.forEach((o) => {
        if (known[o.id]) return
        known[o.id] = true
        const created = Date.parse(o.createdAt)
        // starije porudžbine vraćene u „nove" (Vrati korak) ne zvone
        if (isFinite(created) && created >= baseline) fresh.push(o)
      })
      if (!fresh.length) return
      const until = Date.now() + FRESH_MS
      fresh.forEach((o) => {
        freshRef.current[o.id] = until
      })
      window.clearTimeout(freshTimerRef.current)
      freshTimerRef.current = window.setTimeout(expireFresh, FRESH_MS + 50)
      setFreshVersion((v) => v + 1)
      if (soundRef.current && chimeRef.current) chimeRef.current.play()
      notify(fresh)
    },
    [expireFresh, notify],
  )

  const applyReport = useCallback(
    (data: PultReport) => {
      const st = Date.parse(data.serverTime)
      if (isFinite(st)) {
        // stariji odgovor ne sme da pregazi noviji broj
        if (st >= countsAtRef.current) {
          countsAtRef.current = st
          setCounts((prev) => (prev && sameCounts(prev, data.counts) ? prev : data.counts))
        }
        const offset = st - Date.now()
        if (Math.abs(offset - offsetRef.current) > 2000) {
          offsetRef.current = offset
          setServerOffset(offset)
        }
      } else {
        setCounts((prev) => (prev && sameCounts(prev, data.counts) ? prev : data.counts))
      }
      if (data.novaOrders) ingest(data.novaOrders, data.serverTime)
    },
    [ingest],
  )

  const report = useCallback(
    (data: PultReport) => {
      if (data.novaOrders) boardFeedRef.current = Date.now()
      applyReport(data)
    },
    [applyReport],
  )

  // ---------- sopstveno osvežavanje broja novih (radi i van table, npr. na ekranu porudžbine) ----------
  useEffect(() => {
    let stopped = false
    let timer = 0
    let controller: AbortController | null = null
    let lastRun = 0

    const delay = (): number | null => {
      if (document.visibilityState === 'visible') return VISIBLE_MS
      return soundRef.current || permissionRef.current === 'granted' ? HIDDEN_MS : null
    }
    const schedule = (ms?: number) => {
      window.clearTimeout(timer)
      if (stopped) return
      const d = ms === undefined ? delay() : ms
      if (d !== null) timer = window.setTimeout(() => run(false), d)
    }
    const run = (force: boolean) => {
      if (stopped) return
      const now = Date.now()
      if (!force && (now - lastRun < 1500 || now - boardFeedRef.current < BOARD_FEED_MS)) {
        schedule()
        return
      }
      if (controller) controller.abort()
      const mine = new AbortController()
      controller = mine
      lastRun = now
      apiGet<PultOrdersResponse>(withQuery(ORDERS_API, { status: 'nova', order: 'newest', limit: 50 }), mine.signal)
        .then((data) => {
          if (stopped || controller !== mine) return
          applyReport({ counts: data.counts, serverTime: data.serverTime, novaOrders: data.orders })
        })
        .catch((err) => {
          if (stopped || isAbortError(err)) return
          // ostale greške: tiho, sledeći krug pokušava ponovo
          handleAuthError(err)
        })
        .then(() => {
          if (controller !== mine) return
          controller = null
          schedule()
        })
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') run(false)
      else schedule()
    }
    const onFocus = () => run(false)
    const onOnline = () => run(true)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    refreshRef.current = () => run(true)
    // prvi krug malo kasnije: tabla obično odmah pošalje svoj spisak
    schedule(700)

    return () => {
      stopped = true
      window.clearTimeout(timer)
      if (controller) controller.abort()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      refreshRef.current = noop
    }
  }, [applyReport])

  useEffect(() => () => window.clearTimeout(freshTimerRef.current), [])

  // ---------- "(N) " ispred naslova kartice pregledača ----------
  const novaCount = counts ? counts.nova : null
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(TITLE_PREFIX, '')
      const want = novaCount ? `(${novaCount}) ${base}` : base
      if (document.title !== want) document.title = want
    }
    apply()
    // Next.js menja <title> pri navigaciji — prefiks vraćamo odmah
    let observer: MutationObserver | null = null
    try {
      observer = new MutationObserver(apply)
      observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    } catch {
      observer = null
    }
    return () => {
      if (observer) observer.disconnect()
      const base = document.title.replace(TITLE_PREFIX, '')
      if (document.title !== base) document.title = base
    }
  }, [novaCount])

  // ---------- ponavljanje zvona i budan ekran ----------
  useEffect(() => {
    if (!soundEnabled || !novaCount) return
    const timer = window.setInterval(() => {
      const hour = belgradeHour()
      if (hour < REMIND_FROM_HOUR || hour >= REMIND_TO_HOUR) return
      if (chimeRef.current) chimeRef.current.play()
    }, REMIND_MS)
    return () => window.clearInterval(timer)
  }, [soundEnabled, novaCount])

  // tablet na pultu ne sme da zaspi: uspavan ekran ne osvežava porudžbine i ne zvoni
  useEffect(() => {
    if (!soundEnabled) return
    const nav = navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<ScreenLock> } }
    if (!nav.wakeLock) return
    const api = nav.wakeLock
    let stopped = false
    let lock: ScreenLock | null = null
    const hold = () => {
      if (document.visibilityState !== 'visible') return
      api.request('screen').then((next) => {
        if (stopped) next.release().catch(noop)
        else lock = next
      }, noop)
    }
    hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', hold)
      if (lock) lock.release().catch(noop)
    }
  }, [soundEnabled])

  // ---------- zvuk ----------
  useEffect(() => {
    const chime = createChime()
    chimeRef.current = chime
    setSupported(chime.supported)
    const permission = readPermission()
    permissionRef.current = permission
    setNotifyPermission(permission)

    let stored = false
    try {
      stored = window.localStorage.getItem(SOUND_KEY) === '1'
    } catch {
      stored = false
    }

    let armed = false
    const disarm = () => {
      if (!armed) return
      armed = false
      GESTURE_EVENTS.forEach((name) => window.removeEventListener(name, unlockOnGesture, true))
    }
    // zvuk je uključen ranije: pregledač ga pušta tek posle prvog dodira na stranici
    const unlockOnGesture = () => {
      chime.unlock().then((ok) => {
        if (!ok || chimeRef.current !== chime) return
        setUnlocked(true)
        setNeedsGesture(false)
        disarm()
      })
    }
    if (stored && chime.supported) {
      soundRef.current = true
      setSoundEnabled(true)
      setNeedsGesture(true)
      armed = true
      GESTURE_EVENTS.forEach((name) => window.addEventListener(name, unlockOnGesture, true))
    }
    disarmGestureRef.current = disarm

    return () => {
      disarm()
      disarmGestureRef.current = noop
      chime.close()
      if (chimeRef.current === chime) chimeRef.current = null
    }
  }, [])

  const toggle = useCallback(() => {
    const chime = chimeRef.current
    if (!chime || !chime.supported) return
    if (soundRef.current) {
      soundRef.current = false
      setSoundEnabled(false)
      setNeedsGesture(false)
      disarmGestureRef.current()
      try {
        window.localStorage.setItem(SOUND_KEY, '0')
      } catch {
        // privatni režim: važi do zatvaranja stranice
      }
      return
    }
    soundRef.current = true
    setSoundEnabled(true)
    disarmGestureRef.current()
    try {
      window.localStorage.setItem(SOUND_KEY, '1')
    } catch {
      // privatni režim: važi do zatvaranja stranice
    }
    // oba poziva moraju da budu u istom dodiru: zvuk i dozvola za obaveštenja
    const unlocking = chime.unlock()
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        const asked = Notification.requestPermission()
        if (asked && typeof asked.then === 'function') {
          asked.then((perm) => {
            permissionRef.current = perm as NotifyPermission
            setNotifyPermission(perm as NotifyPermission)
          }, noop)
        }
      }
    } catch {
      // stariji pregledači: bez obaveštenja
    }
    unlocking.then((ok) => {
      setUnlocked(ok)
      setNeedsGesture(!ok)
      // kratak signal kao potvrda da zvuk radi
      if (ok) chime.play()
    })
  }, [])

  const isFresh = useCallback((id: string) => {
    const until = freshRef.current[id]
    return !!until && until > Date.now()
  }, [])

  const refresh = useCallback(() => refreshRef.current(), [])

  const value = useMemo<PultLiveValue>(
    () => ({
      counts,
      serverOffset,
      isFresh,
      freshVersion,
      report,
      refresh,
      sound: { enabled: soundEnabled, supported, unlocked, needsGesture, toggle },
      notifyPermission,
    }),
    [counts, serverOffset, isFresh, freshVersion, report, refresh, soundEnabled, supported, unlocked, needsGesture, toggle, notifyPermission],
  )

  return <PultLiveContext.Provider value={value}>{children}</PultLiveContext.Provider>
}
