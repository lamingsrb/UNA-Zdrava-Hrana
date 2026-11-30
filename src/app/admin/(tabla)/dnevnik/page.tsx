// Kontrolna tabla — dnevnik izmena (?entity=, ?strana=).
import type { Metadata } from 'next'
import { AuditView } from '@/components/admin/ops/AuditView'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { isAuditEntity } from '@/components/admin/ops/labels'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Dnevnik izmena',
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || ''
  return value || ''
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Dnevnik izmena" />

  const entity = first(searchParams.entity)
  const page = Math.max(1, Math.min(100000, parseInt(first(searchParams.strana), 10) || 1))
  return <AuditView initialEntity={isAuditEntity(entity) ? entity : null} initialPage={page} />
}
