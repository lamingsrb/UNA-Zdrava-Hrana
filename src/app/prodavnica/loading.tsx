// Kostur dok se strana prodavnice učitava sa servera (naslov + mreža kartica).
import { ProductGridSkeleton } from '@/components/shop/storefront/GridSkeleton'

export default function ShopLoading() {
  return (
    <div className="container-custom py-8 sm:py-12" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Učitavanje…</span>
      <div aria-hidden="true">
        <div className="h-3.5 w-28 animate-pulse rounded-full bg-cream-200 motion-reduce:animate-none" />
        <div className="mt-3 h-9 w-3/4 max-w-md animate-pulse rounded-2xl bg-cream-200 motion-reduce:animate-none sm:h-11" />
        <div className="mt-3 h-4 w-36 animate-pulse rounded-full bg-cream-200 motion-reduce:animate-none" />
        <ProductGridSkeleton count={8} className="mt-8" />
      </div>
    </div>
  )
}
