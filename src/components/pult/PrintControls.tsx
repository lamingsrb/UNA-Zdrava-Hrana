'use client'

// Štampa otpremnice: dugme „Štampaj" i automatsko otvaranje dijaloga za štampu jednom (?print=1).
import { Printer } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { pultButton } from './shared'

export function PrintButton({ className = '' }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={pultButton('primary', className)}>
      <Printer className="h-5 w-5" aria-hidden="true" />
      Štampaj
    </button>
  )
}

export function AutoPrint({ enabled }: { enabled: boolean }) {
  const done = useRef(false)
  useEffect(() => {
    if (!enabled || done.current) return
    // kratko čekanje da se fontovi i raspored smire pre dijaloga za štampu
    const timer = window.setTimeout(() => {
      if (done.current) return
      done.current = true
      try {
        window.print()
      } catch {
        // pregledač bez štampe (npr. ugrađeni prikaz) — dugme „Štampaj" ostaje
      }
      // ?print=1 skidamo iz adrese da osvežavanje strane ne otvori dijalog ponovo
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('print')
        window.history.replaceState(window.history.state, '', url.pathname + url.search)
      } catch {
        // nije presudno
      }
    }, 400)
    return () => window.clearTimeout(timer)
  }, [enabled])
  return null
}
