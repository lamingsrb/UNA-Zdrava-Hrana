// Prijateljska poruka kada baza ili server nisu dostupni (umesto sirove greške 500).
import { CloudOff } from 'lucide-react'
import { PultMessage } from './PultMessage'
import { pultButton } from './shared'

export function PultUnavailable({ retryHref = '/pult' }: { retryHref?: string }) {
  return (
    <div role="alert" className="px-4">
      <PultMessage
        icon={CloudOff}
        title="Pult trenutno nije dostupan"
        action={
          // običan link: puno ponovno učitavanje je najsigurniji pokušaj posle greške servera
          <a href={retryHref} className={pultButton('primary', 'w-full')}>
            Pokušaj ponovo
          </a>
        }
      >
        Porudžbine sada ne mogu da se učitaju. Proverite internet i pokušajte ponovo za minut.
      </PultMessage>
    </div>
  )
}
