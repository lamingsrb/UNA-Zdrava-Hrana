'use client'

// "1–50 od 2.072" + Prethodna/Sledeća. Ne prikazuje se kada sve stane na jednu stranu.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatNumber } from '@/lib/shop/format'
import { Button } from './Button'

export interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
  className?: string
}

export function Pagination({ page, pageSize, total, onChange, className = '' }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  if (pages <= 1 && page <= 1) return null
  const current = Math.min(Math.max(1, page), pages)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(total, current * pageSize)
  return (
    <nav aria-label="Stranice" className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
      <p className="text-xs tabular-nums text-forest-900/60">
        {formatNumber(from)}–{formatNumber(to)} od {formatNumber(total)}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={current <= 1}
          onClick={() => onChange(current - 1)}
          icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        >
          Prethodna
        </Button>
        <span className="min-w-[3.5rem] text-center text-xs font-semibold tabular-nums text-forest-900/75">
          {current} / {pages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={current >= pages}
          onClick={() => onChange(current + 1)}
          iconRight={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
        >
          Sledeća
        </Button>
      </div>
    </nav>
  )
}
