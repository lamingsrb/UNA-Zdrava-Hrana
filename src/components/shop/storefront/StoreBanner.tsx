// Obaveštenja iznad sadržaja: zatvorena prodavnica (razgledanje i dalje radi) i kratka objava vlasnika.
// Tekst dolazi iz shop.settings i prikazuje se kao običan tekst.
import { Clock, Megaphone } from 'lucide-react'
import type { PublicSettings } from '@/lib/shop/types'

export interface StoreBannerProps {
  settings: Pick<PublicSettings, 'storeOpen' | 'closedMessage' | 'announcement'>
  className?: string
}

export function StoreBanner({ settings, className = '' }: StoreBannerProps) {
  const announcement = settings.announcement ? settings.announcement.trim() : ''
  if (settings.storeOpen && !announcement) return null
  const row = 'flex items-start gap-3 rounded-2xl px-4 py-3 font-sans text-sm leading-snug'

  return (
    <div className={`space-y-2 ${className}`}>
      {!settings.storeOpen ? (
        <div role="status" data-testid="shop-store-closed" className={`${row} bg-amber-100 text-amber-950`}>
          <Clock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong className="font-bold">Porudžbine trenutno ne primamo.</strong>{' '}
            {settings.closedMessage && settings.closedMessage.trim()
              ? settings.closedMessage.trim()
              : 'Slobodno razgledajte, korpa će vas sačekati na ovom uređaju.'}
          </p>
        </div>
      ) : null}
      {announcement ? (
        <div className={`${row} bg-leaf-100 font-semibold text-leaf-900`}>
          <Megaphone className="mt-0.5 h-[18px] w-[18px] shrink-0 text-leaf-700" aria-hidden="true" />
          <p>{announcement}</p>
        </div>
      ) : null}
    </div>
  )
}
