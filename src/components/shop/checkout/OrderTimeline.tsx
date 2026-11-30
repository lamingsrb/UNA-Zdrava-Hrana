'use client'

// Tok porudžbine za kupca: uspravno na telefonu, vodoravno od md. Otkazana i vraćena porudžbina
// prikazuju samo završene korake i završni crveni/sivi korak — bez „budućih" koraka koji neće doći.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { formatDateTime } from '@/lib/shop/format'
import { customerTimeline } from '@/lib/shop/order-status'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

type Visual = 'done' | 'current' | 'upcoming' | 'stopped'

interface ViewStep {
  key: string
  label: string
  at: string | null
  visual: Visual
}

export interface OrderTimelineProps {
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  createdAt: string
  confirmedAt: string | null
  packedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  returnedAt: string | null
}

function buildSteps(order: OrderTimelineProps): ViewStep[] {
  const base = customerTimeline(order)
  if (order.status === 'otkazana' || order.status === 'vracena') {
    const steps: ViewStep[] = base
      .filter((step) => step.at)
      .map((step) => ({ key: step.key, label: step.label, at: step.at, visual: 'done' as Visual }))
    steps.push({
      key: order.status,
      label: order.status === 'otkazana' ? 'Otkazana' : 'Vraćena prodavnici',
      at: order.status === 'otkazana' ? order.cancelledAt : order.returnedAt,
      visual: 'stopped',
    })
    return steps
  }
  return base.map((step): ViewStep => ({
    key: step.key,
    label: step.label,
    at: step.at,
    // isporučena/preuzeta je kraj puta — poslednji korak je završen, ne „u toku"
    visual: step.state === 'current' && order.status === 'isporucena' ? 'done' : step.state,
  }))
}

const SR_STATE: Record<Visual, string> = {
  done: 'završeno',
  current: 'trenutni korak',
  upcoming: 'sledi',
  stopped: '',
}

export function OrderTimeline(props: OrderTimelineProps) {
  const reduceMotion = useReducedMotion()
  const steps = buildSteps(props)

  return (
    <ol aria-label="Tok porudžbine" data-testid="order-timeline" className="flex flex-col md:flex-row">
      {steps.map((step, i) => {
        const last = i === steps.length - 1
        const next = last ? null : steps[i + 1]
        const filled = step.visual === 'done' && next !== null && next.visual !== 'upcoming'
        const dot =
          step.visual === 'done'
            ? 'bg-leaf-600 text-cream-50 shadow-soft'
            : step.visual === 'current'
              ? 'bg-honey-100 text-honey-800 ring-2 ring-honey-400'
              : step.visual === 'stopped'
                ? props.status === 'otkazana'
                  ? 'bg-stone-500 text-white'
                  : 'bg-rose-500 text-white'
                : 'bg-white text-ink/35 ring-2 ring-ink/10'
        const labelColor =
          step.visual === 'upcoming'
            ? 'text-ink/45'
            : step.visual === 'stopped'
              ? props.status === 'otkazana'
                ? 'text-stone-700'
                : 'text-rose-800'
              : 'text-forest-900'
        const time =
          step.at && step.visual !== 'upcoming' ? formatDateTime(step.at) : step.visual === 'current' ? 'u toku' : ''

        return (
          <motion.li
            key={step.key}
            aria-current={step.visual === 'current' ? 'step' : undefined}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.08 * i, ease: [0.22, 1, 0.36, 1] }}
            className={`relative flex min-w-0 gap-4 ${last ? '' : 'pb-7'} md:flex-1 md:flex-col md:items-center md:gap-3 md:pb-0 md:text-center`}
          >
            {!last ? (
              <span
                aria-hidden="true"
                className={`absolute bottom-1 left-[17px] top-10 w-0.5 rounded-full md:bottom-auto md:left-[calc(50%_+_26px)] md:right-[calc(-50%_+_26px)] md:top-[17px] md:h-0.5 md:w-auto ${
                  filled ? 'bg-leaf-500' : 'bg-ink/10'
                }`}
              />
            ) : null}
            <span className={`relative z-[1] flex h-9 w-9 flex-none items-center justify-center rounded-full ${dot}`}>
              {step.visual === 'current' ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 animate-ping rounded-full bg-honey-400/40 motion-reduce:hidden"
                />
              ) : null}
              {step.visual === 'done' ? (
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              ) : step.visual === 'stopped' ? (
                <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              ) : step.visual === 'current' ? (
                <span aria-hidden="true" className="relative h-2.5 w-2.5 rounded-full bg-honey-500" />
              ) : (
                <span aria-hidden="true" className="font-sans text-xs font-bold">
                  {i + 1}
                </span>
              )}
            </span>
            <div className="min-w-0 pt-1.5 md:px-1 md:pt-0">
              <p className={`font-sans text-sm font-semibold leading-snug sm:text-base ${labelColor}`}>{step.label}</p>
              {time ? <p className="mt-0.5 font-sans text-xs text-ink/55 sm:text-sm">{time}</p> : null}
              {SR_STATE[step.visual] ? <span className="sr-only">, {SR_STATE[step.visual]}</span> : null}
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}
