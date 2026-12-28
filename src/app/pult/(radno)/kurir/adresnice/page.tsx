// Adresnice za izabrane porudžbine (?ids=…), četiri na jednom listu A4.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PackageX } from 'lucide-react'
import Link from 'next/link'
import { PultMessage } from '@/components/pult/PultMessage'
import { PULT_COURIER, PULT_LOGIN, pultButton } from '@/components/pult/shared'
import { Labels } from '@/components/pult/print/PostLabels'
import { PrintPage } from '@/components/pult/print/PrintPage'
import { getStaff } from '@/lib/shop/auth'
import { loadLabels } from '@/lib/shop/shipping'
import { uuidSchema } from '@/lib/shop/validation'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Adresnice' }

export default async function LabelsPage({ searchParams }: { searchParams: { ids?: string; print?: string } }) {
  if (!(await getStaff())) redirect(PULT_LOGIN)
  const ids = String(searchParams.ids || '')
    .split(',')
    .filter((id) => uuidSchema.safeParse(id).success)
  const sheet = await loadLabels(ids)
  if (!sheet.post.length && !sheet.manual.length) {
    return (
      <PultMessage
        icon={PackageX}
        title="Nema adresnica za štampu"
        action={
          <Link href={PULT_COURIER} className={pultButton('primary', 'w-full')}>
            Nazad na predaju
          </Link>
        }
      >
        Adresnica postoji dok je porudžbina spakovana ili na putu.
      </PultMessage>
    )
  }
  return (
    <PrintPage backHref={PULT_COURIER} backLabel="Predaja kuriru" auto={searchParams.print === '1'} shipmentIds={sheet.shipmentIds}>
      <Labels sheet={sheet} />
    </PrintPage>
  )
}
