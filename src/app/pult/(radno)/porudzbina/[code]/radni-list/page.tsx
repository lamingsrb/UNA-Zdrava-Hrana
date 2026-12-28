// Radni list za pakovanje (/pult/porudzbina/1001/radni-list, ?print=1 odmah otvara štampu).
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { OrderMissing } from '@/components/pult/OrderMissing'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { loadPultOrder } from '@/components/pult/load-order'
import { PrintPage } from '@/components/pult/print/PrintPage'
import { Worksheet } from '@/components/pult/print/Worksheet'
import { PULT_HOME, PULT_LOGIN, pultOrderPath, pultWorksheetPath } from '@/components/pult/shared'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? `Radni list ${orderCodeLabel(code)}` : 'Radni list' }
}

export default async function WorksheetPage({ params, searchParams }: { params: { code: string }; searchParams: { print?: string } }) {
  const code = parseOrderCode(params.code)
  const result = await loadPultOrder(code)
  if (result.kind === 'login') redirect(PULT_LOGIN)
  if (result.kind === 'skip') return null
  if (result.kind === 'unavailable') return <PultUnavailable retryHref={code ? pultWorksheetPath(code) : PULT_HOME} />
  if (result.kind === 'missing') return <OrderMissing code={code} />

  return (
    <PrintPage backHref={pultOrderPath(result.order.code)} backLabel={orderCodeLabel(result.order.code)} auto={searchParams.print === '1'}>
      <Worksheet order={result.order} />
    </PrintPage>
  )
}
