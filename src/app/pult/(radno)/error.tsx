'use client'

// Neočekivana greška u radnom delu Pulta — kratka poruka i dugme za ponovni pokušaj (bez sirove 500).
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { PULT_CARD, pultButton } from '@/components/pult/shared'

export default function PultError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[pult] greška na strani:', error.digest || error.message)
  }, [error])

  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-lg items-center py-6">
      <div role="alert" className={`${PULT_CARD} w-full p-7 text-center sm:p-9`}>
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-honey-100 text-honey-800">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">Nešto je pošlo naopako</h1>
        <p className="mt-3 text-base leading-relaxed text-ink/70">
          Strana nije mogla da se prikaže. Pokušajte ponovo — ako se ponavlja, javite vlasniku radnje.
        </p>
        <button type="button" onClick={reset} className={pultButton('primary', 'mt-7 w-full')}>
          <RefreshCw className="h-5 w-5" aria-hidden="true" />
          Pokušaj ponovo
        </button>
        <a href="/pult" className={pultButton('ghost', 'mt-2 w-full')}>
          Nazad na porudžbine
        </a>
      </div>
    </div>
  )
}
