// Otpremnica za kupca (/pult/porudzbina/1001/otpremnica, ?print=1 odmah otvara štampu).
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OrderMissing } from '@/components/pult/OrderMissing'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { loadPultOrder } from '@/components/pult/load-order'
import { PackingSlip } from '@/components/pult/print/PackingSlip'
import { PrintPage } from '@/components/pult/print/PrintPage'
import { RightsSheet } from '@/components/pult/print/RightsSheet'
import { PULT_HOME, PULT_LOGIN, pultOrderPath, pultSlipPath } from '@/components/pult/shared'
import { loadLegalData } from '@/components/shop/legal/legal-data'
import { getPublicSettings } from '@/lib/shop/catalog'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? `Otpremnica ${orderCodeLabel(code)}` : 'Otpremnica' }
}

export default async function PackingSlipPage({ params, searchParams }: { params: { code: string }; searchParams: { print?: string } }) {
  const code = parseOrderCode(params.code)
  const result = await loadPultOrder(code)
  if (result.kind === 'login') redirect(PULT_LOGIN)
  if (result.kind === 'skip') return null
  if (result.kind === 'unavailable') return <PultUnavailable retryHref={code ? pultSlipPath(code) : PULT_HOME} />
  if (result.kind === 'missing') return <OrderMissing code={code} />

  // bez podešavanja otpremnica koristi podatke radnje sa sajta
  const [settings, legal] = await Promise.all([getPublicSettings().catch(() => null), loadLegalData()])
  return (
    <PrintPage backHref={pultOrderPath(result.order.code)} backLabel={orderCodeLabel(result.order.code)} auto={searchParams.print === '1'}>
      <PackingSlip order={result.order} settings={settings} />
      <RightsSheet order={result.order} data={legal} />
    </PrintPage>
  )
}
