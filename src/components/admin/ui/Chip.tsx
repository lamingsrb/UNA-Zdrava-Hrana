// Mala oznaka (status, kategorija, broj). Bez 'use client'.
import type { ReactNode } from 'react'
import { CHIP_TONES, type ChipTone } from './classes'

export interface ChipProps {
  tone?: ChipTone
  icon?: ReactNode
  children: ReactNode
  className?: string
  title?: string
}

export function Chip({ tone = 'gray', icon, children, className = '', title }: ChipProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset [&>svg]:h-3 [&>svg]:w-3 ${CHIP_TONES[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  )
}
