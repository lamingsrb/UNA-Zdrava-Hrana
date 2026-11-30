'use client'

// Kontrolna tabla — podešavanja prodavnice (jedan red u bazi). Grupe: Prodavnica, Dostava i preuzimanje,
// Podaci prodavca i Uslovi kupovine (samo prikaz). Čuva se PUT /api/admin/podesavanja uz expectedUpdatedAt;
// 409 { reason: 'stale' } znači da je neko drugi u međuvremenu sačuvao — nudi se učitavanje najnovijih
// vrednosti ili zadržavanje svojih izmena. Lepljiva traka na dnu pokazuje nesačuvane izmene.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Briefcase,
  CheckCircle,
  FileText,
  Power,
  RotateCcw,
  Save,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Field,
  Panel,
  TextArea,
  TextInput,
  Toggle,
  useLeaveGuard,
  useToast,
} from '@/components/admin/ui'
import { apiGet, apiPut, errorMessage, fieldErrors, isShopApiError } from '@/lib/shop/api-client'
import type { AdminSettings } from '@/lib/shop/admin/ops-admin'
import { deliveryFeeSentence, formatDateTime, formatRsd, plural, timeAgo } from '@/lib/shop/format'
import { EASE_OUT } from './motion'

type FeeMode = 'tariff' | 'fixed'

interface FormState {
  storeOpen: boolean
  closedMessage: string
  announcement: string
  courierEnabled: boolean
  pickupEnabled: boolean
  courierName: string
  feeMode: FeeMode
  deliveryFee: string
  freeDeliveryEnabled: boolean
  freeDeliveryOver: string
  deliveryTimeText: string
  orderCutoffText: string
  minOrder: string
  sellerName: string
  sellerPib: string
  sellerMb: string
  sellerAddress: string
  sellerEmail: string
  sellerPhone: string
}

interface SettingsPayload {
  storeOpen: boolean
  closedMessage: string | null
  announcement: string | null
  courierEnabled: boolean
  pickupEnabled: boolean
  courierName: string
  deliveryFee: number | null
  freeDeliveryOver: number | null
  deliveryTimeText: string | null
  orderCutoffText: string | null
  minOrder: number
  sellerName: string | null
  sellerPib: string | null
  sellerMb: string | null
  sellerAddress: string | null
  sellerEmail: string | null
  sellerPhone: string | null
}

type FormErrors = Record<string, string>

/** Najveće dužine — iste kao u settingsUpdateSchema na serveru. */
const MAX_LEN = {
  closedMessage: 300,
  announcement: 300,
  courierName: 80,
  deliveryTimeText: 80,
  orderCutoffText: 200,
  sellerName: 120,
  sellerAddress: 200,
  sellerEmail: 254,
  sellerPhone: 40,
}
const MAX_DELIVERY_FEE = 100000
const MAX_AMOUNT = 10000000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AMOUNT_HINT = 'Upišite iznos u dinarima — samo cifre, decimale posle zareza.'

/** Redosled polja na strani: prvo neispravno polje dobija fokus. */
const FIELD_ORDER: Array<[string, string]> = [
  ['storeOpen', 'settings-store-open'],
  ['closedMessage', 'settings-closed-message'],
  ['announcement', 'settings-announcement'],
  ['courierEnabled', 'settings-courier-enabled'],
  ['pickupEnabled', 'settings-pickup-enabled'],
  ['courierName', 'settings-courier-name'],
  ['deliveryFee', 'settings-delivery-fee'],
  ['freeDeliveryOver', 'settings-free-over'],
  ['deliveryTimeText', 'settings-delivery-time'],
  ['orderCutoffText', 'settings-order-cutoff'],
  ['minOrder', 'settings-min-order'],
  ['sellerName', 'settings-seller-name'],
  ['sellerPib', 'settings-seller-pib'],
  ['sellerMb', 'settings-seller-mb'],
  ['sellerAddress', 'settings-seller-address'],
  ['sellerEmail', 'settings-seller-email'],
  ['sellerPhone', 'settings-seller-phone'],
]

/** Kada se promeni polje levo, serverska greška polja desno više ne važi. */
const RELATED_ERRORS: Record<string, string[]> = {
  storeOpen: ['courierEnabled'],
  pickupEnabled: ['courierEnabled'],
  feeMode: ['deliveryFee'],
  freeDeliveryEnabled: ['freeDeliveryOver'],
}

