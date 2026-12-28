'use client'

// Tok porudžbine za kupca, vodoravno i na telefonu. Otkazana i vraćena porudžbina prikazuju samo
// završene korake i završni korak, bez „budućih" koraka koji neće doći.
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

/** Pet koraka staje na uzan ekran samo sa kratkim nazivima; pun naziv je u oznaci statusa. */
const SHORT: Record<string, string> = { 'Spremna za preuzimanje': 'Spremna', 'Poslata kurirom': 'Poslata' }

function buildSteps(order: OrderTimelineProps): ViewStep[] {
  const base = customerTimeline(order)
  if (order.status === 'otkazana' || order.status === 'vracena') {
    const steps: ViewStep[] = base
      .filter((step) => step.at)
      .map((step) => ({ key: step.key, label: SHORT[step.label] || step.label, at: step.at, visual: 'done' as Visual }))
    steps.push({
      key: order.status,
      label: order.status === 'otkazana' ? 'Otkazana' : 'Vraćena',
      at: order.status === 'otkazana' ? order.cancelledAt : order.returnedAt,
      visual: 'stopped',
    })
    return steps
  }
  return base.map((step): ViewStep => ({
    key: step.key,
    label: SHORT[step.label] || step.label,
    at: step.at,
    // isporučena/preuzeta je kraj puta: poslednji korak je završen, ne „u toku"
    visual: step.state === 'current' && order.status === 'isporucena' ? 'done' : step.state,
  }))
}

const SR_STATE: Record<Visual, string> = {
  done: 'završeno',
  current: 'trenutni korak',
  upcoming: 'sledi',
  stopped: '',
}

const shortTime = (value: string) => formatDateTime(value).replace(/\d{4}\.?\s*/, '')

export function OrderTimeline(props: OrderTimelineProps) {
  const reduceMotion = useReducedMotion()
  const steps = buildSteps(props)

  return (
    <ol aria-label="Tok porudžbine" data-testid="order-timeline" className="flex">
      {steps.map((step, i) => {
        const last = i === steps.length - 1
        const next = last ? null : steps[i + 1]
        const filled = step.visual === 'done' && next !== null && next.visual !== 'upcoming'
        const dot =
          step.visual === 'done'
            ? 'bg-leaf-700 text-white'
            : step.visual === 'current'
              ? 'bg-honey-400 text-forest-950'
              : step.visual === 'stopped'
                ? 'bg-rose-600 text-white'
                : 'bg-forest-900/[0.08] text-forest-900/50'
        return (
          <li
            key={step.key}
            aria-current={step.visual === 'current' ? 'step' : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center text-center"
          >
            {!last ? (
              <span aria-hidden="true" className="absolute left-[calc(50%_+_18px)] right-[calc(-50%_+_18px)] top-[13px] h-1 overflow-hidden rounded-full bg-forest-900/[0.08]">
                {filled ? (
                  <motion.span
                    className="block h-full origin-left rounded-full bg-leaf-700"
                    initial={reduceMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.12 * i, ease: 'easeOut' }}
                  />
                ) : null}
              </span>
            ) : null}
            <span className={`relative flex h-[30px] w-[30px] items-center justify-center rounded-full ${dot}`}>
              {step.visual === 'current' ? (
                <span aria-hidden="true" className="absolute inset-0 rounded-full bg-honey-400/50 motion-safe:animate-ping" />
              ) : null}
              {step.visual === 'done' ? (
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              ) : step.visual === 'stopped' ? (
                <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              ) : (
                <span aria-hidden="true" className="relative font-sans text-[13px] font-extrabold">
                  {i + 1}
                </span>
              )}
            </span>
            <span
              className={`mt-2 font-sans text-[11px] font-bold leading-tight tracking-tight sm:text-sm sm:tracking-normal ${
                step.visual === 'upcoming' ? 'text-forest-900/50' : step.visual === 'stopped' ? 'text-rose-700' : 'text-forest-900'
              }`}
            >
              {step.label}
              {SR_STATE[step.visual] ? <span className="sr-only">, {SR_STATE[step.visual]}</span> : null}
            </span>
            {step.at && step.visual !== 'upcoming' ? (
              <span className="mt-0.5 font-sans text-[11px] leading-tight tabular-nums text-forest-900/60 sm:text-[13px]">{shortTime(step.at)}</span>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
