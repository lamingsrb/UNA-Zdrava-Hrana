'use client'

// Porudžbina (/prodavnica/porudzbina) na jednoj strani: način preuzimanja, podaci, pregled i slanje.
// Na telefonu dugme sa iznosom stoji zalepljeno za dno ekrana.
// Iznosi uvek dolaze iz serverskog obračuna, a porudžbina se šalje samo po svežem obračunu. Slanje je
// idempotentno: jedan ključ pokušaja važi do uspešne porudžbine, pa ponovljen klik, prekid veze ni
// izmena podataka posle nejasnog ishoda ne prave duplu porudžbinu.
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Clock, Loader2, Phone, Plus } from 'lucide-react'
import { LOGIN_URL, authLink } from '@/components/shop/account/next-path'
import { setDeliveryChoice } from '@/components/shop/storefront/delivery-choice'
import { apiGet, apiPost, errorMessage, fieldErrors, isAbortError, isShopApiError } from '@/lib/shop/api-client'
import { clearCart, removeManyFromCart, setCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatPhoneDisplay, formatRsd } from '@/lib/shop/format'
import { storeNotice } from '@/lib/shop/store-status'
import type { CustomerUser, DeliveryMethod, PublicSettings, Substitution } from '@/lib/shop/types'
import { CART_URL, CHECKOUT_URL, orderTrackingPath, orderTrackingUrl } from '@/lib/shop/urls'
import { site } from '@/lib/site'
import { CheckboxField, FormNotice, TextAreaField, TextField } from './fields'
import { CheckoutSkeleton, EmptyCheckout, PlacedNotice, type PlacedState } from './CheckoutStates'
import { MethodCards } from './MethodCards'
import { CartFixActions, OrderSummary } from './OrderSummary'
import { PlaceField } from './PlaceField'
import { SubstitutionChoice } from './SubstitutionChoice'
import { hasLineIssues, quoteIssues, type QuoteIssues } from './checkout-helpers'
import { FIELD_IDS, FIELD_ORDER, buildPayload, checkOrder, fillEmpty, omitKey, toFieldKey } from './checkout-model'
import {
  EMPTY_CUSTOMER,
  clearAttempt,
  clearDraft,
  forgetRememberedCustomer,
  loadAttempt,
  loadDraft,
  loadRememberedCustomer,
  newIdempotencyKey,
  saveAttempt,
  saveDraft,
  saveRememberedCustomer,
  splitAddress,
  type CheckoutAttempt,
  type CustomerValues,
} from './checkout-storage'
import { useCheckoutQuote } from './use-checkout-quote'

interface FormErrorState {
  message: string
  code?: string
  /** artikli na koje se greška odnosi (iz details.productIds) */
  productIds?: number[]
}

interface OrderCreated {
  code: number
  token: string
  total: number
  status: string
  idempotent?: boolean
  /** porudžbina je vezana za prijavljeni nalog, pa je strana za praćenje otvara bez tokena */
  linked?: boolean
}

const ORDER_URL = '/api/prodavnica/porudzbina'
const ME_URL = '/api/prodavnica/nalog/ja'
const SUBMIT_TIMEOUT_MS = 25000
const DRAFT_DELAY_MS = 400
const ORDER_SUBMIT_LABEL = 'Poručite uz obavezu plaćanja'
/** greška koju pravimo u pregledaču kada korpa ima stavke koje ne mogu da se pošalju */
const CART_ISSUES = 'CART_ISSUES'
/** obračun nije svež (osvežava se ili nije uspeo); bez njega se porudžbina ne šalje */
const QUOTE_NOT_READY = 'QUOTE_NOT_READY'
/** obračun kaže da porudžbina sada ne može (zatvoreno, način isključen…) */
const CART_BLOCKED = 'CART_BLOCKED'

function cookiesEnabled(): boolean {
  try {
    return typeof navigator === 'undefined' || navigator.cookieEnabled !== false
  } catch {
    return true
  }
}

