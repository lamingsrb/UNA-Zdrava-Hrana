// Otpremnica za štampu (/pult/porudzbina/1001/otpremnica, ?print=1 odmah otvara štampu).
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { PackingSlip } from '@/components/pult/PackingSlip'
import { AutoPrint, PrintButton } from '@/components/pult/PrintControls'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { redirect } from 'next/navigation'
import { loadPultOrder } from '@/components/pult/load-order'
import { PULT_CARD, PULT_HOME, PULT_LOGIN, pultButton, pultOrderPath, pultSlipPath } from '@/components/pult/shared'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? `Otpremnica ${orderCodeLabel(code)}` : 'Otpremnica' }
}

export default async function PackingSlipPage({
  params,
  searchParams,
}: {
  params: { code: string }
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const code = parseOrderCode(params.code)
  const result = await loadPultOrder(code)

  if (result.kind === 'login') redirect(PULT_LOGIN)
  if (result.kind === 'skip') return null
  if (result.kind === 'unavailable') {
    return <PultUnavailable retryHref={code ? pultSlipPath(code) : PULT_HOME} />
  }
  if (result.kind === 'missing') {
    return (
      <div className={`${PULT_CARD} mx-auto max-w-lg p-7 text-center`}>
        <h1 className="text-2xl font-bold text-ink">Porudžbina nije pronađena</h1>
        <Link href={PULT_HOME} className={pultButton('primary', 'mt-6 w-full')}>
          Nazad na porudžbine
        </Link>
      </div>
    )
  }

  const print = searchParams.print === '1'

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={pultOrderPath(result.order.code)} className={pultButton('ghost', '-ml-3 px-3 text-base')}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          {orderCodeLabel(result.order.code)}
        </Link>
        <PrintButton />
      </div>
      <PackingSlip order={result.order} settings={result.settings} />
      <AutoPrint enabled={print} />
    </div>
  )
}
