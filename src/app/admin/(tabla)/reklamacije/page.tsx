// Kontrolna tabla: reklamacije, odustanci i povrati.
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { ClaimsScreen } from '@/components/admin/reklamacije/ClaimsScreen'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Reklamacije' }

export default async function AdminClaimsPage() {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Reklamacije" />
  return <ClaimsScreen />
}
