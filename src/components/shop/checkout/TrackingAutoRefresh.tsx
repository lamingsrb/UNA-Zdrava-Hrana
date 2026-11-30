'use client'

// Osvežava serverski prikaz porudžbine na svakih 30 s dok je kartica vidljiva, i odmah kada se
// kupac vrati na karticu ili se veza vrati. Prikazuje se samo dok porudžbina nije završena.
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

export function TrackingAutoRefresh({ intervalMs = 30000 }: { intervalMs?: number }) {
  const router = useRouter()
  const lastRef = useRef(0)

  useEffect(() => {
    lastRef.current = Date.now()

    function refresh() {
      lastRef.current = Date.now()
      router.refresh()
    }

    function visible(): boolean {
      return document.visibilityState === 'visible'
    }

    const timer = window.setInterval(() => {
      if (visible()) refresh()
    }, intervalMs)

    // povratak na karticu: osveži ako je prošlo bar pola intervala (bez niza zahteva pri brzom prebacivanju)
    function onWake() {
      if (visible() && Date.now() - lastRef.current > intervalMs / 2) refresh()
    }

    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('online', onWake)
    }
  }, [router, intervalMs])

  return null
}
