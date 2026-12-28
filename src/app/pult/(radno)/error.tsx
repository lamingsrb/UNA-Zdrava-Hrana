'use client'

// Neočekivana greška u radnom delu Pulta: kratka poruka i dugme za ponovni pokušaj (bez sirove 500).
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { PultMessage } from '@/components/pult/PultMessage'
import { pultButton } from '@/components/pult/shared'

export default function PultError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[pult] greška na strani:', error.digest || error.message)
  }, [error])

  return (
    <div role="alert">
      <PultMessage
        icon={AlertTriangle}
        title="Strana nije mogla da se prikaže"
        action={
          <>
            <button type="button" onClick={reset} className={pultButton('primary', 'w-full')}>
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              Pokušaj ponovo
            </button>
            <a href="/pult" className={pultButton('ghost', 'w-full')}>
              Nazad na porudžbine
            </a>
          </>
        }
      >
        Ako se ponavlja, javite vlasniku radnje.
      </PultMessage>
    </div>
  )
}
