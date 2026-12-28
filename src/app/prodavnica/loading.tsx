// Kostur dok se strana prodavnice učitava sa servera.
import { ProductGridSkeleton } from '@/components/shop/storefront/GridSkeleton'

export default function ShopLoading() {
  return (
    <div className="container-shop pb-10 pt-5 lg:pt-8" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Učitavanje…</span>
      <div aria-hidden="true">
        <div className="h-8 w-3/5 max-w-sm rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
        <ProductGridSkeleton count={8} className="mt-5" />
      </div>
    </div>
  )
}