function collapse(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** Isto čišćenje kao na serveru za višeredni tekst. */
function collapseMultiline(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function textOrNull(value: string, multiline = false): string | null {
  const text = multiline ? collapseMultiline(value) : collapse(value)
  return text ? text : null
}

function digitsOnly(value: string): string {
  return value.replace(/[\s.\-]/g, '')
}

function amountToInput(value: number): string {
  return value % 1 === 0 ? String(value) : value.toFixed(2).replace('.', ',')
}

/** "1.234,50", "1234,5", "1 500", "1500 RSD" → broj; neispravno ili prazno → null. */
function parseAmount(raw: string): number | null {
  let text = raw.replace(/\s+/g, '').replace(/(rsd|din\.?)$/i, '')
  if (!text) return null
  if (text.indexOf('.') >= 0 && text.indexOf(',') >= 0) text = text.replace(/\./g, '').replace(',', '.')
  else if (text.indexOf(',') >= 0) text = text.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const value = Number(text)
  return isFinite(value) ? Math.round(value * 100) / 100 : null
}

function toForm(settings: AdminSettings): FormState {
  return {
    storeOpen: settings.storeOpen,
    closedMessage: settings.closedMessage || '',
    announcement: settings.announcement || '',
    courierEnabled: settings.courierEnabled,
    pickupEnabled: settings.pickupEnabled,
    courierName: settings.courierName || '',
    feeMode: settings.deliveryFee === null ? 'tariff' : 'fixed',
    deliveryFee: settings.deliveryFee === null ? '' : amountToInput(settings.deliveryFee),
    freeDeliveryEnabled: settings.freeDeliveryOver !== null,
    freeDeliveryOver: settings.freeDeliveryOver === null ? '' : amountToInput(settings.freeDeliveryOver),
    deliveryTimeText: settings.deliveryTimeText || '',
    orderCutoffText: settings.orderCutoffText || '',
    minOrder: amountToInput(settings.minOrder),
    sellerName: settings.sellerName || '',
    sellerPib: settings.sellerPib || '',
    sellerMb: settings.sellerMb || '',
    sellerAddress: settings.sellerAddress || '',
    sellerEmail: settings.sellerEmail || '',
    sellerPhone: settings.sellerPhone || '',
  }
}

function assignField<K extends keyof FormState>(target: FormState, key: K, value: FormState[K]): void {
  target[key] = value
}

/** Najnovije sačuvano stanje, uz samo ona polja koja je korisnik promenio u odnosu na učitano. */
function mergeChangedFields(mine: FormState, loaded: FormState, latest: FormState): FormState {
  const next: FormState = { ...latest }
  const keys = Object.keys(mine) as Array<keyof FormState>
  keys.forEach((key) => {
    if (mine[key] !== loaded[key]) assignField(next, key, mine[key])
  })
  return next
}

/** Poziva se tek kada validateForm nema grešaka. */
function toPayload(form: FormState): SettingsPayload {
  const fee = parseAmount(form.deliveryFee)
  const minOrder = parseAmount(form.minOrder)
  return {
    storeOpen: form.storeOpen,
    closedMessage: textOrNull(form.closedMessage, true),
    announcement: textOrNull(form.announcement),
    courierEnabled: form.courierEnabled,
    pickupEnabled: form.pickupEnabled,
    courierName: collapse(form.courierName),
    deliveryFee: form.feeMode === 'fixed' ? (fee === null ? 0 : fee) : null,
    freeDeliveryOver: form.freeDeliveryEnabled ? parseAmount(form.freeDeliveryOver) : null,
    deliveryTimeText: textOrNull(form.deliveryTimeText),
    orderCutoffText: textOrNull(form.orderCutoffText),
    minOrder: minOrder === null ? 0 : minOrder,
    sellerName: textOrNull(form.sellerName),
    sellerPib: digitsOnly(form.sellerPib) || null,
    sellerMb: digitsOnly(form.sellerMb) || null,
    sellerAddress: textOrNull(form.sellerAddress),
    sellerEmail: form.sellerEmail.trim().toLowerCase() || null,
    sellerPhone: textOrNull(form.sellerPhone),
  }
}

/** Normalizovan prikaz forme za poređenje sa sačuvanim stanjem (oznaka nesačuvanih izmena). */
function snapshot(form: FormState): Record<string, string> {
  const amount = (raw: string): string => {
    const value = parseAmount(raw)
    return value === null ? `?${raw.trim()}` : String(value)
  }
  return {
    storeOpen: form.storeOpen ? '1' : '0',
    closedMessage: collapseMultiline(form.closedMessage),
    announcement: collapse(form.announcement),
    courierEnabled: form.courierEnabled ? '1' : '0',
    pickupEnabled: form.pickupEnabled ? '1' : '0',
    courierName: collapse(form.courierName),
    deliveryFee: form.feeMode === 'fixed' ? amount(form.deliveryFee) : 'null',
    freeDeliveryOver: form.freeDeliveryEnabled ? amount(form.freeDeliveryOver) : 'null',
    deliveryTimeText: collapse(form.deliveryTimeText),
    orderCutoffText: collapse(form.orderCutoffText),
    minOrder: amount(form.minOrder),
    sellerName: collapse(form.sellerName),
    sellerPib: digitsOnly(form.sellerPib),
    sellerMb: digitsOnly(form.sellerMb),
    sellerAddress: collapse(form.sellerAddress),
    sellerEmail: form.sellerEmail.trim().toLowerCase(),
    sellerPhone: collapse(form.sellerPhone),
  }
}

function changedKeys(current: Record<string, string>, saved: Record<string, string>): string[] {
  return Object.keys(current).filter((key) => current[key] !== saved[key])
}

function validateForm(form: FormState): FormErrors {
  const errors: FormErrors = {}
  const tooLong = (key: keyof typeof MAX_LEN, value: string, label: string) => {
    if (value.length > MAX_LEN[key]) errors[key] = `${label}: najviše ${MAX_LEN[key]} znakova.`
  }

  tooLong('closedMessage', collapseMultiline(form.closedMessage), 'Poruka')
  tooLong('announcement', collapse(form.announcement), 'Obaveštenje')

  const courierName = collapse(form.courierName)
  if (!courierName) errors.courierName = 'Upišite naziv kurirske službe.'
  else tooLong('courierName', courierName, 'Kurirska služba')

  // rok isporuke nije obavezan: bez njega kupac ne vidi obećan rok
  tooLong('deliveryTimeText', collapse(form.deliveryTimeText), 'Rok isporuke')

  tooLong('orderCutoffText', collapse(form.orderCutoffText), 'Rok za porudžbine')

  if (form.feeMode === 'fixed') {
    const fee = parseAmount(form.deliveryFee)
    if (!form.deliveryFee.trim()) errors.deliveryFee = 'Upišite cenu dostave (0 = besplatna dostava).'
    else if (fee === null) errors.deliveryFee = AMOUNT_HINT
    else if (fee > MAX_DELIVERY_FEE) errors.deliveryFee = `Cena dostave: najviše ${formatRsd(MAX_DELIVERY_FEE)}.`
  }

  if (form.freeDeliveryEnabled) {
    const over = parseAmount(form.freeDeliveryOver)
    if (!form.freeDeliveryOver.trim()) errors.freeDeliveryOver = 'Upišite iznos ili isključite besplatnu dostavu.'
    else if (over === null) errors.freeDeliveryOver = AMOUNT_HINT
    else if (over <= 0) errors.freeDeliveryOver = 'Upišite iznos veći od 0.'
    else if (over > MAX_AMOUNT) errors.freeDeliveryOver = `Najviše ${formatRsd(MAX_AMOUNT)}.`
  }

  const minOrder = parseAmount(form.minOrder)
  if (!form.minOrder.trim()) errors.minOrder = 'Upišite iznos (0 = bez minimuma).'
  else if (minOrder === null) errors.minOrder = AMOUNT_HINT
  else if (minOrder > MAX_AMOUNT) errors.minOrder = `Najviše ${formatRsd(MAX_AMOUNT)}.`

  if (form.storeOpen && !form.courierEnabled && !form.pickupEnabled) {
    errors.courierEnabled = 'Uključite bar jedan način isporuke ili zatvorite prodavnicu.'
  }

  tooLong('sellerName', collapse(form.sellerName), 'Naziv prodavca')
  const pib = digitsOnly(form.sellerPib)
  if (pib && !/^[0-9]{9}$/.test(pib)) errors.sellerPib = 'PIB ima tačno 9 cifara.'
  const mb = digitsOnly(form.sellerMb)
  if (mb && !/^[0-9]{8}$/.test(mb)) errors.sellerMb = 'Matični broj ima tačno 8 cifara.'
  tooLong('sellerAddress', collapse(form.sellerAddress), 'Adresa')
  const email = form.sellerEmail.trim()
  if (email && (email.length > MAX_LEN.sellerEmail || !EMAIL_RE.test(email))) {
    errors.sellerEmail = 'Upišite ispravnu adresu e-pošte.'
  }
  tooLong('sellerPhone', collapse(form.sellerPhone), 'Telefon')
  return errors
}

/** Pravila isporuke kako ih kupac doživljava — isti obračun kao u korpi (cart-quote). */
function deliverySummary(form: FormState): string[] {
  const lines: string[] = []
  if (form.courierEnabled) {
    const courierName = collapse(form.courierName) || 'kurirska služba'
    const fee = form.feeMode === 'fixed' ? parseAmount(form.deliveryFee) : null
    const over = form.freeDeliveryEnabled ? parseAmount(form.freeDeliveryOver) : null
    if (form.feeMode === 'fixed' && fee === null) {
      lines.push('Upišite cenu dostave da biste videli kako glasi za kupce.')
    } else {
      lines.push(deliveryFeeSentence({ deliveryFee: fee, freeDeliveryOver: over, courierName }))
      if (form.feeMode === 'tariff' && over !== null && over > 0) {
        lines.push(`Za porudžbine od ${formatRsd(over)} dostava je besplatna.`)
      }
    }
    const time = collapse(form.deliveryTimeText)
    if (time) lines.push(`Rok isporuke: ${time}${/[.!?]$/.test(time) ? '' : '.'}`)
  } else {
    lines.push('Dostava kurirom je isključena.')
  }
  lines.push(form.pickupEnabled ? 'Lično preuzimanje je bez troška dostave.' : 'Lično preuzimanje je isključeno.')
  const minOrder = parseAmount(form.minOrder)
  if (minOrder !== null && minOrder > 0) lines.push(`Najmanja porudžbina: ${formatRsd(minOrder)}.`)
  return lines
}

function isStaleError(err: unknown): boolean {
  if (!isShopApiError(err) || err.status !== 409) return false
  const details = err.details as { reason?: unknown } | null | undefined
  return Boolean(details && details.reason === 'stale')
}

export function SettingsForm({ initial }: { initial: AdminSettings }) {
  const reduce = useReducedMotion()
  const toast = useToast()

  const [baseline, setBaseline] = useState<AdminSettings>(initial)
  const [form, setForm] = useState<FormState>(() => toForm(initial))
  const [attempted, setAttempted] = useState(false)
  const [serverErrors, setServerErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [stale, setStale] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const clientErrors = useMemo(() => validateForm(form), [form])
  const errors: FormErrors = attempted ? { ...serverErrors, ...clientErrors } : serverErrors
  const savedSnapshot = useMemo(() => snapshot(toForm(baseline)), [baseline])
  const changed = useMemo(() => changedKeys(snapshot(form), savedSnapshot), [form, savedSnapshot])
  const dirty = changed.length > 0
  const summary = useMemo(() => deliverySummary(form), [form])

  // nesačuvane izmene: upozorenje i pri zatvaranju kartice i pri kliku na link u meniju
  useLeaveGuard(dirty)

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    const cleared = [String(key)].concat(RELATED_ERRORS[String(key)] || [])
    setServerErrors((prev) => {
      if (!cleared.some((name) => prev[name])) return prev
      const next: FormErrors = { ...prev }
      cleared.forEach((name) => {
        delete next[name]
      })
      return next
    })
  }

  const focusFirstError = (found: FormErrors) => {
    for (const [key, id] of FIELD_ORDER) {
      if (!found[key]) continue
      const element = document.getElementById(id)
      if (element) {
        element.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
        element.focus({ preventScroll: true })
      }
      return
    }
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setAttempted(true)
    const found = validateForm(form)
    const count = Object.keys(found).length
    if (count > 0) {
      toast.error(
        'Proverite označena polja',
        count === 1 ? 'Jedno polje nije ispravno popunjeno.' : `Neispravno popunjenih polja: ${count}.`,
      )
      window.requestAnimationFrame(() => focusFirstError(found))
      return
    }
    if (!dirty) {
      toast.info('Nema izmena za čuvanje')
      return
    }
    setSaving(true)
    try {
      const res = await apiPut<{ settings: AdminSettings }>('/api/admin/podesavanja', {
        ...toPayload(form),
        expectedUpdatedAt: baseline.updatedAt,
      })
      setBaseline(res.settings)
      setForm(toForm(res.settings))
      setServerErrors({})
      setAttempted(false)
      setStale(false)
      setNow(Date.now())
      toast.success(
        'Podešavanja su sačuvana',
        res.settings.storeOpen ? 'Prodavnica je otvorena za porudžbine.' : 'Prodavnica je zatvorena za nove porudžbine.',
      )
    } catch (err) {
      if (isStaleError(err)) {
        setStale(true)
        toast.warning('Neko je u međuvremenu sačuvao izmene', 'Učitajte najnovije vrednosti ili zadržite svoje izmene.')
      } else {
        const fields = fieldErrors(err)
        if (Object.keys(fields).length > 0) {
          setServerErrors(fields)
          window.requestAnimationFrame(() => focusFirstError(fields))
        }
        toast.error('Podešavanja nisu sačuvana', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      }
    } finally {
      setSaving(false)
    }
  }

  const fetchLatest = async (): Promise<AdminSettings | null> => {
    try {
      const res = await apiGet<{ settings: AdminSettings }>('/api/admin/podesavanja')
      return res.settings
    } catch (err) {
      toast.error('Najnovija podešavanja nisu učitana', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      return null
    }
  }

  const loadLatest = async () => {
    if (reloading) return
    setReloading(true)
    const latest = await fetchLatest()
    if (latest) {
      setBaseline(latest)
      setForm(toForm(latest))
      setServerErrors({})
      setAttempted(false)
      setStale(false)
      setNow(Date.now())
      toast.info('Učitana su najnovija podešavanja')
    }
    setReloading(false)
  }

  const keepMine = async () => {
    if (reloading) return
    setReloading(true)
    const latest = await fetchLatest()
    if (latest) {
      // zadržavaju se samo polja koja ste vi menjali; ostala dobijaju najnovije (tuđe) sačuvane vrednosti
      setForm(mergeChangedFields(form, toForm(baseline), toForm(latest)))
      setBaseline(latest)
      setStale(false)
      setNow(Date.now())
      toast.info('Vaše izmene su zadržane', 'Sačuvajte ponovo — menjaju se samo polja koja ste vi izmenili.')
    }
    setReloading(false)
  }

  const discard = () => {
    setForm(toForm(baseline))
    setServerErrors({})
    setAttempted(false)
  }

  const reveal = {
    initial: reduce ? false : { height: 0, opacity: 0 },
    animate: { height: 'auto', opacity: 1 },
    exit: reduce ? { opacity: 0 } : { height: 0, opacity: 0 },
    transition: { duration: reduce ? 0 : 0.24, ease: EASE_OUT },
  }

  return (
    <>
      <AdminPageHeader
        eyebrow="Prodavnica"
        title="Podešavanja"
        description="Otvaranje prodavnice, dostava i preuzimanje, podaci prodavca."
      />

      <form data-testid="admin-settings-form" onSubmit={save} noValidate className="max-w-3xl space-y-5">
        <Panel
          title={<SectionTitle icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}>Prodavnica</SectionTitle>}
          description="Da li kupci trenutno mogu da poručuju i koje poruke vide."
        >
          <StoreSwitch
            open={form.storeOpen}
            reduce={Boolean(reduce)}
            onToggle={() => update('storeOpen', !form.storeOpen)}
          />
          <div className="mt-5 space-y-4">
            <Field
              label="Poruka kada je prodavnica zatvorena"
              htmlFor="settings-closed-message"
              hint="Kupci je vide u prodavnici dok je zatvorena. Prazno = podrazumevana poruka."
              error={errors.closedMessage || null}
              aside={<CharCount value={form.closedMessage} max={MAX_LEN.closedMessage} />}
            >
              <TextArea
                id="settings-closed-message"
                rows={3}
                value={form.closedMessage}
                maxLength={MAX_LEN.closedMessage}
                invalid={Boolean(errors.closedMessage)}
                onChange={(event) => update('closedMessage', event.target.value)}
              />
            </Field>
            <Field
              label="Obaveštenje"
              htmlFor="settings-announcement"
              hint="Kratka poruka koju kupci vide u prodavnici. Prazno = bez obaveštenja."
              error={errors.announcement || null}
              aside={<CharCount value={form.announcement} max={MAX_LEN.announcement} />}
            >
              <TextInput
                id="settings-announcement"
                value={form.announcement}
                maxLength={MAX_LEN.announcement}
                autoComplete="off"
                invalid={Boolean(errors.announcement)}
                onChange={(event) => update('announcement', event.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title={<SectionTitle icon={<Truck className="h-4 w-4" aria-hidden="true" />}>Dostava i preuzimanje</SectionTitle>}
          description="Načini isporuke, cena dostave i rokovi."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-cream-100/[0.03] p-3.5 ring-1 ring-cream-100/10">
              <Toggle
                id="settings-courier-enabled"
                checked={form.courierEnabled}
                onChange={(next) => update('courierEnabled', next)}
                label="Dostava kurirom"
                description="Kupci mogu da izaberu slanje na adresu."
              />
            </div>
            <div className="rounded-2xl bg-cream-100/[0.03] p-3.5 ring-1 ring-cream-100/10">
              <Toggle
                id="settings-pickup-enabled"
                checked={form.pickupEnabled}
                onChange={(next) => update('pickupEnabled', next)}
                label="Lično preuzimanje"
                description="Kupci sami preuzimaju porudžbinu, bez troška dostave."
              />
            </div>
          </div>
          {errors.courierEnabled ? (
            <p role="alert" className={`mt-2 flex items-start gap-1.5 ${ADMIN.error}`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {errors.courierEnabled}
            </p>
          ) : null}

          <div className="mt-6 space-y-4">
            <Field
              label="Kurirska služba"
              htmlFor="settings-courier-name"
              required
              hint="Naziv koji kupci vide uz cenu dostave."
              error={errors.courierName || null}
            >
              <TextInput
                id="settings-courier-name"
                value={form.courierName}
                maxLength={MAX_LEN.courierName}
                autoComplete="off"
                invalid={Boolean(errors.courierName)}
                onChange={(event) => update('courierName', event.target.value)}
              />
            </Field>

            <fieldset>
              <legend className={ADMIN.label}>Cena dostave</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <ChoiceCard
                  name="settings-fee-mode"
                  checked={form.feeMode === 'tariff'}
                  onSelect={() => update('feeMode', 'tariff')}
                  title="Po cenovniku kurira"
                  description="Kupac plaća dostavu kuriru pri preuzimanju paketa."
                />
                <ChoiceCard
                  name="settings-fee-mode"
                  checked={form.feeMode === 'fixed'}
                  onSelect={() => update('feeMode', 'fixed')}
                  title="Fiksna cena"
                  description="Cena dostave se dodaje na iznos porudžbine."
                />
              </div>
            </fieldset>

            <AnimatePresence initial={false}>
              {form.feeMode === 'fixed' ? (
                <motion.div key="fee" {...reveal} className="overflow-hidden">
                  <Field
                    label="Iznos dostave"
                    htmlFor="settings-delivery-fee"
                    required
                    hint="0 = dostava je besplatna."
                    error={errors.deliveryFee || null}
                  >
                    <AmountInput
                      id="settings-delivery-fee"
                      value={form.deliveryFee}
                      invalid={Boolean(errors.deliveryFee)}
                      onChange={(value) => update('deliveryFee', value)}
                    />
                  </Field>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className="rounded-2xl bg-cream-100/[0.03] p-3.5 ring-1 ring-cream-100/10">
              <Toggle
                id="settings-free-delivery"
                checked={form.freeDeliveryEnabled}
                onChange={(next) => update('freeDeliveryEnabled', next)}
                label="Besplatna dostava od iznosa"
                description="Za porudžbine od tog iznosa kupac ne plaća dostavu."
              />
              <AnimatePresence initial={false}>
                {form.freeDeliveryEnabled ? (
                  <motion.div key="free" {...reveal} className="overflow-hidden">
                    <div className="pt-4">
                      <Field
                        label="Besplatna dostava od"
                        htmlFor="settings-free-over"
                        required
                        error={errors.freeDeliveryOver || null}
                      >
                        <AmountInput
                          id="settings-free-over"
                          value={form.freeDeliveryOver}
                          invalid={Boolean(errors.freeDeliveryOver)}
                          onChange={(value) => update('freeDeliveryOver', value)}
                        />
                      </Field>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Rok isporuke"
                htmlFor="settings-delivery-time"
                hint="Npr. „2–3 radna dana“. Prikazuje se kupcu uz dostavu kurirom; prazno = rok se ne prikazuje."
                error={errors.deliveryTimeText || null}
              >
                <TextInput
                  id="settings-delivery-time"
                  value={form.deliveryTimeText}
                  maxLength={MAX_LEN.deliveryTimeText}
                  autoComplete="off"
                  invalid={Boolean(errors.deliveryTimeText)}
                  onChange={(event) => update('deliveryTimeText', event.target.value)}
                />
              </Field>
              <Field
                label="Najmanja porudžbina"
                htmlFor="settings-min-order"
                required
                hint="0 = bez minimuma."
                error={errors.minOrder || null}
              >
                <AmountInput
                  id="settings-min-order"
                  value={form.minOrder}
                  invalid={Boolean(errors.minOrder)}
                  onChange={(value) => update('minOrder', value)}
                />
              </Field>
            </div>

            <Field
              label="Rok za porudžbine"
              htmlFor="settings-order-cutoff"
              hint="Prikazuje se kupcu uz informacije o dostavi i pri poručivanju. Nije obavezno."
              error={errors.orderCutoffText || null}
              aside={<CharCount value={form.orderCutoffText} max={MAX_LEN.orderCutoffText} />}
            >
              <TextInput
                id="settings-order-cutoff"
                value={form.orderCutoffText}
                maxLength={MAX_LEN.orderCutoffText}
                autoComplete="off"
                invalid={Boolean(errors.orderCutoffText)}
                onChange={(event) => update('orderCutoffText', event.target.value)}
              />
            </Field>
          </div>

          <div className="mt-6 rounded-2xl bg-forest-950/60 p-4 ring-1 ring-leaf-300/15" aria-live="polite">
            <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${ADMIN.subtle}`}>
              Pravila za kupce, ukratko
            </p>
            <ul className="mt-2 space-y-1.5">
              {summary.map((line) => (
                <li key={line} className="flex gap-2.5 text-sm leading-relaxed text-cream-100">
                  <span aria-hidden="true" className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full bg-leaf-300" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel
          title={<SectionTitle icon={<Briefcase className="h-4 w-4" aria-hidden="true" />}>Podaci prodavca</SectionTitle>}
          description="Naziv i zakonski podaci prodavca. Polja nisu obavezna; PIB i matični broj moraju imati tačan broj cifara."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Naziv prodavca"
              htmlFor="settings-seller-name"
              error={errors.sellerName || null}
              className="sm:col-span-2"
            >
              <TextInput
                id="settings-seller-name"
                value={form.sellerName}
                maxLength={MAX_LEN.sellerName}
                autoComplete="organization"
                invalid={Boolean(errors.sellerName)}
                onChange={(event) => update('sellerName', event.target.value)}
              />
            </Field>
            <Field label="PIB" htmlFor="settings-seller-pib" hint="9 cifara." error={errors.sellerPib || null}>
              <TextInput
                id="settings-seller-pib"
                value={form.sellerPib}
                maxLength={20}
                inputMode="numeric"
                autoComplete="off"
                className="font-mono tabular-nums"
                invalid={Boolean(errors.sellerPib)}
                onChange={(event) => update('sellerPib', event.target.value)}
              />
            </Field>
            <Field label="Matični broj" htmlFor="settings-seller-mb" hint="8 cifara." error={errors.sellerMb || null}>
              <TextInput
                id="settings-seller-mb"
                value={form.sellerMb}
                maxLength={20}
                inputMode="numeric"
                autoComplete="off"
                className="font-mono tabular-nums"
                invalid={Boolean(errors.sellerMb)}
                onChange={(event) => update('sellerMb', event.target.value)}
              />
            </Field>
            <Field
              label="Adresa"
              htmlFor="settings-seller-address"
              error={errors.sellerAddress || null}
              className="sm:col-span-2"
            >
              <TextInput
                id="settings-seller-address"
                value={form.sellerAddress}
                maxLength={MAX_LEN.sellerAddress}
                autoComplete="street-address"
                invalid={Boolean(errors.sellerAddress)}
                onChange={(event) => update('sellerAddress', event.target.value)}
              />
            </Field>
            <Field label="E-pošta" htmlFor="settings-seller-email" error={errors.sellerEmail || null}>
              <TextInput
                id="settings-seller-email"
                type="email"
                value={form.sellerEmail}
                maxLength={MAX_LEN.sellerEmail}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                invalid={Boolean(errors.sellerEmail)}
                onChange={(event) => update('sellerEmail', event.target.value)}
              />
            </Field>
            <Field label="Telefon" htmlFor="settings-seller-phone" error={errors.sellerPhone || null}>
              <TextInput
                id="settings-seller-phone"
                type="tel"
                value={form.sellerPhone}
                maxLength={MAX_LEN.sellerPhone}
                autoComplete="tel"
                invalid={Boolean(errors.sellerPhone)}
                onChange={(event) => update('sellerPhone', event.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title={<SectionTitle icon={<FileText className="h-4 w-4" aria-hidden="true" />}>Uslovi kupovine</SectionTitle>}
          description="Verzija uslova koju kupac prihvata uz porudžbinu."
        >
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className={`text-xs ${ADMIN.subtle}`}>Važeća verzija</dt>
              <dd className="mt-1.5">
                <span className="inline-flex rounded-lg bg-cream-100/[0.06] px-2.5 py-1 font-mono text-sm text-cream-50 ring-1 ring-cream-100/10">
                  {baseline.termsVersion}
                </span>
              </dd>
            </div>
            <div>
              <dt className={`text-xs ${ADMIN.subtle}`}>Poslednja izmena podešavanja</dt>
              <dd className="mt-1.5 text-sm text-cream-100" suppressHydrationWarning>
                {baseline.updatedAt
                  ? `${formatDateTime(baseline.updatedAt)}${baseline.updatedByName ? ` · ${baseline.updatedByName}` : ''}`
                  : '—'}
              </dd>
            </div>
          </dl>
          <p className={`mt-4 ${ADMIN.hint}`}>
            Verzija se upisuje uz svaku novu porudžbinu i ne menja se iz Kontrolne table.
          </p>
        </Panel>

        <div className="sticky bottom-[calc(5.25rem_+_env(safe-area-inset-bottom))] z-20 lg:bottom-4">
          <AnimatePresence initial={false}>
            {stale ? (
              <motion.div
                key="stale"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                transition={{ duration: reduce ? 0 : 0.22, ease: EASE_OUT }}
                role="alert"
                className="mb-2 rounded-2xl bg-forest-950/95 p-4 ring-1 ring-honey-300/40 backdrop-blur-md"
              >
                <p className="flex items-start gap-2 text-sm font-semibold text-honey-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-honey-300" aria-hidden="true" />
                  Neko je u međuvremenu sačuvao druga podešavanja.
                </p>
                <p className={`mt-1 text-sm ${ADMIN.muted}`}>
                  Učitajte najnovije vrednosti (vaše nesačuvane izmene se odbacuju) ili zadržite svoje izmene pa ih
                  sačuvajte ponovo.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void loadLatest()} loading={reloading}>
                    Učitaj najnovije
                  </Button>
                  <Button variant="ghost" onClick={() => void keepMine()} disabled={reloading}>
                    Zadrži moje izmene
                  </Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div
            className={`flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.75)] ring-1 backdrop-blur-md transition-colors duration-200 sm:flex-nowrap ${
              dirty ? 'bg-forest-950/95 ring-honey-300/40' : 'bg-forest-950/90 ring-cream-100/10'
            }`}
          >
            <div className="min-w-0 flex-1" aria-live="polite">
              {dirty ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-honey-100">
                  <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
                    {reduce ? null : (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-honey-300/60" />
                    )}
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-honey-300" />
                  </span>
                  Nesačuvano: {changed.length} {plural(changed.length, 'izmena', 'izmene', 'izmena')}
                </p>
              ) : (
                <p className="flex items-center gap-2 text-sm font-semibold text-cream-100">
                  <CheckCircle className="h-4 w-4 text-leaf-300" aria-hidden="true" />
                  Sve izmene su sačuvane
                </p>
              )}
              {baseline.updatedAt ? (
                <p className={`mt-0.5 truncate text-xs ${ADMIN.subtle}`}>
                  Poslednja izmena{' '}
                  <time
                    dateTime={baseline.updatedAt}
                    title={formatDateTime(baseline.updatedAt)}
                    suppressHydrationWarning
                  >
                    {timeAgo(baseline.updatedAt, now)}
                  </time>
                  {baseline.updatedByName ? ` · ${baseline.updatedByName}` : ''}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 gap-2">
              {dirty ? (
                <Button
                  variant="ghost"
                  onClick={discard}
                  disabled={saving}
                  icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                >
                  Poništi
                </Button>
              ) : null}
              <Button
                type="submit"
                loading={saving}
                icon={<Save className="h-4 w-4" aria-hidden="true" />}
                data-testid="admin-settings-save"
              >
                Sačuvaj
              </Button>
            </div>
          </div>
        </div>
      </form>
    </>
  )
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-400/15 text-leaf-200 ring-1 ring-leaf-300/20"
      >
        {icon}
      </span>
      {children}
    </span>
  )
}

function CharCount({ value, max }: { value: string; max: number }) {
  const length = value.length
  const near = length > max * 0.9
  return (
    <span className={`text-[11px] tabular-nums ${near ? 'text-honey-200' : ADMIN.subtle}`} aria-hidden="true">
      {length}/{max}
    </span>
  )
}

function AmountInput({
  id,
  value,
  invalid,
  onChange,
}: {
  id: string
  value: string
  invalid: boolean
  onChange: (value: string) => void
}) {
  return (
    <div className="relative">
      <TextInput
        id={id}
        value={value}
        inputMode="decimal"
        autoComplete="off"
        maxLength={16}
        invalid={invalid}
        className="pr-14 tabular-nums"
        onChange={(event) => onChange(event.target.value)}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs font-semibold ${ADMIN.subtle}`}
      >
        RSD
      </span>
    </div>
  )
}

function StoreSwitch({ open, reduce, onToggle }: { open: boolean; reduce: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      id="settings-store-open"
      role="switch"
      aria-checked={open}
      aria-describedby="settings-store-open-desc"
      data-testid="admin-settings-store-open"
      onClick={onToggle}
      className={`flex min-h-[72px] w-full items-center gap-4 rounded-2xl p-4 text-left ring-1 transition-colors duration-200 sm:p-5 ${
        open ? 'bg-leaf-400/10 ring-leaf-400/40 hover:bg-leaf-400/15' : 'bg-rose-400/10 ring-rose-400/40 hover:bg-rose-400/15'
      } ${ADMIN.focus}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
          open ? 'bg-leaf-400/20 text-leaf-200' : 'bg-rose-400/20 text-rose-200'
        }`}
      >
        <Power className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-cream-50">
          {open ? 'Prodavnica je otvorena' : 'Prodavnica je zatvorena'}
        </span>
        <span id="settings-store-open-desc" className={`mt-0.5 block text-sm leading-relaxed ${ADMIN.muted}`}>
          {open
            ? 'Kupci mogu da šalju porudžbine.'
            : 'Nove porudžbine se ne primaju; kupci vide poruku ispod.'}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${
          open ? 'bg-leaf-400' : 'bg-cream-100/20'
        }`}
      >
        <motion.span
          className="block h-6 w-6 rounded-full bg-cream-50 shadow"
          initial={false}
          animate={{ x: open ? 24 : 0 }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 34 }}
        />
      </span>
    </button>
  )
}

function ChoiceCard({
  name,
  checked,
  onSelect,
  title,
  description,
}: {
  name: string
  checked: boolean
  onSelect: () => void
  title: string
  description: string
}) {
  return (
    <label
      className={`relative flex min-h-[44px] cursor-pointer gap-3 rounded-2xl p-3.5 ring-1 transition focus-within:ring-2 focus-within:ring-leaf-300 ${
        checked ? 'bg-leaf-400/10 ring-leaf-400/60' : 'bg-cream-100/[0.03] ring-cream-100/10 hover:bg-cream-100/[0.06]'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ${
          checked ? 'ring-leaf-400' : 'ring-cream-100/25'
        }`}
      >
        {checked ? <span className="h-2.5 w-2.5 rounded-full bg-leaf-400" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-cream-50">{title}</span>
        <span className={`mt-0.5 block text-xs leading-relaxed ${ADMIN.muted}`}>{description}</span>
      </span>
    </label>
  )
}
