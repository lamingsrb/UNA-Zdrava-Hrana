'use client'

// Štampa: dugme i automatsko otvaranje dijaloga jednom (?print=1). Za adresnice se posle štampe
// beleži da su odštampane.
import { Printer } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { apiPost } from '@/lib/shop/api-client'
import { pultButton } from '../shared'

export function PrintControls({ auto, shipmentIds = [] }: { auto: boolean; shipmentIds?: string[] }) {
  const done = useRef(false)

  useEffect(() => {
    if (!shipmentIds.length) return
    const onAfterPrint = () => {
      apiPost('/api/pult/adresnice', { shipmentIds }).catch(() => {
        // oznaka je samo podsetnik; adresnica je već odštampana
      })
    }
    window.addEventListener('afterprint', onAfterPrint)
    return () => window.removeEventListener('afterprint', onAfterPrint)
  }, [shipmentIds])

  useEffect(() => {
    if (!auto || done.current) return
    // kratko čekanje da se fontovi i raspored smire pre dijaloga za štampu
    const timer = window.setTimeout(() => {
      if (done.current) return
      done.current = true
      // ?print=1 se skida iz adrese da osvežavanje strane ne otvori dijalog ponovo
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('print')
        window.history.replaceState(window.history.state, '', url.pathname + url.search)
      } catch {
        // nije presudno
      }
      try {
        window.print()
      } catch {
        // pregledač bez štampe (npr. ugrađeni prikaz): dugme „Štampaj" ostaje
      }
    }, 400)
    return () => window.clearTimeout(timer)
  }, [auto])

  return (
    <button type="button" onClick={() => window.print()} className={pultButton('primary')}>
      <Printer className="h-5 w-5" aria-hidden="true" />
      Štampaj
    </button>
  )
}
