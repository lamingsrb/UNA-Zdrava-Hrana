// Bedž statusa porudžbine — svetla tema (prodavnica, Pult) ili tamna (Kontrolna tabla).
import { STATUS_META, TONE_DARK, TONE_LIGHT, statusLabel, statusTone } from '@/lib/shop/order-status'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

export function StatusBadge({
  status,
  method = 'kurir',
  theme = 'light',
  size = 'md',
  pulse,
  className = '',
}: {
  status: OrderStatus
  method?: DeliveryMethod
  theme?: 'light' | 'dark'
  size?: 'sm' | 'md' | 'lg'
  /** treperi tačka (podrazumevano za "nova") */
  pulse?: boolean
  className?: string
}) {
  const tone = statusTone(status)
  const classes = theme === 'dark' ? TONE_DARK[tone] : TONE_LIGHT[tone]
  const sizeClass =
    size === 'sm' ? 'px-2 py-0.5 text-[11px]' : size === 'lg' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'
  const shouldPulse = pulse === undefined ? status === 'nova' : pulse
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${classes.badge} ${sizeClass} ${className}`}
      title={STATUS_META[status].hint}
    >
      <span className="relative flex h-2 w-2">
        {shouldPulse ? (
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${classes.dot}`} />
        ) : null}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${classes.dot}`} />
      </span>
      {statusLabel(status, method)}
    </span>
  )
}
