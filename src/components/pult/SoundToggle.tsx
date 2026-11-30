'use client'

// Zvučni signal za novu porudžbinu — uključuje se dodirom (pregledači ne puštaju zvuk bez toga),
// a izbor se pamti na ovom uređaju.
import { Volume2, VolumeX } from 'lucide-react'
import { usePultLive } from './PultLiveProvider'
import { PULT_FOCUS } from './shared'

export function SoundToggle({ className = '' }: { className?: string }) {
  const { sound } = usePultLive()
  const on = sound.enabled

  let hint: string | null = null
  if (!sound.supported) hint = 'Ovaj pregledač ne podržava zvučni signal.'
  else if (on && sound.needsGesture) hint = 'Dodirnite bilo gde na stranici da se zvuk aktivira.'

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <button
        type="button"
        data-testid="pult-sound-toggle"
        aria-pressed={on}
        onClick={sound.toggle}
        disabled={!sound.supported}
        className={`inline-flex min-h-[56px] select-none items-center justify-center gap-2.5 rounded-2xl px-5 text-base font-bold transition active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 ${PULT_FOCUS} ${
          on
            ? 'bg-leaf-600 text-white shadow-soft hover:bg-leaf-700'
            : 'bg-white text-ink ring-1 ring-inset ring-ink/15 hover:bg-cream-100'
        }`}
      >
        {on ? <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" /> : <VolumeX className="h-5 w-5 shrink-0" aria-hidden="true" />}
        <span>{on ? 'Zvuk uključen' : 'Uključi zvuk'}</span>
      </button>
      <p role="status" className="max-w-[16rem] text-xs leading-snug text-ink/65">
        {hint}
      </p>
    </div>
  )
}
