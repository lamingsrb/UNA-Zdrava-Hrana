'use client'

// Prijava osoblja: isti obrazac za UNA Pult i UNA Kontrolnu tablu.
import { useAnimate, useReducedMotion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { FormNotice, PasswordField, TextField } from '@/components/shop/checkout/fields'
import { apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import type { StaffUser } from '@/lib/shop/types'
import { StaffFrame, type StaffArea } from './StaffFrame'
import { STAFF_BUTTON } from './styles'

/** Dozvoljava samo interne putanje oblasti kojoj korisnik ima pristup (bez open-redirect-a). */
export function safeStaffDestination(next: string | null | undefined, staff: StaffUser, home: string): string {
  if (!next || next.charAt(0) !== '/' || next.startsWith('//') || next.indexOf('\\') !== -1) return home
  const allowed = staff.role === 'admin' ? ['/admin', '/pult'] : ['/pult']
  for (const prefix of allowed) {
    const inside = next === prefix || next.startsWith(prefix + '/') || next.startsWith(prefix + '?')
    if (!inside) continue
    return next.startsWith(prefix + '/prijava') ? home : next
  }
  return home
}

export function StaffLoginForm({ area, next = null }: { area: StaffArea; next?: string | null }) {
  const reduce = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLFormElement>()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  function shake() {
    if (!reduce && scope.current) animate(scope.current, { x: [0, -10, 10, -6, 6, -2, 0] }, { duration: 0.45 })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const local: Record<string, string> = {}
    if (!username.trim()) local.username = 'Upišite korisničko ime.'
    if (!password) local.password = 'Upišite lozinku.'
    setFields(local)
    setError(null)
    if (Object.keys(local).length) {
      shake()
      return
    }
    setBusy(true)
    try {
      const result = await apiPost<{ staff: StaffUser; home: string }>('/api/osoblje/prijava', { username: username.trim(), password })
      window.location.assign(safeStaffDestination(next, result.staff, result.home))
      return
    } catch (err) {
      const f = fieldErrors(err)
      setFields(f)
      setError(Object.keys(f).length ? null : errorMessage(err, 'Prijava nije uspela. Pokušajte ponovo.'))
      setPassword('')
      shake()
    }
    setBusy(false)
  }

  return (
    <StaffFrame area={area} title="Prijava">
      <form ref={scope} onSubmit={submit} className="space-y-2.5" noValidate>
        <TextField
          id="staff-username"
          label="Korisničko ime"
          value={username}
          onChange={setUsername}
          autoComplete="username"
          autoCapitalize="none"
          maxLength={64}
          error={fields.username}
        />
        <PasswordField id="staff-password" label="Lozinka" value={password} onChange={setPassword} autoComplete="current-password" error={fields.password} />
        {error ? <FormNotice tone="error">{error}</FormNotice> : null}
        <button type="submit" disabled={busy} className={STAFF_BUTTON}>
          {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Prijavi se
        </button>
      </form>
      <p className="mt-5 text-center text-sm leading-relaxed text-forest-900/60">Zaboravljenu lozinku menja vlasnik u Kontrolnoj tabli, u delu Tim.</p>
    </StaffFrame>
  )
}
