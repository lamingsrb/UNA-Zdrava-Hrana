// Prijateljska poruka kada baza/server nisu dostupni (umesto sirove greške 500).
import { AlertTriangle } from 'lucide-react'
import { PULT_CARD, pultButton } from './shared'

export function PultUnavailable({
  title = 'Pult trenutno nije dostupan',
  message = 'Porudžbine sada ne mogu da se učitaju. Proverite internet i pokušajte ponovo za minut.',
  retryHref = '/pult',
}: {
  title?: string
  message?: string
  retryHref?: string
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-lg items-center px-4 py-10">
      <div role="alert" className={`${PULT_CARD} w-full p-7 text-center sm:p-9`}>
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-honey-100 text-honey-800">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
        <p className="mt-3 text-base leading-relaxed text-ink/70">{message}</p>
        {/* običan link: puno ponovno učitavanje je najsigurniji pokušaj posle greške servera */}
        <a href={retryHref} className={pultButton('primary', 'mt-7 w-full')}>
          Pokušaj ponovo
        </a>
        <p className="mt-4 text-sm text-ink/55">Ako se ponavlja, javite vlasniku radnje.</p>
      </div>
    </div>
  )
}