/** Ispravke za artikle koje je server naveo u grešci. */
function serverIssues(error: FormErrorState, issues: QuoteIssues): QuoteIssues {
  const ids = error.productIds || []
  if (error.code === 'PICKUP_ONLY_ITEMS') {
    return { removeIds: [], pickupOnlyIds: ids, quantityFixes: [], belowMinimum: null }
  }
  const fixes = issues.quantityFixes.filter((fix) => ids.indexOf(fix.productId) >= 0)
  const fixIds = fixes.map((fix) => fix.productId)
  return {
    removeIds: ids.filter((id) => fixIds.indexOf(id) < 0),
    pickupOnlyIds: [],
    quantityFixes: fixes,
    belowMinimum: null,
  }
}

function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-[24px] bg-white p-4 ring-1 ring-forest-900/[0.06] sm:p-6">
      <div className="mb-3 flex min-h-[32px] items-center justify-between gap-3 sm:mb-4">
        <h2 id={id} className="font-display text-xl font-semibold leading-tight text-forest-900 sm:text-2xl">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

const ASIDE_LINK = '-my-2 inline-flex min-h-[44px] flex-none items-center font-sans text-sm font-bold text-leaf-700 hover:text-leaf-900'
const LEGAL_LINK = 'font-bold text-leaf-800 underline decoration-leaf-300 underline-offset-2 hover:decoration-leaf-700'

