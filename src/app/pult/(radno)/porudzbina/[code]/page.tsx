// Ekran jedne porudžbine u Pultu (/pult/porudzbina/1001). Podaci se čitaju na serveru, a rad sa
// porudžbinom (štikliranje, težina, koraci) radi klijentski ekran preko /api/pult/porudzbine.
import type { Metadata } from 'next'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { PultOrderScreen } from '@/components/pult/PultOrderScreen'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { redirect } from 'next/navigation'
import { loadPultOrder } from '@/components/pult/load-order'
import { PULT_CARD, PULT_HOME, PULT_LOGIN, pultButton, pultOrderPath } from '@/components/pult/shared'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? orderCodeLabel(code) : 'Porudžbina' }
}

function courierSuggestion(name: string | null | undefined): string | null {
  const clean = (name || '').trim()
  return clean && clean.toLowerCase() !== 'kurirska služba' ? clean : null
}

export default async function PultOrderPage({ params }: { params: { code: string } }) {
  const code = parseOrderCode(params.code)
  const result = await loadPultOrder(code)

  if (result.kind === 'login') redirect(PULT_LOGIN)
  if (result.kind === 'skip') return null
  if (result.kind === 'unavailable') {
    return <PultUnavailable retryHref={code ? pultOrderPath(code) : PULT_HOME} />
  }
  if (result.kind === 'missing') {
    return (
      <div className="mx-auto flex min-h-[50vh] w-full max-w-lg items-center py-6">
        <div className={`${PULT_CARD} w-full p-7 text-center sm:p-9`}>
          <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-cream-100 text-ink/60">
            <Search className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">Porudžbina nije pronađena</h1>
          <p className="mt-3 text-base leading-relaxed text-ink/70">
            {code ? `Ne postoji porudžbina ${orderCodeLabel(code)}.` : 'Broj porudžbine nije ispravan.'} Proverite broj ili je
            potražite na tabli.
          </p>
          <Link href={PULT_HOME} className={pultButton('primary', 'mt-7 w-full')}>
            Nazad na porudžbine
          </Link>
        </div>
      </div>
    )
  }

  return (
    <PultOrderScreen
      key={result.order.id}
      initialOrder={result.order}
      staffId={result.staff.id}
      defaultCourierName={courierSuggestion(result.settings ? result.settings.courierName : null)}
    />
  )
}
