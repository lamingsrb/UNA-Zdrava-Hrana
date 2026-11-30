// Kontrolna tabla — sve porudžbine (filteri u adresi: ?status=, ?q=, ?nacin=, ?od=, ?do=).
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { OrdersBoard } from '@/components/admin/ops/OrdersBoard'
import { parseOrderFilters } from '@/components/admin/ops/order-filters'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Porudžbine',
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Porudžbine" />
  return <OrdersBoard initialFilters={parseOrderFilters(searchParams)} />
}
