// Zaglavlje stranice Kontrolne table: povratak, naslov, kratak opis i radnje. Radi i u Server Components.
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ADMIN } from './classes'

export interface AdminPageHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  backHref?: string
  backLabel?: string
  /** radnja je samo ikonica, pa na telefonu ostaje pored naslova */
  tight?: boolean
}

export function AdminPageHeader({ title, description, actions, backHref, backLabel = 'Nazad', tight = false }: AdminPageHeaderProps) {
  return (
    <header className={`mb-4 flex items-center justify-between gap-x-4 gap-y-3 sm:mb-6 ${tight ? '' : 'flex-wrap'}`}>
      <div className="min-w-0">
        {backHref ? (
          <Link
            href={backHref}
            className={`-ml-1 mb-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-1 text-sm font-bold text-forest-900/65 transition hover:text-forest-900 ${ADMIN.focus}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
          </Link>
        ) : null}
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-forest-900 sm:text-[30px]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-forest-900/65">{description}</p> : null}
      </div>
      {actions ? <div className={`flex items-center gap-2 ${tight ? 'shrink-0' : 'flex-wrap'}`}>{actions}</div> : null}
    </header>
  )
}
