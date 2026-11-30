'use client'

// Prijava osoblja: isti obrazac za UNA Pult (svetlo) i UNA Kontrolnu tablu (tamno).
import { motion, useAnimate, useReducedMotion } from 'framer-motion'
import { ArrowLeft, LayoutDashboard, LogIn, PackageCheck, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import type { StaffUser } from '@/lib/shop/types'
import { Spinner } from '@/components/shop/ui/Spinner'
import { PasswordField } from './PasswordField'
import { STAFF_THEME, type StaffTheme } from './styles'

export type StaffArea = 'admin' | 'pult'

const BRAND: Record<StaffArea, { title: string; subtitle: string }> = {
  pult: { title: 'UNA Pult', subtitle: 'Porudžbine za pakovanje' },
  admin: { title: 'UNA Kontrolna tabla', subtitle: 'Upravljanje online prodavnicom' },
}

/** Dozvoljava samo interne putanje oblasti kojoj korisnik ima pristup (bez open-redirect-a). */
export function safeStaffDestination(next: string | null | undefined, staff: StaffUser, home: string): string {
  if (!next || next.charAt(0) !== '/' || next.startsWith('//') || next.indexOf('\\') !== -1) return home
  const allowed = staff.role === 'admin' ? ['/admin', '/pult'] : ['/pult']
  for (const prefix of allowed) {
    const inside = next === prefix || next.startsWith(prefix + '/') || next.startsWith(prefix + '?')
    if (!inside) continue
    if (next.startsWith(prefix + '/prijava')) return home
    return next
  }
  return home
}

export function StaffLoginForm({
  area,
  theme,
  next = null,
}: {
  area: StaffArea
  theme: StaffTheme
  next?: string | null
}) {
  const t = STAFF_THEME[theme]
  const brand = BRAND[area]
  const reduceMotion = useReducedMotion()
  const [scope, animate] = useAnimate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  function shake() {
    if (reduceMotion || !scope.current) return
    animate(scope.current, { x: [0, -10, 10, -6, 6, -2, 0] }, { duration: 0.45 })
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
      const result = await apiPost<{ staff: StaffUser; home: string }>('/api/osoblje/prijava', {
        username: username.trim(),
        password,
      })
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

  const Icon = area === 'admin' ? LayoutDashboard : PackageCheck

  return (
    <div className={`relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-10 ${t.page}`}>
      {theme === 'dark' ? (
        <>
          <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-leaf-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-honey-400/10 blur-3xl" />
        </>
      ) : (
        <>
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-leaf-200/50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-honey-200/40 blur-3xl" />
        </>
      )}

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md"
      >
        <div ref={scope} className={`rounded-3xl p-7 sm:p-9 ${t.card}`}>
          <div className="mb-7 flex items-center gap-3">
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                theme === 'dark' ? 'bg-leaf-400/15 text-leaf-300' : 'bg-leaf-100 text-leaf-700'
              }`}
            >
              <Icon className="h-6 w-6" />
            </span>
            <div>
              <h1 className={`font-display text-2xl font-semibold leading-tight ${t.title}`}>{brand.title}</h1>
              <p className={`text-sm ${t.muted}`}>{brand.subtitle}</p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="staff-username" className={`mb-1.5 block text-sm font-semibold ${t.label}`}>
                Korisničko ime
              </label>
              <div className="relative">
                <User className={`pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 ${t.muted}`} />
                <input
                  id="staff-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  aria-invalid={fields.username ? true : undefined}
                  aria-describedby={fields.username ? 'staff-username-error' : undefined}
                  className={`h-12 w-full rounded-xl pl-11 pr-4 text-base transition ${t.input}`}
                />
              </div>
              {fields.username ? (
                <p id="staff-username-error" className={`mt-1.5 text-sm ${t.fieldError}`}>
                  {fields.username}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="staff-password"
              label="Lozinka"
              value={password}
              onChange={setPassword}
              theme={theme}
              autoComplete="current-password"
              error={fields.password}
            />

            {error ? (
              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-xl px-4 py-3 text-sm ${t.error}`}
                role="alert"
              >
                {error}
              </motion.p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition disabled:opacity-60 ${t.button}`}
            >
              {busy ? <Spinner className="h-5 w-5" label="Prijava u toku" /> : <LogIn className="h-5 w-5" />}
              Prijavi se
            </button>
          </form>

          <p className={`mt-6 text-center text-xs leading-relaxed ${t.muted}`}>
            Zaboravljena lozinka? Javite se vlasniku — on postavlja novu privremenu lozinku iz Kontrolne table.
          </p>
        </div>

        <a
          href="/"
          className={`mx-auto mt-6 flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${t.ghost}`}
        >
          <ArrowLeft className="h-4 w-4" /> Nazad na sajt
        </a>
      </motion.div>
    </div>
  )
}
