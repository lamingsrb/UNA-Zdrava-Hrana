// Kontrolna tabla: jedna porudžbina (/admin/porudzbine/1001). Isti ekran kao u Pultu, sa radnjama koje ima samo vlasnik.
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { ORDERS_PAGE_PATH } from '@/components/admin/ops/order-filters'
import { OrderMissing } from '@/components/pult/OrderMissing'
import { PultOrderScreen } from '@/components/pult/PultOrderScreen'
import { loadPultOrder } from '@/components/pult/load-order'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? orderCodeLabel(code) : 'Porudžbina' }
}

export default async function AdminOrderPage({ params }: { params: { code: string } }) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  const code = parseOrderCode(params.code)
  const result = gate.kind === 'unavailable' ? gate : await loadPultOrder(code)
  if (result.kind === 'login' || result.kind === 'skip') return null
  if (result.kind === 'unavailable') return <OpsUnavailable title={code ? orderCodeLabel(code) : 'Porudžbina'} />
  if (result.kind === 'missing') return <OrderMissing code={code} backHref={ORDERS_PAGE_PATH} />

  return (
    <PultOrderScreen
      key={result.order.id}
      initialOrder={result.order}
      staff={{ id: result.staff.id, role: result.staff.role }}
      carrier={result.shipping.carrier}
      defaultWeightG={result.shipping.defaultWeightG}
      backHref={ORDERS_PAGE_PATH}
    />
  )
}
