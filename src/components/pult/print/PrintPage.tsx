// Okvir strane za štampu: traka sa povratkom i dugmetom se ne štampa.
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { pultButton } from '../shared'
import { PrintControls } from './PrintControls'

export function PrintPage({
  backHref,
  backLabel,
  auto,
  shipmentIds,
  children,
}: {
  backHref: string
  backLabel: string
  auto: boolean
  shipmentIds?: string[]
  children: ReactNode
}) {
  return (
    <div className="pt-3 lg:pt-0 print:pt-0">
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <Link href={backHref} className={pultButton('ghost', '-ml-3 px-3')}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          {backLabel}
        </Link>
        <PrintControls auto={auto} shipmentIds={shipmentIds} />
      </div>
      <div className="overflow-x-auto print:overflow-visible">{children}</div>
    </div>
  )
}
