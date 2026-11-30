// Znak UNA Kontrolne table: list u zelenom zaobljenom kvadratu. Bez 'use client' — radi i na serveru.
import { Leaf } from 'lucide-react'

export function LeafMark({ className = 'h-10 w-10', iconClassName = 'h-5 w-5' }: { className?: string; iconClassName?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-leaf-300 via-leaf-500 to-leaf-700 text-forest-950 shadow-glow-leaf ring-1 ring-inset ring-white/20 ${className}`}
    >
      <span className="absolute -right-2 -top-2 h-1/2 w-1/2 rounded-full bg-white/25 blur-md" />
      <Leaf className={`relative ${iconClassName}`} strokeWidth={2.2} />
    </span>
  )
}

/** Znak + naziv ("UNA" + podnaslov). */
export function AdminWordmark({ subtitle = 'Kontrolna tabla', compact = false }: { subtitle?: string; compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <LeafMark className={compact ? 'h-9 w-9 rounded-xl' : 'h-10 w-10'} iconClassName={compact ? 'h-[18px] w-[18px]' : 'h-5 w-5'} />
      <span className="min-w-0 leading-tight">
        <span className="block font-display text-lg font-semibold tracking-tight text-cream-50">UNA</span>
        <span className="block truncate text-xs font-semibold uppercase tracking-widest2 text-leaf-300/80">{subtitle}</span>
      </span>
    </span>
  )
}
