'use client'

// Korak 1 kase: izbor načina preuzimanja (dve velike kartice, ponašaju se kao radio grupa).
import { useRef, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Clock, MapPin, Store, Truck } from 'lucide-react'
import { site } from '@/lib/site'
import { courierDisplayName, formatRsd } from '@/lib/shop/format'
import type { DeliveryMethod, PublicSettings } from '@/lib/shop/types'
import { methodEnabled } from './checkout-helpers'

const METHODS: DeliveryMethod[] = ['kurir', 'preuzimanje']

function courierFeeLine(settings: PublicSettings): string {
  if (settings.deliveryFee === null) return 'Dostavu plaćate kuriru, po cenovniku kurirske službe'
  if (settings.deliveryFee === 0) return 'Dostava je besplatna'
  const free =
    settings.freeDeliveryOver !== null && settings.freeDeliveryOver > 0
      ? ` · besplatno od ${formatRsd(settings.freeDeliveryOver)}`
      : ''
  return `Dostava ${formatRsd(settings.deliveryFee)}${free}`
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

  return (
    <div
      role="radiogroup"
      aria-labelledby="checkout-step-1-title"
      onKeyDown={onKeyDown}
      className="grid gap-3 sm:grid-cols-2 sm:gap-4"
    >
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
            className={`group relative flex min-h-[132px] w-full flex-col rounded-3xl border-2 p-4 text-left transition-[border-color,background-color,box-shadow] duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30 sm:p-5 ${
              !enabled
                ? 'cursor-not-allowed border-dashed border-ink/15 bg-cream-100/60 opacity-70'
                : selected
                  ? 'border-leaf-500 bg-leaf-50/70 shadow-glow-leaf'
                  : 'border-ink/10 bg-white hover:border-leaf-300 hover:shadow-soft'
            }`}
          >
            <span className="flex items-start gap-3">
              <span
                className={`flex h-12 w-12 flex-none items-center justify-center rounded-2xl transition-colors duration-300 ${
                  selected ? 'bg-leaf-600 text-cream-50' : 'bg-cream-100 text-forest-800'
                }`}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 pr-8">
                <span className="block font-display text-lg font-semibold leading-tight text-forest-900">
                  {kurir ? 'Dostava na adresu' : 'Preuzimanje u radnji'}
                </span>
                <span className="mt-1 block font-sans text-sm font-semibold text-leaf-700">
                  {kurir ? 'plaćanje pouzećem' : 'plaćanje pri preuzimanju'}
                </span>
              </span>
            </span>

            <span className="mt-3 block space-y-1.5 font-sans text-sm text-ink/65">
              {kurir ? (
                <>
                  <span className="flex items-start gap-2">
                    <Truck className="mt-0.5 h-4 w-4 flex-none text-ink/40" aria-hidden="true" />
                    <span>
                      {courierDisplayName(settings.courierName) || 'Kurirska služba'}
                      {settings.deliveryTimeText ? ` · ${settings.deliveryTimeText}` : ''}
                    </span>
                  </span>
                  <span className="block pl-6">{courierFeeLine(settings)}</span>
                </>
              ) : (
                <>
                  <span className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 flex-none text-ink/40" aria-hidden="true" />
                    <span>
                      {site.address.street}, {site.address.landmarkInline}
                    </span>
                  </span>
                  <span className="flex items-start gap-2">
                    <Clock className="mt-0.5 h-4 w-4 flex-none text-ink/40" aria-hidden="true" />
                    <span>
                      {site.hours.weekdays.label} {site.hours.weekdays.opens}–{site.hours.weekdays.closes} ·{' '}
                      {site.hours.sunday.label} {site.hours.sunday.opens}–{site.hours.sunday.closes}
                    </span>
                  </span>
                </>
              )}
            </span>

            {!enabled ? (
              <span className="mt-3 inline-flex w-fit items-center rounded-full bg-ink/5 px-3 py-1 font-sans text-xs font-semibold text-ink/60">
                Trenutno nije dostupno
              </span>
            ) : null}

            <span
              aria-hidden="true"
              className={`absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors duration-300 ${
                selected ? 'border-leaf-600 bg-leaf-600' : 'border-ink/20 bg-white'
              }`}
            >
              <AnimatePresence initial={false}>
                {selected ? (
                  <motion.span
                    key="check"
                    initial={reduceMotion ? false : { scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={reduceMotion ? { opacity: 0 } : { scale: 0.3, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                    className="flex"
                  >
                    <Check className="h-4 w-4 text-cream-50" strokeWidth={3} />
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </span>
          </button>
        )
      })}
    </div>
  )
}
