// Cela strana „prodavnica je na kratkoj pauzi", kada baza nije podešena ili trenutno ne odgovara.
// Serverska komponenta (bez 'use client').
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'

export function UnavailablePage({ retryHref }: { retryHref?: string }) {
  return (
    <div className="container-shop py-8">
      <ShopUnavailable retryHref={retryHref} />
    </div>
  )
}
