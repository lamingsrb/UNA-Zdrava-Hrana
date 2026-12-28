'use client'

// Merenje poseta sajta i prodavnice. Pult i Kontrolna tabla su radni ekrani osoblja, pa se tu ne meri.
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

export function SiteAnalytics({ children }: { children: ReactNode }) {
  const path = usePathname() || ''
  return /^\/(pult|admin)(\/|$)/.test(path) ? null : <>{children}</>
}
