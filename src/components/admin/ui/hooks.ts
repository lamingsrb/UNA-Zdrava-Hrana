'use client'

// Klijentski hook-ovi za Kontrolnu tablu i Pult.
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react'
import { apiGet, isAbortError } from '@/lib/shop/api-client'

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
 */
export function useApiData<T>(path: string | null, options: { refreshMs?: number } = {}): ApiDataState<T> {
  const [data, setDataState] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(path))
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const pathRef = useRef(path)
  pathRef.current = path
  const hasDataRef = useRef(false)

  const load = useCallback(async (background: boolean) => {
    const current = pathRef.current
    if (!current) return
    // pozadinsko osvežavanje ne prekida zahtev koji je već u toku
    if (background && controllerRef.current) return
    if (controllerRef.current) controllerRef.current.abort()
    const controller = new AbortController()
    controllerRef.current = controller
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
      if (controller.signal.aborted || isAbortError(err)) return
      setError(err)
    } finally {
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
