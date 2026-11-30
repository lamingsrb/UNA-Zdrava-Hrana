'use client'

// Učitavanje statistike za Pregled: podaci za prvi period stižu sa servera, ostali periodi se pamte
// dok je stranica otvorena. Tiho osvežavanje na 60 s dok je kartica vidljiva (i odmah po povratku),
// poslednji ispravni podaci ostaju na ekranu kada osvežavanje ne uspe, a istekla sesija zaustavlja
// dalje zahteve.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdminStats, StatsPeriod } from '@/lib/shop/admin/stats'
import { apiGet, isAbortError, isShopApiError } from '@/lib/shop/api-client'

export const STATS_REFRESH_MS = 60000
/** povratak na karticu osvežava samo ako su podaci stariji od ovoga */
const STALE_ON_FOCUS_MS = 15000

type InFlight = 'none' | 'foreground' | 'background'

export interface StatsState {
  /** poslednji prikazani podaci (dok stiže novi period, ovo su podaci prethodnog) */
  data: AdminStats | null
  /** prvo učitavanje — još nema nikakvih podataka */
  loading: boolean
  /** izabran je drugi period, a njegovi podaci još stižu */
  switching: boolean
  /** osvežavanje prikazanog perioda je u toku */
  refreshing: boolean
  /** poslednja greška (null kada je poslednji zahtev uspeo) */
  error: unknown
  /** sesija je istekla ili nalog više nema pristup — osvežavanje je zaustavljeno */
  sessionExpired: boolean
  reload: () => void
}

export function useStats(period: StatsPeriod, initialData: AdminStats | null): StatsState {
  const cacheRef = useRef<{ [period: string]: AdminStats } | null>(null)
  if (cacheRef.current === null) {
    cacheRef.current = {}
    if (initialData) cacheRef.current[initialData.period] = initialData
  }

  const [data, setData] = useState<AdminStats | null>(initialData)
  const [inFlight, setInFlight] = useState<InFlight>(
    initialData && initialData.period === period ? 'none' : 'foreground',
  )
  const [error, setError] = useState<unknown>(null)
  const [sessionExpired, setSessionExpired] = useState(false)

  const controllerRef = useRef<AbortController | null>(null)
  const periodRef = useRef(period)
  periodRef.current = period
  const expiredRef = useRef(false)
  const lastLoadRef = useRef<number>(initialData ? Date.now() : 0)
  const firstRunRef = useRef(true)

  const load = useCallback(async (target: StatsPeriod, background: boolean) => {
    if (expiredRef.current) return
    // pozadinsko osvežavanje ne prekida zahtev koji je već u toku
    if (background && controllerRef.current) return
    if (controllerRef.current) controllerRef.current.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setInFlight(background ? 'background' : 'foreground')
    try {
      const next = await apiGet<AdminStats>(`/api/admin/statistika?period=${target}`, controller.signal)
      if (controller.signal.aborted) return
      if (cacheRef.current) cacheRef.current[target] = next
      lastLoadRef.current = Date.now()
      if (periodRef.current === target) {
        setData(next)
        setError(null)
      }
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return
      if (isShopApiError(err) && (err.status === 401 || err.status === 403)) {
        expiredRef.current = true
        setSessionExpired(true)
      }
      setError(err)
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setInFlight('none')
      }
    }
  }, [])

  // promena perioda: zapamćeni podaci se prikazuju odmah i tiho proveravaju, a novi se učitavaju
  // dok stari ostaju na ekranu (prigušeno)
  useEffect(() => {
    const cached = cacheRef.current ? cacheRef.current[period] : undefined
    if (firstRunRef.current) {
      firstRunRef.current = false
      if (cached) return
    }
    if (cached) setData(cached)
    void load(period, false)
  }, [period, load])

  useEffect(() => {
    return () => {
      if (controllerRef.current) controllerRef.current.abort()
    }
  }, [])

  useEffect(() => {
    if (sessionExpired) return
    const tick = () => {
      if (document.visibilityState === 'visible') void load(periodRef.current, true)
    }
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastLoadRef.current >= STALE_ON_FOCUS_MS) void load(periodRef.current, true)
    }
    const timer = window.setInterval(tick, STATS_REFRESH_MS)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [load, sessionExpired])

  const reload = useCallback(() => {
    void load(periodRef.current, false)
  }, [load])

  const showsCurrent = data !== null && data.period === period
  return {
    data,
    loading: data === null && inFlight !== 'none',
    switching: data !== null && !showsCurrent,
    refreshing: showsCurrent && inFlight !== 'none',
    error,
    sessionExpired,
    reload,
  }
}
