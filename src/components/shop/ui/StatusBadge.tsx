// Bedž statusa porudžbine za prodavnicu, Pult i Kontrolnu tablu.
import { STATUS_META, TONE_LIGHT, statusLabel, statusTone } from '@/lib/shop/order-status'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

export function StatusBadge({
  status,
  method = 'kurir',
  size = 'md',
  className = '',
}: {
  status: OrderStatus
  method?: DeliveryMethod
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const tone = statusTone(status)
  const classes = TONE_LIGHT[tone]
  const sizeClass =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : size === 'lg' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${classes.badge} ${sizeClass} ${className}`}
      title={STATUS_META[status].hint}
    >
      <span className="relative flex h-2 w-2">
        {status === 'nova' ? (
          <span className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${classes.dot}`} />
        ) : null}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${classes.dot}`} />
      </span>
      {statusLabel(status, method)}
    </span>
  )
}
