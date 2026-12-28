'use client'

// „Javite mi kad stigne" za artikal kog trenutno nema. Radnja zove ili piše kupcu; ništa se ne šalje
// automatski.
import { Bell, Check } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Spinner } from '@/components/shop/ui/Spinner'
import { apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'

export function NotifyWhenBack({ productId }: { productId: number }) {
  const [contact, setContact] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  const id = useId()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (state === 'sending') return
    setState('sending')
    setError(null)
    try {
      await apiPost('/api/prodavnica/trazi', { productId, contact })
      setState('done')
    } catch (err) {
      setError(fieldErrors(err).contact || errorMessage(err))
      setState('idle')
    }
  }

  if (state === 'done') {
    return (
      <p role="status" className="flex items-center gap-3 rounded-3xl bg-leaf-100 p-4 font-sans text-sm font-bold text-leaf-900">
        <Check className="h-5 w-5 shrink-0 text-leaf-700" strokeWidth={3} aria-hidden="true" />
        Zapisali smo. Javljamo vam se čim artikal stigne.
      </p>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="rounded-3xl bg-white p-4 ring-1 ring-forest-900/[0.07]" data-testid="shop-notify-form">
      <label htmlFor={id} className="flex items-center gap-2 font-sans text-sm font-bold text-forest-900">
        <Bell className="h-4 w-4 text-leaf-700" aria-hidden="true" />
        Javite mi kad stigne
      </label>
      <div className="mt-2.5 flex gap-2">
        <input
          id={id}
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          placeholder="Telefon ili e-mail"
          autoComplete="tel"
          maxLength={120}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-greska` : undefined}
          className="h-12 min-w-0 flex-1 rounded-full bg-canvas px-4 font-sans text-base text-forest-900 outline-none ring-1 ring-forest-900/15 focus:ring-2 focus:ring-leaf-600"
        />
        <button type="submit" disabled={state === 'sending'} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-leaf-700 px-5 font-sans text-sm font-bold text-white hover:bg-leaf-800 disabled:opacity-70">
          {state === 'sending' ? <Spinner className="h-4 w-4" label="Šaljemo" /> : null}
          Javi mi
        </button>
      </div>
      {error ? (
        <p id={`${id}-greska`} role="alert" className="mt-2 font-sans text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
      <p className="mt-2 font-sans text-xs leading-relaxed text-forest-800/60">Kontakt koristimo samo za ovo i brišemo ga posle javljanja.</p>
    </form>
  )
}
