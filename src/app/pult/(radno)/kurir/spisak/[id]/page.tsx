// Spisak paketa jedne predaje, za potpis kurira.
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PULT_COURIER, PULT_LOGIN } from '@/components/pult/shared'
import { HandoverSheet } from '@/components/pult/print/HandoverSheet'
import { PostBook } from '@/components/pult/print/PostLabels'
import { PrintPage } from '@/components/pult/print/PrintPage'
import { getStaff } from '@/lib/shop/auth'
import { formatDateTime } from '@/lib/shop/format'
import { intParam } from '@/lib/shop/http'
import { getHandover, readShippingSettings } from '@/lib/shop/shipping'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Spisak za kurira' }

export default async function HandoverPage({ params, searchParams }: { params: { id: string }; searchParams: { print?: string } }) {
  if (!(await getStaff())) redirect(PULT_LOGIN)
  const id = intParam(params.id, 1, 2147483647)
  const found = id === null ? null : await getHandover(id)
  if (!found) notFound()
  const byPost = found.labels.length > 0 && found.labels.length === found.rows.length
  return (
    <PrintPage backHref={PULT_COURIER} backLabel="Predaja kuriru" auto={searchParams.print === '1'}>
      {byPost ? (
        <PostBook labels={found.labels} printedAt={formatDateTime(new Date())} />
      ) : (
        <HandoverSheet handover={found.handover} rows={found.rows} sender={await readShippingSettings()} />
      )}
    </PrintPage>
  )
}
