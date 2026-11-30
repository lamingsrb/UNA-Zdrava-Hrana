// Kostur table dok se porudžbine učitavaju (bez 'use client' — koristi ga i loading.tsx).

function range(n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(i)
  return out
}

const BAR = 'rounded-full bg-ink/[0.07] motion-safe:animate-pulse'

export function BoardSkeleton({ cards = 6, header = false }: { cards?: number; header?: boolean }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Učitavanje porudžbina…</span>
      <div aria-hidden="true">
        {header ? (
          <div className="mb-5 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <div className={`h-9 w-48 ${BAR}`} />
                <div className={`h-4 w-32 ${BAR}`} />
              </div>
              <div className={`h-14 w-40 rounded-2xl ${BAR}`} />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {range(5).map((i) => (
                <div key={i} className="h-[72px] rounded-2xl bg-white ring-1 ring-inset ring-ink/10" />
              ))}
            </div>
            <div className="h-14 rounded-2xl bg-white ring-1 ring-inset ring-ink/10" />
          </div>
        ) : null}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {range(cards).map((i) => (
            <li key={i} className="rounded-3xl bg-white p-5 pl-6 shadow-soft ring-1 ring-ink/[0.06]">
              <div className="flex items-center justify-between gap-3">
                <div className={`h-7 w-32 ${BAR}`} />
                <div className={`h-6 w-20 ${BAR}`} />
              </div>
              <div className={`mt-4 h-6 w-3/4 ${BAR}`} />
              <div className={`mt-3 h-4 w-1/2 ${BAR}`} />
              <div className={`mt-5 h-2.5 w-full ${BAR}`} />
              <div className="mt-5 flex items-center justify-between">
                <div className={`h-4 w-24 ${BAR}`} />
                <div className={`h-6 w-24 ${BAR}`} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
