'use client'

// Izbor načina preuzimanja: dve kartice (ponašaju se kao radio grupa) i ispod njih podaci o izabranom.
import { useRef, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Clock, MapPin, Store, Truck } from 'lucide-react'
import { site } from '@/lib/site'
import { courierDisplayName, deliveryFeeSentence, formatRsd } from '@/lib/shop/format'
import type { DeliveryMethod, PublicSettings } from '@/lib/shop/types'
import { methodEnabled } from './checkout-helpers'

const METHODS: DeliveryMethod[] = ['kurir', 'preuzimanje']

function price(method: DeliveryMethod, settings: PublicSettings): string {
  if (method === 'preuzimanje') return 'bez troška'
  if (settings.deliveryFee === null) return 'dostavu plaćate kuriru'
  return settings.deliveryFee === 0 ? 'besplatna' : formatRsd(settings.deliveryFee)
}

export function MethodCards({
  value,
  onChange,
  settings,
}: {
  value: DeliveryMethod
  onChange: (method: DeliveryMethod) => void
  settings: PublicSettings
}) {
  const reduceMotion = useReducedMotion()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const enabledMethods = METHODS.filter((m) => methodEnabled(m, settings))

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
    if (!forward && !backward) return
    if (enabledMethods.length < 2) return
    event.preventDefault()
    const index = enabledMethods.indexOf(value)
    const nextIndex = (index + (forward ? 1 : -1) + enabledMethods.length) % enabledMethods.length
    const next = enabledMethods[nextIndex]
    onChange(next)
    const el = refs.current[next]
    if (el) el.focus()
  }

  const courier = courierDisplayName(settings.courierName)
  const { weekdays, sunday } = site.hours

  return (
    <>
      <div role="radiogroup" aria-labelledby="checkout-step-1-title" onKeyDown={onKeyDown} className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {METHODS.map((method) => {
          const enabled = methodEnabled(method, settings)
          const selected = value === method && enabled
          const kurir = method === 'kurir'
          const Icon = kurir ? Truck : Store
          // fokus ide na izabranu karticu; ako nijedna nije izabrana, na prvu dostupnu
          const focusable = selected || (!methodEnabled(value, settings) && enabledMethods[0] === method)
          return (
            <button
              key={method}
              ref={(el) => {
                refs.current[method] = el
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!enabled}
              tabIndex={focusable ? 0 : -1}
              data-testid={`checkout-method-${method}`}
              onClick={() => onChange(method)}
              className={`relative flex min-h-[112px] min-w-0 flex-col items-start rounded-[20px] p-3.5 text-left font-sans transition-colors ${
                !enabled
                  ? 'cursor-not-allowed bg-forest-900/[0.04] opacity-60'
                  : selected
                    ? 'bg-leaf-100 ring-2 ring-leaf-600'
                    : 'bg-white ring-1 ring-forest-900/15 hover:bg-leaf-50'
              }`}
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${selected ? 'bg-leaf-700 text-white' : 'bg-leaf-50 text-leaf-700'}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="mt-2.5 text-[15px] font-extrabold leading-tight text-forest-900">{kurir ? 'Dostava na adresu' : 'Preuzimam u radnji'}</span>
              <span className="mt-0.5 text-[13px] font-semibold leading-snug text-forest-900/65">{enabled ? price(method, settings) : 'trenutno nije dostupno'}</span>
              <AnimatePresence initial={false}>
                {selected ? (
                  <motion.span
                    key="izabrano"
                    aria-hidden="true"
                    initial={reduceMotion ? false : { scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={reduceMotion ? { opacity: 0 } : { scale: 0.3, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                    className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-leaf-700 text-white"
                  >
                    <Check className="h-4 w-4" strokeWidth={3} />
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </button>
          )
        })}
      </div>

      <div className="mt-3 space-y-1.5 font-sans text-sm leading-snug text-forest-900/75">
        {value === 'kurir' ? (
          <>
            {courier || settings.deliveryTimeText ? (
              <p className="flex items-start gap-2">
                <Truck className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
                {[courier, settings.deliveryTimeText].filter(Boolean).join(', ')}
              </p>
            ) : null}
            <p>{deliveryFeeSentence(settings)}</p>
          </>
        ) : (
          <>
            <p className="flex items-start gap-2 font-semibold text-forest-900">
              <MapPin className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
              {site.address.street}, {site.address.landmarkInline}, {site.address.city}
            </p>
            <p className="flex items-start gap-2">
              <Clock className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
              {weekdays.label} {weekdays.opens}–{weekdays.closes}, {sunday.label.toLowerCase()} {sunday.opens}–{sunday.closes}
            </p>
            <p>Dođite kada porudžbina na strani za praćenje bude „Spremna za preuzimanje”.</p>
          </>
        )}
        {settings.orderCutoffText ? (
          <p className="flex items-start gap-2">
            <Clock className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
            {settings.orderCutoffText}
          </p>
        ) : null}
      </div>
    </>
  )
}
