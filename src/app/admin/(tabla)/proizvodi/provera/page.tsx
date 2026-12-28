// Kontrolna tabla: cene iz kase i traženi artikli koji čekaju odluku (?deo=cene|trazeno).
import type { Metadata } from 'next'
import { ReviewScreen } from '@/components/admin/katalog/ReviewScreen'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Čeka vašu odluku' }

export default async function AdminReviewPage({ searchParams }: { searchParams: { deo?: string | string[] } }) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Čeka vašu odluku" />
  return <ReviewScreen initialTab={searchParams.deo === 'trazeno' ? 'trazeno' : 'cene'} />
}
