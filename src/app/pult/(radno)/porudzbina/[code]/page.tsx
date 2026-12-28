// Ekran jedne porudžbine u Pultu (/pult/porudzbina/1001). Podaci se čitaju na serveru, a rad sa
// porudžbinom (štikliranje, težina, paket, koraci) radi klijentski ekran preko /api/pult.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OrderMissing } from '@/components/pult/OrderMissing'
import { PultOrderScreen } from '@/components/pult/PultOrderScreen'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { loadPultOrder } from '@/components/pult/load-order'
import { PULT_HOME, PULT_LOGIN, pultOrderPath } from '@/components/pult/shared'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? orderCodeLabel(code) : 'Porudžbina' }
}

export default async function PultOrderPage({ params }: { params: { code: string } }) {
  const code = parseOrderCode(params.code)
  const result = await loadPultOrder(code)

  if (result.kind === 'login') redirect(PULT_LOGIN)
  if (result.kind === 'skip') return null
  if (result.kind === 'unavailable') return <PultUnavailable retryHref={code ? pultOrderPath(code) : PULT_HOME} />
  if (result.kind === 'missing') return <OrderMissing code={code} />

  return (
    <PultOrderScreen
      key={result.order.id}
      initialOrder={result.order}
      staff={{ id: result.staff.id, role: result.staff.role }}
      carrier={result.shipping.carrier}
      defaultWeightG={result.shipping.defaultWeightG}
      backHref={PULT_HOME}
    />
  )
}
