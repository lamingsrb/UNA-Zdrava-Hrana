'use client'

// Kasa (/prodavnica/porudzbina): 1) način preuzimanja, 2) podaci kupca, 3) pregled i slanje.
// Iznosi uvek dolaze iz serverskog obračuna, a porudžbina se šalje samo po svežem obračunu. Slanje je
// idempotentno: jedan ključ pokušaja važi do uspešne porudžbine, pa ponovljen klik, prekid veze ni
// izmena podataka posle nejasnog ishoda ne prave duplu porudžbinu.
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Clock, Loader2, LogIn, MapPin, Phone, ShieldCheck, ShoppingBag, User } from 'lucide-react'
import { LOGIN_URL, authLink } from '@/components/shop/account/next-path'
import { setDeliveryChoice } from '@/components/shop/storefront/delivery-choice'
import { apiGet, apiPost, errorMessage, fieldErrors, isAbortError, isShopApiError } from '@/lib/shop/api-client'
import { clearCart, removeManyFromCart, setCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatPhoneDisplay, formatRsd, orderCodeLabel } from '@/lib/shop/format'
import type { CartLine, CustomerUser, DeliveryMethod, PublicSettings } from '@/lib/shop/types'
import { ACCOUNT_URL, CART_URL, CHECKOUT_URL, SHOP_BASE, orderTrackingPath, orderTrackingUrl } from '@/lib/shop/urls'
import { orderInputSchema, type OrderInput } from '@/lib/shop/validation'
import { site } from '@/lib/site'
import { CheckboxField, FormNotice, TextAreaField, TextField } from './fields'
import { MethodCards } from './MethodCards'
import { CartFixActions, OrderSummary } from './OrderSummary'
import { hasLineIssues, paymentLabel, quoteIssues, type QuoteIssues } from './checkout-helpers'
import {
  clearAttempt,
  forgetRememberedCustomer,
  loadAttempt,
  loadRememberedCustomer,
  newIdempotencyKey,
  saveAttempt,
  saveRememberedCustomer,
  type CheckoutAttempt,
} from './checkout-storage'
import { useCheckoutQuote } from './use-checkout-quote'

type FieldKey =
  | 'firstName'
  | 'lastName'
  | 'phone'
  | 'email'
  | 'address'
  | 'city'
  | 'postalCode'
  | 'note'
  | 'termsAccepted'

const FIELD_ORDER: FieldKey[] = [
  'firstName',
  'lastName',
  'phone',
  'email',
  'address',
  'city',
  'postalCode',
  'note',
  'termsAccepted',
]

const FIELD_IDS: Record<FieldKey, string> = {
  firstName: 'checkout-first-name',
  lastName: 'checkout-last-name',
  phone: 'checkout-phone',
  email: 'checkout-email',
  address: 'checkout-address',
  city: 'checkout-city',
  postalCode: 'checkout-postal-code',
  note: 'checkout-note',
  termsAccepted: 'checkout-terms',
}

interface Values {
  firstName: string
  lastName: string
  phone: string
  email: string
  address: string
  city: string
  postalCode: string
  note: string
}
type ValueKey = keyof Values

const EMPTY_VALUES: Values = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  postalCode: '',
  note: '',
}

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
  /** porudžbina je vezana za prijavljeni nalog — stranica praćenja je otvara bez tokena */
  linked?: boolean
}

interface PlacedState {
  code: number
  /** false = pregledač ne čuva kolačiće, pa stranica praćenja ne može da se otvori na ovom uređaju */
  redirecting: boolean
}

const ORDER_URL = '/api/prodavnica/porudzbina'
const ME_URL = '/api/prodavnica/nalog/ja'
const SUBMIT_TIMEOUT_MS = 25000
const ORDER_SUBMIT_LABEL = 'Poručite uz obavezu plaćanja'
/** zamenski ključ samo za proveru u pregledaču — pravi ključ se dodeljuje pri slanju */
const CHECK_KEY = '00000000-0000-4000-8000-000000000000'
/** greška koju pravimo u pregledaču kada korpa ima stavke koje ne mogu da se pošalju */
const CART_ISSUES = 'CART_ISSUES'
/** obračun nije svež (osvežava se ili nije uspeo) — bez njega se porudžbina ne šalje */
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