export function CheckoutForm({ settings, initialMethod }: { settings: PublicSettings; initialMethod: DeliveryMethod }) {
  const reduceMotion = useReducedMotion()
  const lines = useCart()
  const [mounted, setMounted] = useState(false)
  const [method, setMethod] = useState<DeliveryMethod>(initialMethod)
  const [values, setValues] = useState<CustomerValues>(EMPTY_CUSTOMER)
  const [substitution, setSubstitution] = useState<Substitution>('pozovi')
  const [secondPhone, setSecondPhone] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [website, setWebsite] = useState('')
  const [customer, setCustomer] = useState<CustomerUser | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [placed, setPlaced] = useState<PlacedState | null>(null)
  const [formError, setFormError] = useState<FormErrorState | null>(null)

  const submittingRef = useRef(false)
  const attemptRef = useRef<CheckoutAttempt | null>(null)
  const errorBoxRef = useRef<HTMLDivElement | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)

  const {
    quote,
    loading: quoteLoading,
    error: quoteError,
    fresh,
    refresh,
  } = useCheckoutQuote(lines, method, mounted && placed === null && lines.length > 0)
  const live: PublicSettings = quote ? quote.settings : settings
  const kurir = method === 'kurir'
  const issues = useMemo(() => quoteIssues(quote), [quote])
  const courierOn = live.courierEnabled
  const pickupOn = live.pickupEnabled

  // korpa iz localStorage postoji tek u pregledaču; posle toga nacrt iz ovog taba, zapamćeni podaci i nalog
  useEffect(() => {
    setMounted(true)
    const draft = loadDraft()
    if (draft) setValues((prev) => fillEmpty(prev, draft))
    const remembered = loadRememberedCustomer()
    if (remembered) {
      setValues((prev) => fillEmpty(prev, remembered))
      setRememberMe(true)
    }
    const controller = new AbortController()
    apiGet<{ customer: CustomerUser | null }>(ME_URL, controller.signal)
      .then((data) => {
        const c = data.customer
        if (!c) return
        setCustomer(c)
        const address = c.street
          ? { street: c.street, houseNumber: c.houseNumber || '', addressExtra: c.addressExtra || '' }
          : splitAddress(c.address || '')
        setValues((prev) =>
          fillEmpty(prev, {
            firstName: c.firstName,
            lastName: c.lastName,
            phone: c.phone ? formatPhoneDisplay(c.phone) : '',
            email: c.email,
            city: c.city || '',
            postalCode: c.postalCode || '',
            ...address,
          }),
        )
      })
      .catch(() => {
        // kupovina kao gost; popunjavanje iz naloga nije obavezno
      })
    return () => controller.abort()
  }, [])

  // upisano ostaje pri povratku u korpu ili osvežavanju strane, dok je tab otvoren
  useEffect(() => {
    if (!mounted || placed) return undefined
    const timer = window.setTimeout(() => saveDraft(values), DRAFT_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [values, mounted, placed])

  // ako se izabrani način isključi u podešavanjima, prelazimo na drugi dostupni
  useEffect(() => {
    if (method === 'kurir' ? courierOn : pickupOn) return
    if (method === 'kurir' ? pickupOn : courierOn) setMethod(method === 'kurir' ? 'preuzimanje' : 'kurir')
  }, [method, courierOn, pickupOn])

  const changeMethod = useCallback((next: DeliveryMethod) => {
    setMethod(next)
    // isti izbor vidi i korpa („Izmeni korpu" pa nazad ne vraća stari način)
    setDeliveryChoice(next)
    setFormError(null)
    try {
      window.history.replaceState(window.history.state, '', `${CHECKOUT_URL}?nacin=${next}`)
    } catch {
      // adresa strane nije ključna za porudžbinu
    }
  }, [])

  const setField = useCallback((key: keyof CustomerValues, value: string) => {
    setValues((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }))
    setErrors((prev) => (prev[key] ? omitKey(prev, key) : prev))
  }, [])

  const removeItems = useCallback((ids: number[]) => {
    if (!ids.length) return
    removeManyFromCart(ids)
    setFormError(null)
  }, [])

  const fixQuantities = useCallback((fixes: Array<{ productId: number; quantity: number }>) => {
    fixes.forEach((fix) => setCartQuantity(fix.productId, fix.quantity))
    setFormError(null)
  }, [])

  const scrollBehavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth'

  function revealError() {
    window.requestAnimationFrame(() => {
      const el = errorBoxRef.current
      if (el) el.scrollIntoView({ block: 'center', behavior: scrollBehavior })
    })
  }

  function focusFirstError(errs: Record<string, string>): boolean {
    for (let i = 0; i < FIELD_ORDER.length; i++) {
      const key = FIELD_ORDER[i]
      if (!errs[key]) continue
      const el = document.getElementById(FIELD_IDS[key])
      if (!el) continue
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: 'center', behavior: scrollBehavior })
      return true
    }
    return false
  }

  function handleSubmitError(err: unknown) {
    if (isAbortError(err)) {
      setFormError({
        message: `Odgovor kasni. Proverite vezu sa internetom i pritisnite „${ORDER_SUBMIT_LABEL}” ponovo. Ista porudžbina neće biti poslata dvaput.`,
      })
      revealError()
      return
    }
    if (!isShopApiError(err)) {
      setFormError({ message: 'Porudžbina nije poslata. Pokušajte ponovo.' })
      revealError()
      return
    }
    const details = (err.details && typeof err.details === 'object' ? err.details : {}) as { productIds?: unknown }
    const productIds = Array.isArray(details.productIds)
      ? details.productIds.filter((id): id is number => typeof id === 'number')
      : []
    switch (err.code) {
      case 'INVALID_INPUT': {
        const raw = fieldErrors(err)
        const mapped: Record<string, string> = {}
        Object.keys(raw).forEach((path) => {
          const key = toFieldKey(path)
          if (key && !mapped[key]) mapped[key] = raw[path]
        })
        setErrors(mapped)
        setFormError({ message: Object.keys(mapped).length ? 'Proverite označena polja.' : err.message, code: err.code })
        if (!focusFirstError(mapped)) revealError()
        return
      }
      case 'IDEMPOTENCY_CONFLICT':
        // ključ ostaje isti: porudžbina iz ranijeg pokušaja je verovatno primljena (odgovor se izgubio),
        // pa nova ide tek kada kupac to izričito izabere
        setFormError({
          message: `Porudžbinu iz ranijeg pokušaja smo verovatno već primili, sa podacima koje ste tada poslali. Pozovite nas na ${site.phones.landline.display} da proverimo ili izmenimo podatke. Ako vam treba još jedna porudžbina, izaberite „Pošalji kao novu porudžbinu”.`,
          code: err.code,
        })
        break
      case 'PRICE_CHANGED':
        refresh()
        setFormError({ message: 'Cene su se promenile. Proverite iznos i potvrdite ponovo.', code: err.code })
        break
      case 'OUT_OF_STOCK':
      case 'INVALID_CART':
      case 'PICKUP_ONLY_ITEMS':
        refresh()
        setFormError({ message: err.message, code: err.code, productIds })
        break
      case 'STORE_CLOSED':
      case 'MIN_ORDER':
      case 'DELIVERY_UNAVAILABLE':
        refresh()
        setFormError({ message: err.message, code: err.code })
        break
      case 'RATE_LIMITED':
        setFormError({
          message: `Previše pokušaja za kratko vreme. Sačekajte nekoliko minuta i pokušajte ponovo, ili poručite telefonom na ${site.phones.landline.display}.`,
          code: err.code,
        })
        break
      default:
        setFormError({ message: errorMessage(err, 'Porudžbina nije poslata. Pokušajte ponovo.'), code: err.code })
    }
    revealError()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || placed || !lines.length) return

    const check = checkOrder(method, values, substitution, lines, termsAccepted)
    if (Object.keys(check.errors).length || !check.data) {
      if (check.errors.phone2) setSecondPhone(true)
      setErrors(check.errors)
      setFormError({ message: check.general || 'Proverite označena polja, nešto nedostaje ili nije ispravno.' })
      if (!focusFirstError(check.errors)) revealError()
      return
    }
    setErrors({})

    // šalje se samo po svežem serverskom obračunu za ovu korpu i ovaj način: kupac plaća iznos koji je video
    if (!fresh || !quote) {
      if (!quoteLoading) refresh()
      setFormError({
        message: quoteError
          ? `Iznos porudžbine nije osvežen. Proverite vezu sa internetom, sačekajte da se pregled osveži i pritisnite „${ORDER_SUBMIT_LABEL}” ponovo.`
          : `Osvežavamo iznos porudžbine. Sačekajte trenutak i pritisnite „${ORDER_SUBMIT_LABEL}” ponovo.`,
        code: QUOTE_NOT_READY,
      })
      revealError()
      return
    }
    if (hasLineIssues(issues)) {
      setFormError({
        message: 'Pre slanja uskladite korpu: artikli sa napomenom u pregledu ne mogu da se pošalju ovako.',
        code: CART_ISSUES,
      })
      revealError()
      return
    }
    if (issues.belowMinimum !== null && issues.belowMinimum > 0) {
      setFormError({
        message: `Najmanji iznos porudžbine je ${formatRsd(quote.minOrder)}. Dodajte još ${formatRsd(issues.belowMinimum)} u korpu.`,
        code: 'MIN_ORDER',
      })
      revealError()
      return
    }
    if (!quote.canCheckout) {
      setFormError({ message: quote.blockers[0] || 'Porudžbina trenutno ne može da se pošalje.', code: CART_BLOCKED })
      revealError()
      return
    }

    const attempt: CheckoutAttempt = attemptRef.current || loadAttempt() || { key: newIdempotencyKey() }
    attemptRef.current = attempt
    saveAttempt(attempt)

    const body: Record<string, unknown> = {
      ...buildPayload(method, values, substitution, lines, attempt.key),
      expectedSubtotal: quote.subtotal,
      expectedTotal: quote.total,
    }
    if (website) body.website = website

    submittingRef.current = true
    setSubmitting(true)
    setFormError(null)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS)
    try {
      const created = await apiPost<OrderCreated>(ORDER_URL, body, controller.signal)
      window.clearTimeout(timer)
      clearAttempt()
      clearDraft()
      attemptRef.current = null
      if (rememberMe) saveRememberedCustomer(values)
      else forgetRememberedCustomer()
      // prijavljenom vlasniku strana sama nalazi porudžbinu, pa token ne ostaje u kolačiću na tom uređaju;
      // bez kolačića gost ne bi mogao da otvori praćenje, pa broj porudžbine ostaje na ovom ekranu
      const target = created.linked
        ? orderTrackingPath(created.code)
        : cookiesEnabled()
          ? orderTrackingUrl(created.code, created.token)
          : null
      setPlaced({ code: created.code, redirecting: target !== null })
      clearCart()
      if (target) window.location.assign(target)
    } catch (err) {
      window.clearTimeout(timer)
      submittingRef.current = false
      setSubmitting(false)
      handleSubmitError(err)
    }
  }

  function startNewAttempt() {
    const next: CheckoutAttempt = { key: newIdempotencyKey() }
    attemptRef.current = next
    saveAttempt(next)
    setFormError(null)
    const form = formRef.current
    if (form && typeof form.requestSubmit === 'function') form.requestSubmit()
    else setFormError({ message: `Pritisnite „${ORDER_SUBMIT_LABEL}” da pošaljete novu porudžbinu.` })
  }

  if (!mounted) return <CheckoutSkeleton />
  if (placed) return <PlacedNotice placed={placed} />
  if (!lines.length) return <EmptyCheckout />

  const anyMethod = courierOn || pickupOn
  const switchToPickup = kurir && pickupOn ? () => changeMethod('preuzimanje') : null
  const serverFix = formError && formError.productIds && formError.productIds.length ? formError : null
  const phone = site.phones.landline
  const quoteReady = fresh && quote !== null
  // dok se obračun računa dugme čeka; posle greške ostaje aktivno i pokreće novi obračun
  const waitingForQuote = !quoteReady && !quoteError
  const showSecondPhone = secondPhone || Boolean(values.phone2)
  // strana se ne otvara dok je zatvoreno; ovo je za kupca koga je zatvaranje zateklo na obrascu
  const closed = storeNotice(live)

  return (
    <form ref={formRef} data-testid="checkout-form" noValidate onSubmit={onSubmit} aria-busy={submitting} className="relative">
      {closed ? (
        <div data-testid="checkout-store-closed" role="status" className="mb-4 flex items-start gap-3 rounded-[20px] bg-honey-100 p-4 font-sans text-[15px] leading-relaxed text-forest-900">
          <Clock className="mt-0.5 h-5 w-5 flex-none text-honey-700" aria-hidden="true" />
          <div>
            <p className="font-bold">{closed.title}</p>
            <p>{closed.text}</p>
            <p>
              Možete nas pozvati na{' '}
              <a href={`tel:${phone.e164}`} className={LEGAL_LINK}>
                {phone.display}
              </a>
              .
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <Section id="checkout-step-1-title" title="Kako preuzimate?">
            <MethodCards value={method} onChange={changeMethod} settings={live} />
            {!anyMethod ? (
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 font-sans text-sm text-rose-900">
                <Phone className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                <span>
                  Trenutno nijedan način preuzimanja nije dostupan. Poručite telefonom na{' '}
                  <a href={`tel:${phone.e164}`} className="font-bold underline underline-offset-2">
                    {phone.display}
                  </a>
                  .
                </span>
              </p>
            ) : null}
          </Section>

          <Section
            id="checkout-step-2-title"
            title="Vaši podaci"
            aside={
              customer ? (
                <p className="min-w-0 truncate rounded-full bg-leaf-100 px-3 py-1.5 font-sans text-sm font-semibold text-leaf-900">Nalog: {customer.firstName}</p>
              ) : (
                <Link href={authLink(LOGIN_URL, `${CHECKOUT_URL}?nacin=${method}`)} className={ASIDE_LINK}>
                  Imate nalog?
                </Link>
              )
            }
          >
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <TextField
                id={FIELD_IDS.firstName}
                name="firstName"
                label="Ime"
                value={values.firstName}
                onChange={(v) => setField('firstName', v)}
                error={errors.firstName}
                autoComplete="given-name"
                autoCapitalize="words"
                maxLength={60}
                required
              />
              <TextField
                id={FIELD_IDS.lastName}
                name="lastName"
                label="Prezime"
                value={values.lastName}
                onChange={(v) => setField('lastName', v)}
                error={errors.lastName}
                autoComplete="family-name"
                autoCapitalize="words"
                maxLength={60}
                required
              />
              <TextField
                id={FIELD_IDS.phone}
                name="phone"
                label="Telefon"
                type="tel"
                inputMode="tel"
                value={values.phone}
                onChange={(v) => setField('phone', v)}
                error={errors.phone}
                autoComplete="tel"
                placeholder="06x xxx xxxx"
                maxLength={40}
                required
                className="col-span-2 sm:col-span-1"
              />
              {showSecondPhone ? (
                <TextField
                  id={FIELD_IDS.phone2}
                  name="phone2"
                  label="Drugi telefon"
                  type="tel"
                  inputMode="tel"
                  value={values.phone2}
                  onChange={(v) => setField('phone2', v)}
                  error={errors.phone2}
                  autoComplete="off"
                  placeholder="06x xxx xxxx"
                  maxLength={40}
                  optional
                  className="col-span-2 sm:col-span-1"
                />
              ) : null}
              <TextField
                id={FIELD_IDS.email}
                name="email"
                label="E-mail"
                type="email"
                inputMode="email"
                value={values.email}
                onChange={(v) => setField('email', v)}
                error={errors.email}
                autoComplete="email"
                autoCapitalize="none"
                maxLength={254}
                optional
                className={`col-span-2 ${showSecondPhone ? '' : 'sm:col-span-1'}`}
              />
            </div>
            {!showSecondPhone ? (
              <button
                type="button"
                onClick={() => setSecondPhone(true)}
                className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-1 font-sans text-sm font-bold text-leaf-700 hover:text-leaf-900"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                Dodajte još jedan telefon
              </button>
            ) : null}

            <AnimatePresence initial={false}>
              {kurir ? (
                <motion.div
                  key="adresa"
                  initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
                  exit={reduceMotion ? { opacity: 0, overflow: 'hidden' } : { height: 0, opacity: 0, overflow: 'hidden' }}
                  transition={{ duration: reduceMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
                  style={{ overflow: 'hidden' }}
                >
                  <h3 className="pb-2.5 pt-3 font-sans text-[15px] font-bold text-forest-900">Adresa za dostavu</h3>
                  <div className="space-y-2.5 sm:space-y-3">
                    <PlaceField
                      city={values.city}
                      postalCode={values.postalCode}
                      onCity={(v) => setField('city', v)}
                      onPostalCode={(v) => setField('postalCode', v)}
                      cityId={FIELD_IDS.city}
                      postalId={FIELD_IDS.postalCode}
                      cityError={errors.city}
                      postalError={errors.postalCode}
                    />
                    <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-start gap-2.5 sm:gap-3">
                      <TextField
                        id={FIELD_IDS.street}
                        name="street"
                        label="Ulica ili selo"
                        value={values.street}
                        onChange={(v) => setField('street', v)}
                        error={errors.street}
                        autoComplete="address-line1"
                        autoCapitalize="words"
                        maxLength={120}
                        required
                      />
                      <TextField
                        id={FIELD_IDS.houseNumber}
                        name="houseNumber"
                        label="Broj"
                        value={values.houseNumber}
                        onChange={(v) => setField('houseNumber', v)}
                        error={errors.houseNumber}
                        autoComplete="off"
                        placeholder="12a ili bb"
                        maxLength={20}
                        required
                      />
                    </div>
                    <TextField
                      id={FIELD_IDS.addressExtra}
                      name="addressExtra"
                      label="Sprat, stan, interfon"
                      value={values.addressExtra}
                      onChange={(v) => setField('addressExtra', v)}
                      error={errors.addressExtra}
                      autoComplete="address-line2"
                      maxLength={120}
                      optional
                    />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Section>

          <Section id="checkout-step-3-title" title="Još dve stvari">
            <SubstitutionChoice value={substitution} onChange={setSubstitution} />
            <TextAreaField
              id={FIELD_IDS.note}
              name="note"
              label={kurir ? 'Napomena za nas ili kurira' : 'Napomena za nas'}
              value={values.note}
              onChange={(v) => setField('note', v)}
              error={errors.note}
              placeholder={kurir ? 'Npr. pozvati pre dolaska' : 'Npr. kada dolazite po porudžbinu'}
              maxLength={500}
              rows={2}
              optional
              className="mt-4"
            />
            <CheckboxField
              id="checkout-remember"
              name="rememberMe"
              checked={rememberMe}
              onChange={(checked) => {
                setRememberMe(checked)
                if (!checked) forgetRememberedCustomer()
              }}
              hint="Podaci ostaju samo u ovom pregledaču."
              className="mt-4"
            >
              Zapamti moje podatke za sledeći put
            </CheckboxField>
          </Section>
        </div>

        <div className="min-w-0 lg:sticky lg:top-[92px]">
          <Section
            id="checkout-step-4-title"
            title="Pregled"
            aside={
              <Link href={CART_URL} className={ASIDE_LINK}>
                Izmeni korpu
              </Link>
            }
          >
            <OrderSummary
              quote={quote}
              loading={quoteLoading}
              error={quoteError}
              onRetry={refresh}
              method={method}
              issues={issues}
              showFixActions={!serverFix}
              onRemove={removeItems}
              onFixQuantities={fixQuantities}
              onSwitchToPickup={switchToPickup}
              busy={submitting}
            />

            <div className="mt-4 space-y-4 border-t border-forest-900/10 pt-4">
              <CheckboxField
                id={FIELD_IDS.termsAccepted}
                name="termsAccepted"
                checked={termsAccepted}
                onChange={(checked) => {
                  setTermsAccepted(checked)
                  if (checked) setErrors((prev) => (prev.termsAccepted ? omitKey(prev, 'termsAccepted') : prev))
                }}
                error={errors.termsAccepted}
              >
                Prihvatam{' '}
                <Link href="/prodavnica/uslovi" target="_blank" className={LEGAL_LINK}>
                  uslove kupovine
                </Link>
                .
              </CheckboxField>
              <p className="font-sans text-[13px] leading-relaxed text-forest-900/60">
                Podatke koristimo samo za ovu porudžbinu.{' '}
                <Link href="/prodavnica/privatnost" target="_blank" className={LEGAL_LINK}>
                  Kako čuvamo podatke
                </Link>
              </p>

              <AnimatePresence initial={false}>
                {formError ? (
                  <motion.div
                    key="greska"
                    ref={errorBoxRef}
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <FormNotice tone="error" testId="checkout-error">
                      <p>{formError.message}</p>
                      {serverFix ? (
                        <div className="mt-3">
                          <CartFixActions
                            issues={serverIssues(serverFix, issues)}
                            onRemove={removeItems}
                            onFixQuantities={fixQuantities}
                            onSwitchToPickup={switchToPickup}
                            disabled={submitting}
                          />
                        </div>
                      ) : null}
                      {formError.code === 'IDEMPOTENCY_CONFLICT' ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <a
                            href={`tel:${phone.e164}`}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 font-bold text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100"
                          >
                            <Phone className="h-4 w-4" aria-hidden="true" />
                            {phone.display}
                          </a>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={startNewAttempt}
                            className="inline-flex min-h-[44px] items-center rounded-full bg-white px-4 font-bold text-forest-900 ring-1 ring-forest-900/15 hover:text-leaf-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Pošalji kao novu porudžbinu
                          </button>
                        </div>
                      ) : null}
                    </FormNotice>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-forest-900/[0.07] bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:static lg:z-auto lg:mt-4 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <button
                type="submit"
                data-testid="checkout-submit"
                disabled={submitting || waitingForQuote}
                className="mx-auto flex h-[60px] w-full max-w-xl items-center justify-center gap-2.5 rounded-full bg-leaf-700 px-5 font-sans text-white transition-colors hover:bg-leaf-800 disabled:cursor-wait disabled:opacity-80 lg:max-w-none"
              >
                {submitting || waitingForQuote ? (
                  <>
                    <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                    <span className="text-base font-extrabold">{submitting ? 'Šaljemo porudžbinu…' : 'Računamo iznos…'}</span>
                  </>
                ) : (
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-base font-extrabold">{ORDER_SUBMIT_LABEL}</span>
                    {quoteReady && quote ? (
                      <span className="text-[13px] font-semibold tabular-nums text-white/85">
                        {formatRsd(quote.total)}, plaćate {kurir ? 'kuriru' : 'u radnji'}
                      </span>
                    ) : null}
                  </span>
                )}
              </button>
            </div>
          </Section>
          <p className="mt-3 px-2 text-center font-sans text-sm text-forest-900/65">
            Radije telefonom?{' '}
            <a href={`tel:${phone.e164}`} className="font-bold text-forest-900 underline decoration-forest-900/25 underline-offset-2">
              {phone.display}
            </a>
          </p>
        </div>
      </div>

      {/* zamka za botove: ljudi ovo polje ne vide i ne popunjavaju */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-0 h-px w-px overflow-hidden">
        <label htmlFor="checkout-website">Veb-sajt</label>
        <input
          id="checkout-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>
    </form>
  )
}
