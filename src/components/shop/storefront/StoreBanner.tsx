// Kratka objava vlasnika iznad sadržaja (na primer praznično radno vreme). Tekst dolazi iz Podešavanja i
// prikazuje se kao običan tekst. Da li prodavnica prima porudžbine kaže traka na vrhu (StoreNoticeBar).
import { Megaphone } from 'lucide-react'
import type { PublicSettings } from '@/lib/shop/types'

export interface StoreBannerProps {
  settings: Pick<PublicSettings, 'announcement'>
  className?: string
}

export function StoreBanner({ settings, className = '' }: StoreBannerProps) {
  const announcement = settings.announcement ? settings.announcement.trim() : ''
  if (!announcement) return null

  return (
    <div className={`flex items-start gap-3 rounded-2xl bg-leaf-100 px-4 py-3 font-sans text-sm font-semibold leading-snug text-leaf-900 ${className}`}>
      <Megaphone className="mt-0.5 h-[18px] w-[18px] shrink-0 text-leaf-700" aria-hidden="true" />
      <p>{announcement}</p>
    </div>
  )
}
