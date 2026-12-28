'use client'

// Promena sopstvene lozinke (vlasnik i radnice). Server proverava pravila; ovde samo brza pomoć.
import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { FormNotice, PasswordField } from '@/components/shop/checkout/fields'
import { apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import type { StaffUser } from '@/lib/shop/types'
import { STAFF_BUTTON } from './styles'

const MIN = 8

export function PasswordChangeForm({
  onDone,
  submitLabel = 'Sačuvaj novu lozinku',
  intro,
}: {
  onDone?: (staff: StaffUser) => void
  submitLabel?: string
  intro?: string
}) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [done, setDone] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const local: Record<string, string> = {}
    if (!current) local.currentPassword = 'Upišite trenutnu lozinku.'
    if (next.length < MIN) local.newPassword = `Najmanje ${MIN} znakova.`
    else if (next === current) local.newPassword = 'Nova lozinka mora biti drugačija od trenutne.'
    if (!local.newPassword && confirm !== next) local.confirm = 'Lozinke se ne poklapaju.'
    setFields(local)
    setError(null)
    setDone(false)
    if (Object.keys(local).length) return

    setBusy(true)
    try {
      const result = await apiPost<{ staff: StaffUser }>('/api/osoblje/lozinka', { currentPassword: current, newPassword: next })
      setDone(true)
      setCurrent('')
      setNext('')
      setConfirm('')
      if (onDone) onDone(result.staff)
    } catch (err) {
      const f = fieldErrors(err)
      setFields(f)
      if (!Object.keys(f).length) setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2.5" noValidate>
      {intro ? <p className="pb-1 text-sm leading-relaxed text-forest-900/65">{intro}</p> : null}
      <PasswordField id="pw-current" label="Trenutna lozinka" value={current} onChange={setCurrent} autoComplete="current-password" error={fields.currentPassword} />
      <PasswordField id="pw-new" label="Nova lozinka" value={next} onChange={setNext} autoComplete="new-password" error={fields.newPassword} />
      <PasswordField id="pw-confirm" label="Ponovite novu lozinku" value={confirm} onChange={setConfirm} autoComplete="new-password" error={fields.confirm} />
      {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      {done ? <FormNotice tone="success">Lozinka je promenjena, a ostali uređaji su odjavljeni.</FormNotice> : null}
      <button type="submit" disabled={busy} className={STAFF_BUTTON}>
        {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
        {submitLabel}
      </button>
    </form>
  )
}
