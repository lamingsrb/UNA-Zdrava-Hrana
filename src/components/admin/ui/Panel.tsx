// Kartica sa naslovom i radnjama. Bez 'use client', radi i u Server Components.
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
            {title ? <h2 className="text-lg font-extrabold leading-snug tracking-tight text-forest-900">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-sm leading-relaxed text-forest-900/65">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={padded ? 'p-5 sm:p-6' : hasHeader ? 'pt-4' : ''}>{children}</div>
    </section>
  )
}
