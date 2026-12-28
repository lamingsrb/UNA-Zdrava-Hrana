'use client'

// Osvežava serverski prikaz strane dok je kartica vidljiva, i odmah kada se kupac vrati na karticu ili se veza
// vrati. Ono što je kupac otvorio ili upisao ostaje. Prikazuje se samo dok ima šta da se promeni: porudžbina koja
// nije završena, prodavnica koja još ne prima porudžbine.
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

export function AutoRefresh({ intervalMs = 30000 }: { intervalMs?: number }) {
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
