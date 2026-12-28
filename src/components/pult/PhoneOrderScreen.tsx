'use client'

// Porudžbina telefonom: radnica upiše broj, izabere artikle i način isporuke dok razgovara sa kupcem.
// Poznatom kupcu se ime i adresa upisuju sami. Ista pravila i isti obračun kao u kasi prodavnice.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Loader2, ShoppingBasket, Trash2, UserCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useLeaveGuard, useToast } from '@/components/admin/ui'
import { PlaceField } from '@/components/shop/checkout/PlaceField'
import { buildPayload, checkOrder, fillEmpty } from '@/components/shop/checkout/checkout-model'
import { EMPTY_CUSTOMER, newIdempotencyKey, type CustomerValues } from '@/components/shop/checkout/checkout-storage'
import { TextAreaField, TextField } from '@/components/shop/checkout/fields'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { apiGet, apiPost, errorMessage, fieldErrors, withQuery } from '@/lib/shop/api-client'
import { formatRsd, keepUnits, orderCodeLabel, plural } from '@/lib/shop/format'
import type { DeliveryMethod, KnownCustomer, StaffProduct } from '@/lib/shop/types'
import { normalizePhone } from '@/lib/shop/validation'
import { MethodSwitch } from './MethodSwitch'
import { usePultLive } from './PultLiveProvider'
import { ProductSearch } from './ProductSearch'
import { QuantityInput } from './QuantityInput'
import { handleAuthError } from './client'
import { CUSTOMER_API, NEW_ORDER_API, PULT_CARD, PULT_FOCUS, pultButton, pultOrderPath } from './shared'

interface Line {
  product: StaffProduct
  quantity: number
}