function toFieldKey(path: string): FieldKey | null {
  const key = path.indexOf('customer.') === 0 ? path.slice('customer.'.length) : path
  return FIELD_ORDER.indexOf(key as FieldKey) >= 0 ? (key as FieldKey) : null
}

function omitKey(source: Record<string, string>, key: string): Record<string, string> {
  const next: Record<string, string> = {}
  Object.keys(source).forEach((k) => {
    if (k !== key) next[k] = source[k]
  })
  return next
}

/** Popunjava samo prazna polja — ono što je kupac već otkucao se ne dira. */
function fillEmpty(prev: Values, source: Partial<Values>): Values {
  const next: Values = { ...prev }
  const keys = Object.keys(source) as ValueKey[]
  let changed = false
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    const incoming = source[key]
    if (incoming && !next[key].trim()) {
      next[key] = incoming
      changed = true
    }
  }
  return changed ? next : prev
}

function optionalValue(value: string): string | null {
  return value.trim() ? value : null
}

function buildPayload(method: DeliveryMethod, values: Values, lines: CartLine[]) {
  const kurir = method === 'kurir'
  return {
    idempotencyKey: CHECK_KEY,
    deliveryMethod: method,
    customer: {
      firstName: values.firstName,
      lastName: values.lastName,
      email: optionalValue(values.email),
      phone: values.phone,
      address: kurir ? optionalValue(values.address) : null,
      city: kurir ? optionalValue(values.city) : null,
      postalCode: kurir ? optionalValue(values.postalCode) : null,
      note: optionalValue(values.note),
    },
    items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    termsAccepted: true as const,
  }
}

interface ClientCheck {
  errors: Record<string, string>
  general: string | null
  data: OrderInput | null
}

/** Ista šema kao na serveru; adresa se proverava i ručno da bi se sve greške videle odjednom. */
function checkOrder(method: DeliveryMethod, values: Values, lines: CartLine[], termsAccepted: boolean): ClientCheck {
  const result = orderInputSchema.safeParse(buildPayload(method, values, lines))
  const errors: Record<string, string> = {}
  let general: string | null = null
  if (!result.success) {
    const issues = result.error.issues
    for (let i = 0; i < issues.length; i++) {
      const key = toFieldKey(issues[i].path.join('.'))
      if (key) {
        if (!errors[key]) errors[key] = issues[i].message
      } else if (general === null) {
        general = issues[i].message
      }
    }
  }
  if (method === 'kurir') {
    if (!errors.address && values.address.replace(/\s+/g, ' ').trim().length < 5) {
      errors.address = 'Unesite adresu za dostavu.'
    }
    if (!errors.city && values.city.replace(/\s+/g, ' ').trim().length < 2) errors.city = 'Unesite mesto.'
    if (!errors.postalCode && !/^\d{5}$/.test(values.postalCode.replace(/\s+/g, ''))) {
      errors.postalCode = 'Poštanski broj ima 5 cifara.'
    }
  }
  if (!termsAccepted) errors.termsAccepted = 'Potrebno je da prihvatite uslove kupovine.'
  return { errors, general, data: result.success ? result.data : null }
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

function StepCard({
  step,
  titleId,
  title,
  description,
  aside,
  index,
  children,
}: {
  step: number
  titleId: string
  title: string
  description?: ReactNode
  aside?: ReactNode
  index: number
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.section
      aria-labelledby={titleId}
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: reduceMotion ? 0 : index * 0.07, ease: [0.22, 1, 0.36, 1] }}
      className="min-w-0 rounded-3xl border border-cream-200 bg-paper p-5 shadow-soft sm:p-7"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-forest-900 font-display text-base font-semibold text-cream-50"
          >
            {step}
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl font-semibold leading-tight text-forest-900 sm:text-2xl">
              {title}
            </h2>
            {description ? <p className="mt-1 font-sans text-sm leading-relaxed text-ink/60">{description}</p> : null}
          </div>
        </div>
        {aside ? <div className="flex-none">{aside}</div> : null}
      </div>
      {children}
    </motion.section>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-8" aria-busy="true">
      <p className="sr-only" role="status">
        Učitavamo kasu…
      </p>
      <div className="space-y-6" aria-hidden="true">
        {[150, 380].map((height, i) => (
          <div key={i} className="rounded-3xl border border-cream-200 bg-paper p-6 shadow-soft">
            <div className="mb-5 h-6 w-48 animate-pulse rounded-full bg-cream-200" />
            <div className="animate-pulse rounded-2xl bg-cream-100" style={{ height }} />
          </div>
        ))}
      </div>
      <div className="rounded-3xl border border-cream-200 bg-paper p-6 shadow-soft" aria-hidden="true">
        <div className="mb-5 h-6 w-32 animate-pulse rounded-full bg-cream-200" />
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-2xl bg-cream-100" />
          ))}
        </div>
        <div className="mt-6 h-14 animate-pulse rounded-full bg-cream-200" />
      </div>
    </div>
  )
}

