'use client'

// Zvono za novu porudžbinu. Uključuje se dodirom (pregledači ne puštaju zvuk bez toga), a izbor se
// pamti na ovom uređaju. SoundToggle je dugme u zaglavlju, SoundPrompt poziv na tabli dok je isključeno.
import { BellOff, BellRing } from 'lucide-react'
import { usePultLive } from './PultLiveProvider'
import { PULT_FOCUS, pultButton } from './shared'

export function SoundToggle() {
  const { sound } = usePultLive()
  const on = sound.enabled
  const title = !sound.supported
    ? 'Ovaj pregledač ne podržava zvučni signal'
    : on
      ? 'Zvono je uključeno'
      : 'Uključi zvono za nove porudžbine'
  return (
    <button
      type="button"
      data-testid="pult-sound-toggle"
      aria-pressed={on}
      aria-label={title}
      title={title}
      onClick={sound.toggle}
      disabled={!sound.supported}
      className={`inline-flex h-11 shrink-0 select-none items-center justify-center gap-2 rounded-2xl px-3 text-sm font-bold transition active:scale-95 disabled:pointer-events-none disabled:opacity-40 ${PULT_FOCUS} ${
        on ? 'bg-leaf-100 text-leaf-800 hover:bg-leaf-200' : 'bg-white text-forest-900/70 ring-1 ring-inset ring-forest-900/15 hover:bg-forest-900/[0.03]'
      }`}
    >
      {on ? <BellRing className="h-5 w-5 shrink-0" aria-hidden="true" /> : <BellOff className="h-5 w-5 shrink-0" aria-hidden="true" />}
      <span className="hidden sm:inline">{on ? 'Zvoni' : 'Zvono isključeno'}</span>
    </button>
  )
}

export function SoundPrompt() {
  const { sound } = usePultLive()
  if (!sound.supported) return null
  if (sound.enabled) {
    if (!sound.needsGesture) return null
    return (
      <p role="status" className="rounded-2xl bg-honey-100 px-4 py-3 text-sm font-semibold text-honey-900">
        Dodirnite ekran bilo gde da zvono proradi.
      </p>
    )
  }
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-honey-100 py-2.5 pl-4 pr-2.5">
      <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-honey-900">
        Zvono je isključeno, pa novu porudžbinu nećete čuti.
      </p>
      <button type="button" onClick={sound.toggle} className={pultButton('honey', 'min-h-[44px] shrink-0 px-4 text-sm')}>
        <BellRing className="h-4 w-4" aria-hidden="true" />
        Uključi
      </button>
    </div>
  )
}
