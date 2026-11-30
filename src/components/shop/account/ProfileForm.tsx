'use client'

// Lični podaci i adresa za dostavu (PATCH /api/prodavnica/nalog/ja). Ovi podaci se upisuju u kasu
// pri sledećoj porudžbini. E-mail adresa naloga se ovde ne menja.
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { FormNotice, TextField } from '@/components/shop/checkout/fields'
import { apiPatch, errorMessage } from '@/lib/shop/api-client'
import { formatPhoneDisplay } from '@/lib/shop/format'
import type { CustomerUser } from '@/lib/shop/types'
import { normalizePhone } from '@/lib/shop/validation'
import { PROFILE_API, focusFirstError, hasErrors, serverFieldErrors, type FormErrors } from './account-forms'

const FIELDS = ['firstName', 'lastName', 'phone', 'address', 'city', 'postalCode'] as const
type Field = (typeof FIELDS)[number]
type Values = Record<Field, string>

const IDS: Record<string, string> = {
  firstName: 'profile-first-name',
  lastName: 'profile-last-name',
  phone: 'profile-phone',
  address: 'profile-address',
  city: 'profile-city',
  postalCode: 'profile-postal-code',
}

function idFor(key: string): string {
  return IDS[key] || key
}

function toValues(customer: CustomerUser): Values {
  return {
    firstName: customer.firstName,
    lastName: customer.lastName,
    phone: customer.phone ? formatPhoneDisplay(customer.phone) : '',
    address: customer.address || '',
    city: customer.city || '',
    postalCode: customer.postalCode || '',
  }
}

function validate(values: Values): FormErrors {
  const found: FormErrors = {}
  if (values.firstName.trim().length < 2) found.firstName = 'Unesite ime (najmanje 2 slova).'
  if (values.lastName.trim().length < 2) found.lastName = 'Unesite prezime (najmanje 2 slova).'
  if (values.phone.trim() && !normalizePhone(values.phone)) {
    found.phone = 'Unesite ispravan broj telefona (npr. 064 123 4567).'
  }
  const postal = values.postalCode.replace(/\s+/g, '')
  if (postal && !/^\d{5}$/.test(postal)) found.postalCode = 'Poštanski broj ima 5 cifara.'
  return found
}

function nullable(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

export function ProfileForm({ customer }: { customer: CustomerUser }) {
  const router = useRouter()
  const [saved, setSaved] = useState<Values>(() => toValues(customer))
  const [values, setValues] = useState<Values>(() => toValues(customer))
  const [errors, setErrors] = useState<FormErrors>({})
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  const dirty = FIELDS.some((key) => values[key] !== saved[key])

  function update(key: Field, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    setNotice(null)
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
    const found = validate(values)
    setErrors(found)
    setNotice(null)
    if (hasErrors(found)) {
      focusFirstError(FIELDS, found, idFor)
      return
    }
    if (!dirty) {
      setNotice({ tone: 'success', text: 'Podaci su već sačuvani — nema izmena.' })
      return
    }

    busyRef.current = true
    setBusy(true)
    try {
      const result = await apiPatch<{ customer: CustomerUser }>(PROFILE_API, {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phone: nullable(values.phone),
        address: nullable(values.address),
        city: nullable(values.city),
        postalCode: nullable(values.postalCode.replace(/\s+/g, '')),
      })
      const fresh = toValues(result.customer)
      setSaved(fresh)
      setValues(fresh)
      setNotice({ tone: 'success', text: 'Podaci su sačuvani. Upisaćemo ih u kasu pri sledećoj porudžbini.' })
      router.refresh()
    } catch (err) {
      const fields = serverFieldErrors(err)
      const known: FormErrors = {}
      FIELDS.forEach((key) => {
        if (fields[key]) known[key] = fields[key]
      })
      if (hasErrors(known)) {
        setErrors(known)
        focusFirstError(FIELDS, known, idFor)
      } else {
        setNotice({ tone: 'error', text: errorMessage(err, 'Podaci trenutno nisu sačuvani. Pokušajte ponovo.') })
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={busy} aria-labelledby="profile-title" className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="profile-first-name"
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
          id="profile-last-name"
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
        id="profile-phone"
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
      <TextField
        id="profile-address"
        name="address"
        label="Adresa za dostavu"
        autoComplete="street-address"
        maxLength={200}
        optional
        placeholder="Ulica i broj, sprat, stan"
        value={values.address}
        onChange={(value) => update('address', value)}
        error={errors.address}
      />
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <TextField
          id="profile-city"
          name="city"
          label="Mesto"
          autoComplete="address-level2"
          maxLength={80}
          optional
          value={values.city}
          onChange={(value) => update('city', value)}
          error={errors.city}
        />
        <TextField
          id="profile-postal-code"
          name="postalCode"
          label="Poštanski broj"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          optional
          placeholder="34000"
          value={values.postalCode}
          onChange={(value) => update('postalCode', value)}
          error={errors.postalCode}
        />
      </div>

      {notice ? (
        <FormNotice tone={notice.tone} testId={notice.tone === 'error' ? 'profile-error' : 'profile-saved'}>
          {notice.text}
        </FormNotice>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="btn-primary min-h-[48px] w-full disabled:cursor-wait disabled:opacity-80 sm:w-auto"
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Čuvamo…
          </>
        ) : (
          <>
            <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
            Sačuvaj podatke
          </>
        )}
      </button>
    </form>
  )
}
