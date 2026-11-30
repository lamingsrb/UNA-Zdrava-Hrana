// Staklena kartica sa naslovom i akcijama. Bez 'use client' — radi i u Server Components.
import type { ReactNode } from 'react'
import { ADMIN } from './classes'

export interface PanelProps {
  title?: ReactNode
  description?: ReactNode
  /** dugmad/linkovi desno od naslova */
  actions?: ReactNode
  children?: ReactNode
  className?: string
  /** unutrašnji razmak sadržaja; false za tabele od ivice do ivice */
  padded?: boolean
  id?: string
}

export function Panel({ title, description, actions, children, className = '', padded = true, id }: PanelProps) {
  const hasHeader = Boolean(title || description || actions)
  return (
    <section id={id} className={`${ADMIN.card} ${className}`}>
      {hasHeader ? (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            {title ? <h2 className="font-display text-lg leading-snug text-cream-50">{title}</h2> : null}
            {description ? <p className="mt-1 text-sm leading-relaxed text-cream-200/60">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={padded ? 'p-5 sm:p-6' : hasHeader ? 'pt-4' : ''}>{children}</div>
    </section>
  )
}
