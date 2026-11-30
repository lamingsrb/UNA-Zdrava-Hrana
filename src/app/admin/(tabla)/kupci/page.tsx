// Kontrolna tabla — kupci sa nalogom (?q=, ?strana=, ?kupac=<id> otvara bočni panel).
import type { Metadata } from 'next'
import { CustomersView } from '@/components/admin/ops/CustomersView'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'
import { uuidSchema } from '@/lib/shop/validation'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Kupci',
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || ''
  return value || ''
}

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Kupci" />

  const q = first(searchParams.q).replace(/\s+/g, ' ').trim().slice(0, 100)
  const page = Math.max(1, Math.min(10000, parseInt(first(searchParams.strana), 10) || 1))
  const kupac = first(searchParams.kupac)
  return (
    <CustomersView
      initialQuery={q}
      initialPage={page}
      initialCustomerId={uuidSchema.safeParse(kupac).success ? kupac : null}
    />
  )
}
