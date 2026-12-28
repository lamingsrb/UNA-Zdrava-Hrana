'use client'

// Otvaranje naloga. Provere na klijentu prate serverska pravila (validation.ts), a server ostaje
// jedini sudija: njegove poruke se vezuju za polja (lozinka stiže kao `newPassword`, zauzet e-mail
// kao CONFLICT sa poljem `email`). Polje `website` je zamka za botove i ljudima se ne prikazuje.
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, UserPlus } from 'lucide-react'
import { CheckboxField, FormNotice, PasswordField, TextField } from '@/components/shop/checkout/fields'
import { apiPost, errorMessage, isShopApiError } from '@/lib/shop/api-client'
import type { CustomerUser } from '@/lib/shop/types'
import { PASSWORD_MIN, newPasswordProblem, normalizePhone } from '@/lib/shop/validation'
import { REGISTER_API, emailProblem, focusFirstError, hasErrors, serverFieldErrors, type FormErrors } from './account-forms'

const FIELDS = ['firstName', 'lastName', 'email', 'phone', 'password', 'termsAccepted'] as const
const IDS: Record<string, string> = {
  firstName: 'register-first-name',
  lastName: 'register-last-name',
  email: 'register-email',
  phone: 'register-phone',
  password: 'register-password',
  termsAccepted: 'register-terms',
}

function idFor(key: string): string {
  return IDS[key] || key
}

interface Values {
  firstName: string
  lastName: string
  email: string
  phone: string
  password: string
}

const EMPTY: Values = { firstName: '', lastName: '', email: '', phone: '', password: '' }

function validate(values: Values, termsAccepted: boolean): FormErrors {
  const found: FormErrors = {}
  if (values.firstName.trim().length < 2) found.firstName = 'Unesite ime (najmanje 2 slova).'
  if (values.lastName.trim().length < 2) found.lastName = 'Unesite prezime (najmanje 2 slova).'
  const mailProblem = emailProblem(values.email)
  if (mailProblem) found.email = mailProblem
  if (values.phone.trim() && !normalizePhone(values.phone)) {
    found.phone = 'Unesite ispravan broj telefona (npr. 064 123 4567).'
  }
  const passwordProblem = newPasswordProblem(values.password, values.email.trim())
  if (passwordProblem) found.password = passwordProblem
  if (!termsAccepted) found.termsAccepted = 'Potrebno je da prihvatite uslove kupovine.'
  return found
}

export function RegisterForm({ redirectTo, loginHref }: { redirectTo: string; loginHref: string }) {
  const reduceMotion = useReducedMotion()
  const [values, setValues] = useState<Values>(EMPTY)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [general, setGeneral] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState(false)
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

  function update(key: keyof Values, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    clearError(key)
    if (key === 'email') setEmailTaken(false)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current) return

    const found = validate(values, termsAccepted)
    setErrors(found)
    setGeneral(null)
    setEmailTaken(false)
    if (hasErrors(found)) {
      focusFirstError(FIELDS, found, idFor)
      return
    }

    const body: Record<string, unknown> = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim() ? values.phone.trim() : null,
      password: values.password,
      termsAccepted: true,
    }
    if (website) body.website = website

    busyRef.current = true
    setBusy(true)
    try {
      await apiPost<{ customer: CustomerUser }>(REGISTER_API, body)
      window.location.assign(redirectTo)
    } catch (err) {
      busyRef.current = false
      setBusy(false)
      const fields = serverFieldErrors(err, { newPassword: 'password' })
      const known: FormErrors = {}
      FIELDS.forEach((key) => {
        if (fields[key]) known[key] = fields[key]
      })
      if (hasErrors(known)) {
        setErrors(known)
        focusFirstError(FIELDS, known, idFor)
      }
      if (isShopApiError(err) && err.code === 'CONFLICT') setEmailTaken(true)
      else if (!hasErrors(known)) {
        setGeneral(errorMessage(err, 'Nalog trenutno nije napravljen. Pokušajte ponovo za nekoliko trenutaka.'))
      }
    }
  }

  return (
    <motion.form
      data-testid="register-form"
      noValidate
      onSubmit={onSubmit}
      aria-busy={busy}
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-2.5 sm:space-y-3"
    >
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <TextField
          id="register-first-name"
          name="firstName"
          label="Ime"
          autoComplete="given-name"
          autoCapitalize="words"
          maxLength={60}
          required
          value={values.firstName}
          onChange={(value) => update('firstName', value)}
          error={errors.firstName}
        />
        <TextField
          id="register-last-name"
          name="lastName"
          label="Prezime"
          autoComplete="family-name"
          autoCapitalize="words"
          maxLength={60}
          required
          value={values.lastName}
          onChange={(value) => update('lastName', value)}
          error={errors.lastName}
        />
      </div>
      <TextField
        id="register-email"
        name="email"
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        maxLength={254}
        required
        value={values.email}
        onChange={(value) => update('email', value)}
        error={errors.email}
      />
      <TextField
        id="register-phone"
        name="phone"
        label="Telefon"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={40}
        optional
        placeholder="06x xxx xxxx"
        value={values.phone}
        onChange={(value) => update('phone', value)}
        error={errors.phone}
      />
      <PasswordField
        id="register-password"
        name="password"
        label="Lozinka"
        autoComplete="new-password"
        maxLength={200}
        required
        value={values.password}
        onChange={(value) => update('password', value)}
        error={errors.password}
        hint={`Najmanje ${PASSWORD_MIN} znakova.`}
      />

      <CheckboxField
        id="register-terms"
        name="termsAccepted"
        checked={termsAccepted}
        onChange={(checked) => {
          setTermsAccepted(checked)
          clearError('termsAccepted')
        }}
        error={errors.termsAccepted}
      >
        Prihvatam{' '}
        <Link
          href="/prodavnica/uslovi"
          target="_blank"
          className="font-semibold text-leaf-800 underline decoration-leaf-300 underline-offset-4 hover:decoration-leaf-700"
        >
          uslove kupovine
        </Link>
        .
      </CheckboxField>
      <p className="font-sans text-[13px] leading-relaxed text-forest-900/60">
        Podatke koristimo samo za vaš nalog i porudžbine.{' '}
        <Link
          href="/prodavnica/privatnost"
          target="_blank"
          className="font-semibold text-leaf-800 underline decoration-leaf-300 underline-offset-4 hover:decoration-leaf-700"
        >
          Kako čuvamo podatke
        </Link>
      </p>

      <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="register-website">Veb-sajt</label>
        <input
          id="register-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      {emailTaken ? (
        <FormNotice tone="info" testId="register-email-taken">
          Nalog sa ovom e-mail adresom već postoji.{' '}
          <Link href={loginHref} className="font-semibold text-leaf-800 underline underline-offset-4">
            Prijavite se
          </Link>{' '}
          umesto da pravite novi.
        </FormNotice>
      ) : null}
      {general ? (
        <FormNotice tone="error" testId="register-error" id="register-error">
          {general}
        </FormNotice>
      ) : null}

      <button type="submit" disabled={busy} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[52px] w-full text-base disabled:cursor-wait disabled:opacity-80">
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Pravimo nalog…
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Napravite nalog
          </>
        )}
      </button>

      <p className="text-center font-sans text-sm text-ink/70">
        Već imate nalog?{' '}
        <Link
          href={loginHref}
          className="inline-flex min-h-[44px] items-center font-semibold text-leaf-800 underline decoration-leaf-300 underline-offset-4 transition hover:text-leaf-900 hover:decoration-leaf-600"
        >
          Prijavite se
        </Link>
      </p>
    </motion.form>
  )
}
