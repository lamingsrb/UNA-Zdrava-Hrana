'use client'

// Klijentski hook-ovi za Kontrolnu tablu i Pult.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { apiGet, isAbortError } from '@/lib/shop/api-client'
import { handleSessionError } from './session'

/** zaglavljen GET (npr. pri promeni Wi-Fi mreže) se prekida, da ne blokira pozadinsko osvežavanje */
const REQUEST_TIMEOUT_MS = 15000

export interface ApiDataState<T> {
  data: T | null
  /** poslednja greška (ShopApiError ili druga); null kada je poslednji zahtev uspeo */
  error: unknown
  /** prvo učitavanje — još nema podataka */
  loading: boolean
  /** osvežavanje u pozadini — prethodni podaci se i dalje prikazuju */
  refreshing: boolean
  /** Date.now() poslednjeg uspešnog učitavanja */
  updatedAt: number | null
  reload: () => Promise<void>
  /** lokalna izmena podataka (npr. posle uspešnog PATCH-a) bez novog zahteva */
  setData: (value: SetStateAction<T | null>) => void
}

/**
 * GET zahtev sa otkazivanjem i opcionim periodičnim osvežavanjem.
 * path === null → ne učitava ništa. Promena path-a zadržava prethodne podatke dok stižu novi.
 * refreshMs osvežava samo dok je kartica vidljiva i odmah po povratku na karticu.
 * initial su podaci koje je već poslao server uz stranu; odmah se osveže u pozadini.
 */
export function useApiData<T>(path: string | null, options: { refreshMs?: number; initial?: T | null } = {}): ApiDataState<T> {
  const [data, setDataState] = useState<T | null>(options.initial || null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(path) && !options.initial)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const pathRef = useRef(path)
  pathRef.current = path
  const hasDataRef = useRef(Boolean(options.initial))

  const load = useCallback(async (background: boolean) => {
    const current = pathRef.current
    if (!current) return
    // pozadinsko osvežavanje ne prekida zahtev koji je već u toku
    if (background && controllerRef.current) return
    if (controllerRef.current) controllerRef.current.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS)
    if (hasDataRef.current) setRefreshing(true)
    else setLoading(true)
    try {
      const result = await apiGet<T>(current, controller.signal)
      if (controller.signal.aborted) return
      hasDataRef.current = true
      setDataState(result)
      setError(null)
      setUpdatedAt(Date.now())
    } catch (err) {
      if (timedOut) {
        setError(new Error('Zahtev je trajao predugo.'))
        return
      }
      if (controller.signal.aborted || isAbortError(err)) return
      setError(err)
      // istekla prijava i u pozadinskom osvežavanju vodi na prijavu (ekran se ne zamrzava tiho)
      handleSessionError(err)
    } finally {
      window.clearTimeout(timer)
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!path) {
      setLoading(false)
      setRefreshing(false)
      return
    }
    void load(false)
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort()
        controllerRef.current = null
      }
    }
  }, [path, load])

  const refreshMs = options.refreshMs || 0
  useEffect(() => {
    if (!path || refreshMs <= 0) return
    const tick = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    const timer = window.setInterval(tick, refreshMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [path, refreshMs, load])

  const reload = useCallback(() => load(false), [load])

  const setData = useCallback((value: SetStateAction<T | null>) => {
    setDataState((previous) => {
      const next = typeof value === 'function' ? (value as (prev: T | null) => T | null)(previous) : value
      if (next !== null) hasDataRef.current = true
      return next
    })
  }, [])

  return { data, error, loading, refreshing, updatedAt, reload, setData }
}

/**
 * Upozorenje pre napuštanja stranice sa nesačuvanim izmenama: zatvaranje ili osvežavanje kartice
 * (beforeunload) i klik na link unutar aplikacije (Next Link ne okida beforeunload).
 * skipRef.current = true isključuje upozorenje (npr. odmah posle čuvanja ili brisanja).
 */
export function useLeaveGuard(
  dirty: boolean,
  skipRef?: { current: boolean },
  message = 'Imate nesačuvane izmene. Napustiti stranicu bez čuvanja?',
): void {
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (skipRef && skipRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    const onClick = (event: MouseEvent) => {
      if (skipRef && skipRef.current) return
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target as Element | null
      const anchor =
        target && typeof target.closest === 'function' ? (target.closest('a[href]') as HTMLAnchorElement | null) : null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      let url: URL
      try {
        url = new URL(anchor.href, window.location.href)
      } catch {
        return
      }
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      // capture faza na document-u: odbijen klik ne stiže do Next Link-a
      if (!window.confirm(message)) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty, skipRef, message])
}

/** Vrednost koja kasni za ulazom (pretraga dok se kuca). */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/**
 * Omotač za async radnju (čuvanje, promena statusa): pending za spinner, blokira dvostruki klik.
 * run() vraća rezultat ili undefined ako je radnja već u toku; greške se prosleđuju pozivaocu.
 */
export function useAsyncAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const busyRef = useRef(false)

  const run = useCallback(async (...args: A): Promise<R | undefined> => {
    if (busyRef.current) return undefined
    busyRef.current = true
    setPending(true)
    try {
      return await fnRef.current(...args)
    } finally {
      busyRef.current = false
      setPending(false)
    }
  }, [])

  return { run, pending }
}
