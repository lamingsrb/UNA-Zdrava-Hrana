'use client'

// Zaglavlje stranice Kontrolne table: povratak, nadnaslov, naslov, opis i akcije.
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ADMIN } from './classes'

export interface AdminPageHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** sitan nadnaslov iznad naslova, npr. "Katalog" */
  eyebrow?: ReactNode
  actions?: ReactNode
  backHref?: string
  backLabel?: string
}

export function AdminPageHeader({ title, description, eyebrow, actions, backHref, backLabel = 'Nazad' }: AdminPageHeaderProps) {
  const reduce = useReducedMotion()
  return (
    <motion.header
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="min-w-0">
        {backHref ? (
          <Link
            href={backHref}
            className={`mb-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-cream-200/60 transition hover:text-cream-50 ${ADMIN.focus}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
          </Link>
        ) : null}
        {eyebrow ? (
          <p className="text-[11px] font-bold uppercase tracking-widest2 text-leaf-300/80">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 font-display text-3xl leading-tight text-cream-50 sm:text-4xl">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-cream-200/60">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </motion.header>
  )
}