export function PhoneOrderScreen() {
  const router = useRouter()
  const toast = useToast()
  const reduce = useReducedMotion()
  const live = usePultLive()
  const [values, setValues] = useState<CustomerValues>(EMPTY_CUSTOMER)
  const [method, setMethod] = useState<DeliveryMethod>('kurir')
  const [lines, setLines] = useState<Line[]>([])
  const [known, setKnown] = useState<KnownCustomer | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const key = useRef('')
  const done = useRef(false)
  const phone = normalizePhone(values.phone)

  useLeaveGuard(lines.length > 0 || Boolean(values.phone.trim()), done, 'Porudžbina nije sačuvana. Napustiti stranicu?')

  // čim je broj ceo, tražimo raniju porudžbinu; ono što je već upisano se ne menja
  useEffect(() => {
    if (!phone) {
      setKnown(null)
      return
    }
    const controller = new AbortController()
    apiGet<KnownCustomer | null>(withQuery(CUSTOMER_API, { telefon: phone }), controller.signal)
      .then((found) => {
        setKnown(found)
        if (!found) return
        setValues((current) =>
          fillEmpty(current, {
            firstName: found.firstName,
            lastName: found.lastName,
            phone2: found.phone2 || '',
            street: found.street || '',
            houseNumber: found.houseNumber || '',
            addressExtra: found.addressExtra || '',
            city: found.city || '',
            postalCode: found.postalCode || '',
          }),
        )
      })
      .catch((err) => {
        handleAuthError(err)
      })
    return () => controller.abort()
  }, [phone])

  const set = (field: keyof CustomerValues) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] ? { ...current, [field]: '' } : current))
  }

  function add(product: StaffProduct) {
    setError(null)
    setLines((current) => {
      const index = current.findIndex((line) => line.product.id === product.id)
      if (index < 0) return current.concat({ product, quantity: product.unit === 'kom' ? Math.max(1, Math.ceil(product.minQty)) : product.minQty })
      if (product.unit === 'kg') return current
      return current.map((line, i) => (i === index ? { ...line, quantity: line.quantity + 1 } : line))
    })
    toast.success(`Dodato: ${product.name}`)
  }

  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.product.price * line.quantity), 0)

  async function submit() {
    if (busy) return
    const cart = lines.map((line) => ({ productId: line.product.id, quantity: line.quantity }))
    if (!cart.length) {
      setError('Dodajte bar jedan artikal.')
      return
    }
    const check = checkOrder(method, values, 'pozovi', cart, true)
    if (!check.data) {
      setErrors(check.errors)
      setError(check.general || 'Proverite označena polja.')
      return
    }
    setBusy(true)
    setError(null)
    setErrors({})
    // isti ključ i kod ponovljenog pokušaja, da loša veza ne napravi dve porudžbine
    if (!key.current) key.current = newIdempotencyKey()
    try {
      const created = await apiPost<{ code: number; total: number }>(NEW_ORDER_API, {
        ...buildPayload(method, values, 'pozovi', cart, key.current),
        expectedSubtotal: subtotal,
      })
      done.current = true
      live.refresh()
      toast.success(`Upisana je ${orderCodeLabel(created.code)}`, formatRsd(created.total))
      router.push(pultOrderPath(created.code))
    } catch (err) {
      setBusy(false)
      if (handleAuthError(err)) return
      const byField: Record<string, string> = {}
      const raw = fieldErrors(err)
      Object.keys(raw).forEach((path) => {
        byField[path.replace(/^customer\./, '')] = raw[path]
      })
      setErrors(byField)
      setError(errorMessage(err))
    }
  }

  return (
    <div className="pb-24 lg:pb-0">
      <h1 className="mb-3 px-1 text-2xl font-extrabold tracking-tight text-forest-900">Porudžbina telefonom</h1>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-5">
        <section aria-label="Artikli" className={`${PULT_CARD} order-2 p-4 lg:order-1`}>
          <ProductSearch onPick={add} isAdded={(id) => lines.some((line) => line.product.id === id)} inputId="telefon-artikal" />
          {lines.length ? (
            <ul className="mt-3 divide-y divide-forest-900/[0.07] border-t border-forest-900/[0.07]">
              <AnimatePresence initial={false}>
                {lines.map((line) => (
                  <motion.li
                    key={line.product.id}
                    layout={reduce ? false : 'position'}
                    initial={reduce ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-3 py-3"
                  >
                    <ProductImage
                      imageId={line.product.imageId}
                      name={line.product.name}
                      unit={line.product.unit}
                      brand={line.product.brand}
                      tone={line.product.categoryTone}
                      icon={line.product.categoryIcon}
                      variant="t"
                      compact
                      className="hidden h-12 w-12 shrink-0 rounded-xl sm:flex"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[15px] font-bold leading-snug text-forest-900">{keepUnits(line.product.name)}</p>
                      <p className="text-sm font-bold tabular-nums text-forest-900/65">{formatRsd(Math.round(line.product.price * line.quantity))}</p>
                    </div>
                    <QuantityInput
                      id={`telefon-kolicina-${line.product.id}`}
                      unit={line.product.unit}
                      value={line.quantity}
                      onChange={(quantity) => setLines((current) => current.map((l) => (l.product.id === line.product.id ? { ...l, quantity } : l)))}
                      label={`Količina: ${line.product.name}`}
                    />
                    <button
                      type="button"
                      aria-label={`Ukloni ${line.product.name}`}
                      onClick={() => setLines((current) => current.filter((l) => l.product.id !== line.product.id))}
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-forest-900/45 transition hover:bg-rose-50 hover:text-rose-700 ${PULT_FOCUS}`}
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <p className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-center text-[15px] text-forest-900/55 lg:min-h-[260px]">
              <ShoppingBasket className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
              Dodajte artikle koje kupac traži
            </p>
          )}
        </section>

        <div className="contents lg:order-2 lg:block lg:space-y-3">
          <section aria-label="Kupac i isporuka" className={`${PULT_CARD} order-1 space-y-2.5 p-4 lg:order-none`}>
            <TextField id="telefon-broj" label="Telefon kupca" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={values.phone} onChange={set('phone')} error={errors.phone} />
            {known ? (
              <p className="flex items-center gap-2 px-1 text-sm font-semibold text-leaf-800">
                <UserCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                Poznat kupac, {known.history.delivered} {plural(known.history.delivered, 'isporučena porudžbina', 'isporučene porudžbine', 'isporučenih porudžbina')}
                {known.history.returned > 0 ? <span className="text-rose-700">, {known.history.returned} vraćeno</span> : null}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              <TextField id="telefon-ime" label="Ime" autoComplete="off" autoCapitalize="words" maxLength={60} value={values.firstName} onChange={set('firstName')} error={errors.firstName} />
              <TextField id="telefon-prezime" label="Prezime" autoComplete="off" autoCapitalize="words" maxLength={60} value={values.lastName} onChange={set('lastName')} error={errors.lastName} />
            </div>
            <MethodSwitch value={method} onChange={setMethod} />
            {method === 'kurir' ? (
              <>
                <PlaceField
                  city={values.city}
                  postalCode={values.postalCode}
                  onCity={set('city')}
                  onPostalCode={set('postalCode')}
                  cityId="telefon-mesto"
                  postalId="telefon-postanski"
                  cityError={errors.city}
                  postalError={errors.postalCode}
                />
                <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2.5">
                  <TextField id="telefon-ulica" label="Ulica" autoComplete="off" autoCapitalize="words" maxLength={120} value={values.street} onChange={set('street')} error={errors.street} />
                  <TextField id="telefon-kucni-broj" label="Broj" autoComplete="off" maxLength={20} value={values.houseNumber} onChange={set('houseNumber')} error={errors.houseNumber} />
                </div>
                <TextField id="telefon-dodatak" label="Sprat, stan, interfon" optional autoComplete="off" maxLength={120} value={values.addressExtra} onChange={set('addressExtra')} error={errors.addressExtra} />
              </>
            ) : null}
            <TextAreaField id="telefon-napomena" label="Napomena" optional rows={2} maxLength={500} value={values.note} onChange={set('note')} error={errors.note} />
          </section>

          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-forest-900/[0.08] bg-white px-4 py-3 lg:static lg:rounded-[24px] lg:border-0 lg:p-4 lg:ring-1 lg:ring-forest-900/[0.07]">
            <div className="mx-auto max-w-xl space-y-2 lg:max-w-none">
              {error ? (
                <p role="alert" className="text-sm font-semibold leading-snug text-rose-700">
                  {error}
                </p>
              ) : null}
              <button type="button" onClick={() => void submit()} disabled={busy} className={pultButton('primary', 'min-h-[56px] w-full text-lg')}>
                {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
                Upiši porudžbinu{subtotal > 0 ? `, ${formatRsd(subtotal)}` : ''}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
