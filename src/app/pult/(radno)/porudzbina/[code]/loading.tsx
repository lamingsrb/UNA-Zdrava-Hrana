// Kostur ekrana porudžbine dok se učitava (krupni blokovi kao na pravom ekranu).
export default function PultOrderLoading() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Učitavanje porudžbine…</span>
      <div className="h-12 w-40 rounded-2xl bg-ink/[0.06]" />
      <div className="mt-5 h-9 w-56 rounded-xl bg-ink/[0.08]" />
      <div className="mt-3 h-6 w-72 max-w-full rounded-full bg-ink/[0.06]" />
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-white shadow-soft ring-1 ring-ink/[0.06]" />
          ))}
        </div>
        <div className="h-64 rounded-3xl bg-white shadow-soft ring-1 ring-ink/[0.06]" />
      </div>
    </div>
  )
}
