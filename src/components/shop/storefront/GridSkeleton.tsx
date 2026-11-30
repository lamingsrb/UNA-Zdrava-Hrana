// Kosturi (skeleton) za učitavanje liste artikala i kategorija. Pulsiranje se gasi kada korisnik
// traži manje pokreta.
export function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-cream-200 bg-paper shadow-soft">
      <div className="aspect-square w-full bg-cream-200/70 motion-safe:animate-pulse" />
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div className="h-3 w-1/3 rounded-full bg-cream-200 motion-safe:animate-pulse" />
        <div className="h-4 w-11/12 rounded-full bg-cream-200 motion-safe:animate-pulse" />
        <div className="h-4 w-2/3 rounded-full bg-cream-200 motion-safe:animate-pulse" />
        <div className="mt-auto pt-3">
          <div className="h-5 w-1/2 rounded-full bg-cream-200 motion-safe:animate-pulse" />
          <div className="mt-3 h-12 w-full rounded-full bg-cream-200/80 motion-safe:animate-pulse" />
        </div>
      </div>
    </div>
  )
}

export function ProductGridSkeleton({ count = 8, className = '' }: { count?: number; className?: string }) {
  const cells: number[] = []
  for (let i = 0; i < count; i++) cells.push(i)
  return (
    <ul aria-hidden="true" className={`grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 ${className}`}>
      {cells.map((i) => (
        <li key={i} className="min-w-0">
          <ProductCardSkeleton />
        </li>
      ))}
    </ul>
  )
}

export function CategoryGridSkeleton({ count = 6 }: { count?: number }) {
  const cells: number[] = []
  for (let i = 0; i < count; i++) cells.push(i)
  return (
    <ul aria-hidden="true" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-6">
      {cells.map((i) => (
        <li key={i} className="h-[112px] rounded-3xl border border-cream-200 bg-paper p-4 shadow-soft">
          <div className="h-11 w-11 rounded-2xl bg-cream-200 motion-safe:animate-pulse" />
          <div className="mt-4 h-3.5 w-3/4 rounded-full bg-cream-200 motion-safe:animate-pulse" />
        </li>
      ))}
    </ul>
  )
}
