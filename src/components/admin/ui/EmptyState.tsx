// Prazno stanje liste/tabele. Bez 'use client'. icon je element (npr. <Package />), ne komponenta.
import type { ReactNode } from 'react'

export interface EmptyStateProps {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-14 text-center ${className}`}>
      {icon ? (
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-leaf-100 text-leaf-700 [&>svg]:h-6 [&>svg]:w-6">
          {icon}
        </div>
      ) : null}
      <h3 className="text-lg font-extrabold tracking-tight text-forest-900">{title}</h3>
      {description ? (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-forest-900/60">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
