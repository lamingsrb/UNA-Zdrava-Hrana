'use client'

// Lični podaci i adresa za dostavu (PATCH /api/prodavnica/nalog/ja). Ovi podaci čekaju
// kupca u sledećoj porudžbini. E-mail adresa naloga se ovde ne menja.
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { PlaceField } from '@/components/shop/checkout/PlaceField'
import { splitAddress } from '@/components/shop/checkout/checkout-storage'
import { FormNotice, TextField } from '@/components/shop/checkout/fields'
import { apiPatch, errorMessage } from '@/lib/shop/api-client'
import { formatPhoneDisplay } from '@/lib/shop/format'
import type { CustomerUser } from '@/lib/shop/types'
import { HOUSE_NUMBER_RE, normalizePhone } from '@/lib/shop/validation'
import { PROFILE_API, focusFirstError, hasErrors, serverFieldErrors, type FormErrors } from './account-forms'

const FIELDS = ['firstName', 'lastName', 'phone', 'city', 'postalCode', 'street', 'houseNumber', 'addressExtra'] as const
type Field = (typeof FIELDS)[number]
type Values = Record<Field, string>

const IDS: Record<string, string> = {
  firstName: 'profile-first-name',
  lastName: 'profile-last-name',
  phone: 'profile-phone',
  street: 'profile-street',
  houseNumber: 'profile-house-number',
  addressExtra: 'profile-address-extra',
  city: 'profile-city',
  postalCode: 'profile-postal-code',
}

function idFor(key: string): string {
  return IDS[key] || key
}

function toValues(customer: CustomerUser): Values {
  const address = customer.street
    ? { street: customer.street, houseNumber: customer.houseNumber || '', addressExtra: customer.addressExtra || '' }
    : splitAddress(customer.address || '')
  return {
    firstName: customer.firstName,
    lastName: customer.lastName,
    phone: customer.phone ? formatPhoneDisplay(customer.phone) : '',
    city: customer.city || '',
    postalCode: customer.postalCode || '',
    ...address,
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
  const number = values.houseNumber.trim()
  if (number && !HOUSE_NUMBER_RE.test(number)) found.houseNumber = 'Broj, npr. 12, 12a, 12/4 ili bb.'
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
      setNotice({ tone: 'success', text: 'Podaci su već sačuvani, nema izmena.' })
      return
    }

    busyRef.current = true
    setBusy(true)
    try {
      const result = await apiPatch<{ customer: CustomerUser }>(PROFILE_API, {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phone: nullable(values.phone),
        street: nullable(values.street),
        houseNumber: nullable(values.houseNumber),
        addressExtra: nullable(values.addressExtra),
        city: nullable(values.city),
        postalCode: nullable(values.postalCode.replace(/\s+/g, '')),
      })
      const fresh = toValues(result.customer)
      setSaved(fresh)
      setValues(fresh)
      setNotice({ tone: 'success', text: 'Podaci su sačuvani. Čekaju vas u sledećoj porudžbini.' })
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
    <form noValidate onSubmit={onSubmit} aria-busy={busy} aria-labelledby="profile-title" className="space-y-2.5 sm:space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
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
      <PlaceField
        city={values.city}
        postalCode={values.postalCode}
        onCity={(value) => update('city', value)}
        onPostalCode={(value) => update('postalCode', value)}
        cityId="profile-city"
        postalId="profile-postal-code"
        cityError={errors.city}
        postalError={errors.postalCode}
        optional
      />
      <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-start gap-2.5 sm:gap-3">
        <TextField
          id="profile-street"
          name="street"
          label="Ulica ili selo"
          autoComplete="address-line1"
          autoCapitalize="words"
          maxLength={120}
          value={values.street}
          onChange={(value) => update('street', value)}
          error={errors.street}
        />
        <TextField
          id="profile-house-number"
          name="houseNumber"
          label="Broj"
          autoComplete="off"
          maxLength={20}
          placeholder="12a ili bb"
          value={values.houseNumber}
          onChange={(value) => update('houseNumber', value)}
          error={errors.houseNumber}
        />
      </div>
      <TextField
        id="profile-address-extra"
        name="addressExtra"
        label="Sprat, stan, interfon"
        autoComplete="address-line2"
        maxLength={120}
        optional
        value={values.addressExtra}
        onChange={(value) => update('addressExtra', value)}
        error={errors.addressExtra}
      />

      {notice ? (
        <FormNotice tone={notice.tone} testId={notice.tone === 'error' ? 'profile-error' : 'profile-saved'}>
          {notice.text}
        </FormNotice>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[52px] w-full disabled:cursor-wait disabled:opacity-80"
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
