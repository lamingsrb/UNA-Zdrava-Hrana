'use client'

// Deo strane koji je na telefonu složen iza naslova (retko se koristi), a na računaru uvek otvoren.
import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

export function PhoneFold({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <section className={className}>
      <h2 className="text-lg font-extrabold tracking-tight text-forest-900">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[inherit] px-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 sm:px-6 lg:hidden"
        >
          {title}
          <ChevronDown className={`h-5 w-5 shrink-0 text-forest-900/45 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <span className="hidden px-6 pb-3 pt-6 lg:block">{title}</span>
      </h2>
      <div id={id} className={`px-4 pb-4 sm:px-6 sm:pb-6 ${open ? '' : 'max-lg:hidden'}`}>
        {children}
      </div>
    </section>
  )
}