function EmptyCheckout() {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="mx-auto max-w-lg rounded-3xl border border-cream-200 bg-paper px-6 py-12 text-center shadow-soft sm:px-10"
    >
      <span className="mx-auto mb-6 flex h-16 w-16 animate-float-slow items-center justify-center rounded-3xl bg-leaf-100 text-leaf-700 motion-reduce:animate-none">
        <ShoppingBag className="h-8 w-8" aria-hidden="true" />
      </span>
      <h2 className="text-balance font-display text-2xl font-semibold text-forest-900 sm:text-3xl">Korpa je prazna</h2>
      <p className="mx-auto mt-3 max-w-sm font-sans text-base leading-relaxed text-ink/65">
        Dodajte proizvode iz prodavnice, pa se vratite ovde da završite porudžbinu.
      </p>
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href={SHOP_BASE} className="btn btn-primary">
          Pogledajte ponudu
        </Link>
        <Link href={ACCOUNT_URL} className="btn btn-outline-dark">
          Moje porudžbine
        </Link>
      </div>
    </motion.div>
  )
}

function PlacedNotice({ placed }: { placed: PlacedState }) {
  const phone = site.phones.landline
  if (placed.redirecting) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-lg flex-col items-center rounded-3xl border border-leaf-200 bg-paper px-6 py-12 text-center shadow-soft"
      >
        <Loader2 className="h-10 w-10 animate-spin text-leaf-600 motion-reduce:animate-none" aria-hidden="true" />
        <p className="mt-5 font-display text-2xl font-semibold text-forest-900">Porudžbina je poslata!</p>
        <p className="mt-2 font-sans text-base text-ink/65">
          Broj porudžbine: <strong className="font-semibold text-forest-900">{orderCodeLabel(placed.code)}</strong>.
          Otvaramo stranicu za praćenje…
        </p>
      </div>
    )
  }
  // bez kolačića link za praćenje ne može da se zapamti — broj ostaje na ekranu, da kupac ne poruči ponovo
  return (
    <div
      role="status"
      data-testid="checkout-placed"
      className="mx-auto flex max-w-lg flex-col items-center rounded-3xl border border-leaf-200 bg-paper px-6 py-12 text-center shadow-soft"
    >
      <CheckCircle2 className="h-12 w-12 text-leaf-600" aria-hidden="true" />
      <p className="mt-5 font-display text-2xl font-semibold text-forest-900">Porudžbina je primljena!</p>
      <p className="mt-2 font-sans text-base text-ink/70">
        Broj porudžbine: <strong className="font-semibold text-forest-900">{orderCodeLabel(placed.code)}</strong>
      </p>
      <p className="mt-4 font-sans text-sm leading-relaxed text-ink/65">
        Vaš pregledač ne čuva kolačiće, pa stranicu za praćenje ne možemo da otvorimo na ovom uređaju. Javljamo vam se
        telefonom u vezi sa porudžbinom. Za pitanja pozovite{' '}
        <a href={`tel:${phone.e164}`} className="font-semibold text-leaf-800 underline underline-offset-2">
          {phone.display}
        </a>{' '}
        i navedite broj porudžbine.
      </p>
      <Link href={SHOP_BASE} className="btn btn-outline-dark mt-6">
        Nazad u prodavnicu
      </Link>
    </div>
  )
}

