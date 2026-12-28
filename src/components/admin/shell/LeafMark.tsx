// Znak UNA Kontrolne table: list u zelenom zaobljenom kvadratu, isti kao u Pultu. Bez 'use client'.
import { Leaf } from 'lucide-react'

export function LeafMark({ className = 'h-10 w-10', iconClassName = 'h-5 w-5' }: { className?: string; iconClassName?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-leaf-700 text-white ${className}`}>
      <Leaf className={iconClassName} />
    </span>
  )
}

/** Znak i naziv. */
export function AdminWordmark({ subtitle = 'Kontrolna tabla' }: { subtitle?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <LeafMark className="h-9 w-9" />
      <span className="min-w-0 leading-tight">
        <span className="block text-[17px] font-extrabold tracking-tight text-forest-900">UNA</span>
        <span className="block truncate text-[12.5px] font-semibold text-forest-900/55">{subtitle}</span>
      </span>
    </span>
  )
}
