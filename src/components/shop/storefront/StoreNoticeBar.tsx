// Traka na samom vrhu svake strane dok prodavnica ne prima porudžbine. Stoji iznad zaglavlja i odlazi sa
// pomeranjem strane; korpa i strana porudžbine isto kažu na svom mestu.
import { Clock } from 'lucide-react'
import type { StoreNotice } from '@/lib/shop/store-status'
import { Bow, Ribbon } from './OpeningRibbon'

export function StoreNoticeBar({ notice }: { notice: StoreNotice | null }) {
  if (!notice) return null
  return (
    <div role="status" data-testid="shop-store-closed" data-reason={notice.reason} className="relative bg-forest-900 pt-[env(safe-area-inset-top)] text-white">
      <div className="container-shop flex items-center gap-3 pb-3 pt-2.5 lg:justify-center">
        {notice.reason === 'uskoro' ? <Bow className="h-8 w-10 shrink-0" /> : <Clock className="h-5 w-5 shrink-0 text-honey-300" aria-hidden="true" />}
        <p className="min-w-0 text-pretty font-sans text-[13px] leading-[1.35] text-white/85 lg:text-[15px]">
          <strong className="font-extrabold text-honey-200">{notice.title}</strong> {notice.text}
        </p>
      </div>
      <Ribbon thin className="absolute inset-x-0 bottom-0 h-[3px]" />
    </div>
  )
}