export function CheckoutForm({ settings, initialMethod }: { settings: PublicSettings; initialMethod: DeliveryMethod }) {
  const reduceMotion = useReducedMotion()
  const lines = useCart()
  const [mounted, setMounted] = useState(false)
  const [method, setMethod] = useState<DeliveryMethod>(initialMethod)
  const [values, setValues] = useState<Values>(EMPTY_VALUES)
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

  // korpa iz localStorage postoji tek u pregledaču; posle toga zapamćeni podaci i nalog
  useEffect(() => {
    setMounted(true)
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
        setValues((prev) =>
          fillEmpty(prev, {
            firstName: c.firstName,
            lastName: c.lastName,
            phone: c.phone ? formatPhoneDisplay(c.phone) : '',
            email: c.email,
            address: c.address || '',
            city: c.city || '',
            postalCode: c.postalCode || '',
          }),
        )
      })
      .catch(() => {
        // kupovina kao gost — popunjavanje iz naloga nije obavezno
      })
    return () => controller.abort()
  }, [])

  // ako se izabrani način isključi u podešavanjima, prelazimo na drugi dostupni
  useEffect(() => {
    if (method === 'kurir' ? courierOn : pickupOn) return
    if (method === 'kurir' ? pickupOn : courierOn) setMethod(method === 'kurir' ? 'preuzimanje' : 'kurir')
  }, [method, courierOn, pickupOn])

  const changeMethod = useCallback((next: DeliveryMethod) => {
    setMethod(next)
    // isti izbor vidi i korpa („Izmeni korpu" pa nazad u kasu ne vraća stari način)
    setDeliveryChoice(next)
    setFormError(null)
    try {
      window.history.replaceState(window.history.state, '', `${CHECKOUT_URL}?nacin=${next}`)
    } catch {
      // adresa stranice nije ključna za porudžbinu
    }
  }, [])

  const setField = useCallback((key: ValueKey, value: string) => {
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
        message:
          `Odgovor kasni. Proverite vezu sa internetom i kliknite „${ORDER_SUBMIT_LABEL}“ ponovo. Ista porudžbina neće biti poslata dvaput.`,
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
          message: `Porudžbinu iz ranijeg pokušaja smo verovatno već primili, sa podacima koje ste tada poslali. Pozovite nas na ${site.phones.landline.display} da proverimo ili izmenimo podatke. Ako vam treba još jedna porudžbina, izaberite „Pošalji kao novu porudžbinu".`,
          code: err.code,
        })
        break
      case 'PRICE_CHANGED':
        refresh()
        setFormError({ message: 'Cene su se promenile — proverite iznos i potvrdite ponovo.', code: err.code })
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

    const check = checkOrder(method, values, lines, termsAccepted)
    if (Object.keys(check.errors).length || !check.data) {
      setErrors(check.errors)
      setFormError({ message: check.general || 'Proverite označena polja — nešto nedostaje ili nije ispravno.' })
      if (!focusFirstError(check.errors)) revealError()
      return
    }
    setErrors({})

    // šalje se samo po svežem serverskom obračunu za ovu korpu i ovaj način — kupac plaća iznos koji je video
    if (!fresh || !quote) {
      if (!quoteLoading) refresh()
      setFormError({
        message: quoteError
          ? `Iznos porudžbine nije osvežen. Proverite vezu sa internetom, sačekajte da se pregled osveži i kliknite „${ORDER_SUBMIT_LABEL}“ ponovo.`
          : `Osvežavamo iznos porudžbine. Sačekajte trenutak i kliknite „${ORDER_SUBMIT_LABEL}“ ponovo.`,
        code: QUOTE_NOT_READY,
      })
      revealError()
      return
    }
    if (hasLineIssues(issues)) {
      setFormError({
        message: 'Pre slanja uskladite korpu — artikli sa napomenom u pregledu ne mogu da se pošalju ovako.',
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
      ...buildPayload(method, values, lines),
      idempotencyKey: attempt.key,
      termsAccepted: true,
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
      attemptRef.current = null
      if (rememberMe) {
        saveRememberedCustomer({
          firstName: values.firstName,
          lastName: values.lastName,
          phone: values.phone,
          email: values.email,
          address: values.address,
          city: values.city,
          postalCode: values.postalCode,
        })
      } else {
        forgetRememberedCustomer()
      }
      // prijavljenom vlasniku stranica sama nalazi porudžbinu — token ne ostaje u kolačiću na tom uređaju;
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
    else setFormError({ message: `Kliknite „${ORDER_SUBMIT_LABEL}“ da pošaljete novu porudžbinu.` })
  }

  if (!mounted) return <CheckoutSkeleton />
  if (placed) return <PlacedNotice placed={placed} />
  if (!lines.length) return <EmptyCheckout />

  const anyMethod = courierOn || pickupOn
  const loginHref = authLink(LOGIN_URL, `${CHECKOUT_URL}?nacin=${method}`)
  const switchToPickup = kurir && pickupOn ? () => changeMethod('preuzimanje') : null
  const serverFix = formError && formError.productIds && formError.productIds.length ? formError : null
  const phone = site.phones.landline
  const quoteReady = fresh && quote !== null
  // dok se obračun računa dugme čeka; posle greške ostaje aktivno i pokreće novi obračun
  const waitingForQuote = !quoteReady && !quoteError

  return (
    <form
      ref={formRef}
      data-testid="checkout-form"
      noValidate
      onSubmit={onSubmit}
      aria-busy={submitting}
      className="relative"
    >
      {!live.storeOpen ? (
        <div
          data-testid="checkout-store-closed"
          role="status"
          className="mb-6 flex items-start gap-3 rounded-3xl border border-honey-300 bg-honey-50 p-4 font-sans text-forest-900 sm:p-5"
        >
          <Clock className="mt-0.5 h-5 w-5 flex-none text-honey-700" aria-hidden="true" />
          <div className="space-y-1 text-sm leading-relaxed sm:text-base">
            <p className="font-semibold">Online prodavnica trenutno ne prima porudžbine.</p>
            {live.closedMessage ? <p>{live.closedMessage}</p> : null}
            <p>
              Možete nas pozvati na{' '}
              <a href={`tel:${phone.e164}`} className="font-semibold text-leaf-800 underline underline-offset-2">
                {phone.display}
              </a>
              .
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-6">
          <StepCard
            step={1}
            index={0}
            titleId="checkout-step-1-title"
            title="Način preuzimanja"
            description="Plaćate tek kada preuzmete porudžbinu."
          >
            <MethodCards value={method} onChange={changeMethod} settings={live} />
            {!anyMethod ? (
              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 font-sans text-sm text-rose-900">
                <Phone className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                <span>
                  Trenutno nijedan način preuzimanja nije dostupan. Poručite telefonom na{' '}
                  <a href={`tel:${phone.e164}`} className="font-semibold underline underline-offset-2">
                    {phone.display}
                  </a>
                  .
                </span>
              </p>
            ) : null}
            {live.orderCutoffText ? (
              <p className="mt-4 flex items-start gap-2 font-sans text-sm leading-relaxed text-ink/65">
                <Clock className="mt-0.5 h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
                <span>{live.orderCutoffText}</span>
              </p>
            ) : null}
          </StepCard>

          <StepCard
            step={2}
            index={1}
            titleId="checkout-step-2-title"
            title="Vaši podaci"
            description={
              customer
                ? 'Podatke smo preuzeli iz vašeg naloga — proverite ih pre slanja.'
                : 'Nalog nije potreban — dovoljni su podaci za isporuku.'
            }
            aside={
              customer ? (
                <p className="inline-flex items-center gap-2 rounded-full bg-leaf-50 px-3 py-2 font-sans text-sm text-leaf-900 ring-1 ring-leaf-200">
                  <User className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Prijavljeni ste kao <strong className="font-semibold">{customer.firstName}</strong>
                  </span>
                </p>
              ) : (
                <Link
                  href={loginHref}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/10 bg-white px-4 font-sans text-sm font-semibold text-forest-900 transition hover:border-leaf-400 hover:text-leaf-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Imate nalog? Prijavite se
                </Link>
              )
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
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
                hint="Format 06x xxx xxxx — na ovaj broj vas kontaktiramo u vezi sa porudžbinom."
                autoComplete="tel"
                placeholder="06x xxx xxxx"
                maxLength={40}
                required
              />
              <TextField
                id={FIELD_IDS.email}
                name="email"
                label="E-mail"
                type="email"
                inputMode="email"
                value={values.email}
                onChange={(v) => setField('email', v)}
                error={errors.email}
                hint="Još jedan način da vas kontaktiramo u vezi sa porudžbinom."
                autoComplete="email"
                autoCapitalize="none"
                maxLength={254}
                optional
              />

              <div className="-mx-1 overflow-hidden px-1 sm:col-span-2">
                <AnimatePresence initial={false} mode="wait">
                  {kurir ? (
                    <motion.div
                      key="adresa"
                      initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="grid gap-4 pb-1 pt-1 sm:grid-cols-[minmax(0,1fr)_170px]">
                        <TextField
                          id={FIELD_IDS.address}
                          name="address"
                          label="Adresa"
                          value={values.address}
                          onChange={(v) => setField('address', v)}
                          error={errors.address}
                          hint="Ulica i broj, uz sprat i stan ako je zgrada."
                          autoComplete="street-address"
                          maxLength={200}
                          className="sm:col-span-2"
                          required
                        />
                        <TextField
                          id={FIELD_IDS.city}
                          name="city"
                          label="Mesto"
                          value={values.city}
                          onChange={(v) => setField('city', v)}
                          error={errors.city}
                          autoComplete="address-level2"
                          autoCapitalize="words"
                          maxLength={80}
                          required
                        />
                        <TextField
                          id={FIELD_IDS.postalCode}
                          name="postalCode"
                          label="Poštanski broj"
                          inputMode="numeric"
                          value={values.postalCode}
                          onChange={(v) => setField('postalCode', v)}
                          error={errors.postalCode}
                          autoComplete="postal-code"
                          placeholder="34000"
                          maxLength={8}
                          required
                        />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="radnja"
                      initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="flex items-start gap-3 rounded-2xl bg-cream-100 px-4 py-4 font-sans text-sm leading-relaxed text-forest-900">
                        <MapPin className="mt-0.5 h-5 w-5 flex-none text-leaf-700" aria-hidden="true" />
                        <div>
                          <p className="font-semibold">
                            {site.address.street}, {site.address.landmarkInline}, {site.address.city}
                          </p>
                          <p className="mt-1 text-ink/65">
                            {site.hours.weekdays.label} {site.hours.weekdays.opens}–{site.hours.weekdays.closes} ·{' '}
                            {site.hours.sunday.label} {site.hours.sunday.opens}–{site.hours.sunday.closes}
                          </p>
                          <p className="mt-2 text-ink/65">
                            Dođite kada porudžbina na stranici za praćenje dobije status „Spremna za preuzimanje".
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <TextAreaField
                id={FIELD_IDS.note}
                name="note"
                label="Napomena"
                value={values.note}
                onChange={(v) => setField('note', v)}
                error={errors.note}
                hint={kurir ? 'Npr. interfon, sprat ili kada ste najčešće kod kuće.' : 'Npr. kada planirate da dođete po porudžbinu.'}
                maxLength={500}
                optional
                className="sm:col-span-2"
              />

              <CheckboxField
                id="checkout-remember"
                name="rememberMe"
                checked={rememberMe}
                onChange={(checked) => {
                  setRememberMe(checked)
                  if (!checked) forgetRememberedCustomer()
                }}
                hint="Čuvaju se samo u ovom pregledaču, posle slanja porudžbine. Isključite da ih obrišete."
                className="sm:col-span-2"
              >
                Zapamti moje podatke na ovom uređaju
              </CheckboxField>
            </div>
          </StepCard>
        </div>

        <StepCard
          step={3}
          index={2}
          titleId="checkout-step-3-title"
          title="Pregled"
          aside={
            <Link
              href={CART_URL}
              className="inline-flex min-h-[44px] items-center rounded-full px-3 font-sans text-sm font-semibold text-leaf-700 underline-offset-4 transition hover:text-leaf-900 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25"
            >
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
            settings={live}
            issues={issues}
            showFixActions={!serverFix}
            onRemove={removeItems}
            onFixQuantities={fixQuantities}
            onSwitchToPickup={switchToPickup}
            busy={submitting}
          />

          <p className="mt-5 flex items-start gap-2.5 rounded-2xl bg-leaf-50 px-4 py-3 font-sans text-sm leading-relaxed text-leaf-900 ring-1 ring-leaf-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
            <span>{paymentLabel(kurir ? 'pouzece' : 'u_radnji')}. Ne plaćate ništa unapred.</span>
          </p>

          <div className="mt-6 space-y-5 border-t border-ink/10 pt-6">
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
              <Link
                href="/prodavnica/uslovi"
                target="_blank"
                className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
              >
                uslove kupovine
              </Link>{' '}
              i{' '}
              <Link
                href="/prodavnica/privatnost"
                target="_blank"
                className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
              >
                politiku privatnosti
              </Link>
              .
            </CheckboxField>

            <AnimatePresence initial={false}>
              {formError ? (
                <motion.div
                  key="greska"
                  ref={errorBoxRef}
                  initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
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
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-rose-300 bg-white px-4 font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/20"
                        >
                          <Phone className="h-4 w-4" aria-hidden="true" />
                          {phone.display}
                        </a>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={startNewAttempt}
                          className="inline-flex min-h-[44px] items-center rounded-full border border-ink/15 bg-white px-4 font-semibold text-forest-900 transition hover:border-leaf-400 hover:text-leaf-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Pošalji kao novu porudžbinu
                        </button>
                      </div>
                    ) : null}
                  </FormNotice>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <button
              type="submit"
              data-testid="checkout-submit"
              disabled={submitting || waitingForQuote}
              className="btn btn-primary min-h-[56px] w-full text-base disabled:cursor-wait disabled:opacity-80"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Šaljemo porudžbinu…
                </>
              ) : waitingForQuote ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Računamo iznos…
                </>
              ) : (
                <>
                  {ORDER_SUBMIT_LABEL}
                  {quoteReady && quote ? <span className="tabular-nums"> · {formatRsd(quote.total)}</span> : null}
                </>
              )}
            </button>
            <p className="text-center font-sans text-sm leading-relaxed text-ink/55">
              Pitanja? Pozovite nas na{' '}
              <a href={`tel:${phone.e164}`} className="font-semibold text-forest-900 underline underline-offset-2">
                {phone.display}
              </a>
              .
            </p>
          </div>
        </StepCard>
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
