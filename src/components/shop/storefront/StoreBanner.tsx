// Obaveštenja iznad sadržaja prodavnice: zatvorena prodavnica (razgledanje i dalje radi) i
// kratka objava iz podešavanja. Tekst dolazi iz shop.settings i prikazuje se kao običan tekst.
import { Clock, Sparkles } from 'lucide-react'
import type { PublicSettings } from '@/lib/shop/types'

export interface StoreBannerProps {
  settings: Pick<PublicSettings, 'storeOpen' | 'closedMessage' | 'announcement'>
  className?: string
}

export function StoreBanner({ settings, className = '' }: StoreBannerProps) {
  const announcement = settings.announcement ? settings.announcement.trim() : ''
  if (settings.storeOpen && !announcement) return null

  return (
    <div className={`space-y-3 ${className}`}>
      {!settings.storeOpen ? (
        <div
          role="status"
          data-testid="shop-store-closed"
          className="flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-4 text-amber-950 shadow-soft sm:items-center sm:p-5"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-sans text-sm font-extrabold sm:text-base">Porudžbine trenutno ne primamo</p>
            <p className="mt-0.5 font-sans text-sm leading-relaxed text-amber-900/90">
              {settings.closedMessage && settings.closedMessage.trim()
                ? settings.closedMessage.trim()
                : 'Ponudu možete slobodno da razgledate, a korpa će vas sačekati na ovom uređaju.'}
            </p>
          </div>
        </div>
      ) : null}
      {announcement ? (
        <div className="relative flex items-start gap-3 overflow-hidden rounded-3xl bg-leaf-700 p-4 text-cream-50 shadow-soft sm:items-center sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-honey-400/30 blur-2xl"
          />
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream-50/15 text-honey-300">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="relative min-w-0 font-sans text-sm font-semibold leading-relaxed sm:text-base">{announcement}</p>
        </div>
      ) : null}
    </div>
  )
}
