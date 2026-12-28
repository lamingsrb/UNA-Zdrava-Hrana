'use client'

// Obaveštenja o novim porudžbinama na ovom telefonu ili tabletu: cela kartica (strana „Nalog”) i
// kratak poziv na početnom ekranu dok obaveštenja nisu uključena.
import { BellRing, Check, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePush, type PushArea, type PushState } from './push'

const HIDE_KEY = 'una-obavestenja-kasnije'
const HIDE_MS = 7 * 24 * 60 * 60 * 1000

const TEXT: Record<PushState, string> = {
  proverava: 'Proveravam ovaj uređaj…',
  nema: 'Ovaj pregledač ne prima obaveštenja. Otvorite stranu u Chrome-u na telefonu.',
  dodaj: 'Na iPhone-u prvo dodirnite Podeli, pa „Dodaj na početni ekran”. Otvorite stranu sa te ikonice i ovde uključite obaveštenja.',
  odbijeno: 'Obaveštenja su zabranjena u pregledaču. Dodirnite katanac pored adrese, pa kod Obaveštenja izaberite Dozvoli.',
  server: 'Obaveštenja trenutno nisu dostupna. Pokušajte kasnije.',
  iskljuceno: 'Nova porudžbina stiže kao poruka na ovaj uređaj, i kad je zaključan.',
  ukljuceno: 'Uključeno na ovom uređaju. Stiže svaka nova porudžbina i ona koja predugo stoji.',
}

const button =
  'inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2'

export function PushPanel({ area, className = '' }: { area: PushArea; className?: string }) {
  const push = usePush(area)
  const on = push.state === 'ukljuceno'
  return (
    <section aria-labelledby="obavestenja-naslov" data-testid="push-panel" className={className}>
      <h2 id="obavestenja-naslov" className="text-lg font-extrabold tracking-tight text-forest-900">
        Obaveštenja na telefon
      </h2>
      <p className="mt-1 text-[15px] leading-relaxed text-forest-900/70" aria-live="polite">
        {TEXT[push.state]}
      </p>
      {push.state === 'iskljuceno' || on ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void (on ? push.disable() : push.enable())}
            disabled={push.busy}
            className={`${button} ${on ? 'bg-forest-900/[0.06] text-forest-900 hover:bg-forest-900/10' : 'bg-leaf-700 text-white hover:bg-leaf-800'}`}
          >
            {push.busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : on ? null : <BellRing className="h-5 w-5" aria-hidden="true" />}
            {on ? 'Isključi na ovom uređaju' : 'Uključi obaveštenja'}
          </button>
          {on ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-leaf-800">
              <Check className="h-4 w-4" aria-hidden="true" />
              Uređaja ukupno: {push.devices}
            </span>
          ) : null}
        </div>
      ) : null}
      {push.error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">
          {push.error}
        </p>
      ) : null}
    </section>
  )
}

/** Poziv dok obaveštenja nisu uključena; „kasnije” ga sklanja na nedelju dana. */
export function PushPrompt({ area, className = '' }: { area: PushArea; className?: string }) {
  const push = usePush(area)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    let until = 0
    try {
      until = Number(window.localStorage.getItem(HIDE_KEY)) || 0
    } catch {
      until = 0
    }
    setHidden(until > Date.now())
  }, [])

  if (hidden || (push.state !== 'iskljuceno' && push.state !== 'dodaj')) return null
  const later = () => {
    setHidden(true)
    try {
      window.localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_MS))
    } catch {
      // bez pamćenja: poziv se vraća pri sledećem otvaranju
    }
  }
  return (
    <div data-testid="push-prompt" className={`rounded-[20px] bg-leaf-100 py-3 pl-4 pr-2 ${className}`}>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-forest-900">
          {push.state === 'dodaj' ? TEXT.dodaj : 'Neka vam nova porudžbina stigne kao poruka na telefon.'}
        </p>
        {push.state === 'iskljuceno' ? (
          <button type="button" onClick={() => void push.enable()} disabled={push.busy} className={`${button} min-h-[44px] bg-leaf-700 px-4 text-white hover:bg-leaf-800`}>
            {push.busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
            Uključi
          </button>
        ) : null}
        <button
          type="button"
          onClick={later}
          aria-label="Podseti me kasnije"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-forest-900/55 transition hover:bg-forest-900/[0.06] hover:text-forest-900"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {push.error ? (
        <p role="alert" className="mt-1 pr-3 text-sm font-semibold text-rose-700">
          {push.error}
        </p>
      ) : null}
    </div>
  )
}
