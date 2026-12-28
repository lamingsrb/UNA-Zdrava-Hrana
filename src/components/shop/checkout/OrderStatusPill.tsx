// Oznaka statusa porudžbine za kupca (praćenje i nalog). Namerno bez internih uputstava za radnike
// koje nosi STATUS_META.hint — kupac vidi samo naziv statusa. Bez 'use client': radi i na serveru.
import { TONE_LIGHT, statusLabel, statusTone } from '@/lib/shop/order-status'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

export function OrderStatusPill({
  status,
  method,
  size = 'md',
  testId,
  className = '',
}: {
  status: OrderStatus
  method: DeliveryMethod
  size?: 'sm' | 'md' | 'lg'
  testId?: string
  className?: string
}) {
  const tone = TONE_LIGHT[statusTone(status)]
  const sizing =
    size === 'lg'
      ? 'gap-2.5 px-4 py-2 text-sm sm:text-base'
      : size === 'sm'
        ? 'gap-1.5 px-2.5 py-0.5 text-xs'
        : 'gap-2 px-3 py-1 text-sm'
  const dot = size === 'lg' ? 'h-2.5 w-2.5' : size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2'
  return (
    <span
      data-testid={testId}
      data-status={status}
      className={`inline-flex flex-none items-center whitespace-nowrap rounded-full font-sans font-semibold ring-1 ring-inset ${tone.badge} ${sizing} ${className}`}
    >
      <span aria-hidden="true" className={`flex-none rounded-full ${tone.dot} ${dot}`} />
      {status === 'nova' ? 'Primljena' : statusLabel(status, method)}
    </span>
  )
}
