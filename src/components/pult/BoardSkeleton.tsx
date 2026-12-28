// Kostur table dok se porudžbine učitavaju (bez 'use client', koristi ga i loading.tsx).
const BAR = 'rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse'

export function BoardSkeleton({ cards = 6, header = false }: { cards?: number; header?: boolean }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Učitavanje porudžbina…</span>
      <div aria-hidden="true">
        {header ? (
          <div className="mb-3 space-y-3">
            <div className="h-[66px] rounded-[22px] bg-forest-900/[0.05] sm:h-[60px]" />
            <div className="h-12 rounded-2xl bg-white ring-1 ring-inset ring-forest-900/10" />
          </div>
        ) : null}
        <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
          {Array.from({ length: cards }, (_, i) => (
            <li key={i} className="rounded-[22px] bg-white p-4 ring-1 ring-forest-900/[0.07]">
              <div className="flex items-center justify-between gap-3">
                <div className={`h-5 w-24 ${BAR}`} />
                <div className={`h-6 w-20 ${BAR}`} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className={`h-6 w-1/2 ${BAR}`} />
                <div className={`h-6 w-24 ${BAR}`} />
              </div>
              <div className={`mt-2.5 h-4 w-2/5 ${BAR}`} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
