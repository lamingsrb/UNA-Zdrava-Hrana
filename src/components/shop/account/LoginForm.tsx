'use client'

// Prijava kupca. Posle uspeha ide pun prelaz na odredište (ne router.push), da zaglavlje, korpa i
// serverske stranice odmah vide novu sesiju.
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, LogIn } from 'lucide-react'
import { FormNotice, PasswordField, TextField } from '@/components/shop/checkout/fields'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import type { CustomerUser } from '@/lib/shop/types'
import { site } from '@/lib/site'
import { LOGIN_API, emailProblem, focusFirstError, hasErrors, serverFieldErrors, type FormErrors } from './account-forms'

const FIELDS = ['email', 'password'] as const
const IDS: Record<string, string> = { email: 'login-email', password: 'login-password' }

function idFor(key: string): string {
  return IDS[key] || key
}

export function LoginForm({ redirectTo, registerHref }: { redirectTo: string; registerHref: string }) {
  const reduceMotion = useReducedMotion()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [general, setGeneral] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  function clearError(key: string) {
    setErrors((current) => {
      if (!current[key]) return current
      const next: FormErrors = {}
      Object.keys(current).forEach((k) => {
        if (k !== key) next[k] = current[k]
      })
      return next
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current) return

    const found: FormErrors = {}
    const mailProblem = emailProblem(email)
    if (mailProblem) found.email = mailProblem
    if (!password) found.password = 'Unesite lozinku.'
    setErrors(found)
    setGeneral(null)
    if (hasErrors(found)) {
      focusFirstError(FIELDS, found, idFor)
      return
    }

    busyRef.current = true
    setBusy(true)
    try {
      await apiPost<{ customer: CustomerUser }>(LOGIN_API, { email: email.trim(), password })
      // dugme ostaje u stanju „Prijavljujemo vas…" dok se odredište ne učita
      window.location.assign(redirectTo)
    } catch (err) {
      busyRef.current = false
      setBusy(false)
      const fields = serverFieldErrors(err)
      if (hasErrors(fields)) {
        setErrors(fields)
        focusFirstError(FIELDS, fields, idFor)
      }
      if (!fields.email && !fields.password) {
        setGeneral(errorMessage(err, 'Prijava trenutno nije uspela. Pokušajte ponovo za nekoliko trenutaka.'))
      }
    }
  }

  return (
    <motion.form
      data-testid="login-form"
      noValidate
      onSubmit={onSubmit}
      aria-busy={busy}
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      <TextField
        id="login-email"
        name="email"
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        maxLength={254}
        required
        value={email}
        onChange={(value) => {
          setEmail(value)
          clearError('email')
        }}
        error={errors.email}
      />
      <PasswordField
        id="login-password"
        name="password"
        label="Lozinka"
        autoComplete="current-password"
        maxLength={200}
        required
        value={password}
        onChange={(value) => {
          setPassword(value)
          clearError('password')
        }}
        error={errors.password}
      />

      {general ? (
        <FormNotice tone="error" testId="login-error" id="login-error">
          {general}
        </FormNotice>
      ) : null}

      <button type="submit" disabled={busy} className="btn-primary min-h-[48px] w-full disabled:cursor-wait disabled:opacity-80">
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Prijavljujemo vas…
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Prijavite se
          </>
        )}
      </button>

      <p className="text-center font-sans text-sm text-ink/70">
        Nemate nalog?{' '}
        <Link
          href={registerHref}
          className="inline-flex min-h-[44px] items-center font-semibold text-leaf-800 underline decoration-leaf-300 underline-offset-4 transition hover:text-leaf-900 hover:decoration-leaf-600"
        >
          Napravite nalog
        </Link>
      </p>

      <p className="rounded-2xl bg-cream-100/80 px-4 py-3.5 font-sans text-sm leading-relaxed text-ink/70">
        Zaboravili ste lozinku? Pozovite nas na{' '}
        <a
          href={`tel:${site.phones.landline.e164}`}
          className="whitespace-nowrap font-semibold text-forest-900 underline decoration-ink/20 underline-offset-4 hover:decoration-forest-900"
        >
          {site.phones.landline.display}
        </a>{' '}
        — pomoći ćemo vam da ponovo pristupite nalogu.
      </p>
    </motion.form>
  )
}
