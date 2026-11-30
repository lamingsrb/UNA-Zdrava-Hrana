// Kontrolna tabla — jedna porudžbina (/admin/porudzbine/1001): svi koraci, kurir, napomena, zaduženje.
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Search } from 'lucide-react'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { OrderDetailView, type AssignableStaff } from '@/components/admin/ops/OrderDetailView'
import { ORDERS_PAGE_PATH } from '@/components/admin/ops/order-filters'
import { AdminPageHeader, EmptyState, buttonClasses } from '@/components/admin/ui'
import { gateAdminPage, listTeam } from '@/lib/shop/admin/ops-admin'
import { getPublicSettings } from '@/lib/shop/catalog'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'
import { findOrderIdByCode, getStaffOrder } from '@/lib/shop/orders'
import type { PublicSettings, StaffOrderDetail } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { code: string } }): Metadata {
  const code = parseOrderCode(params.code)
  return { title: code ? orderCodeLabel(code) : 'Porudžbina' }
}

function courierSuggestion(settings: PublicSettings | null): string | null {
  const clean = settings ? settings.courierName.trim() : ''
  return clean && clean.toLowerCase() !== 'kurirska služba' ? clean : null
}

export default async function AdminOrderPage({ params }: { params: { code: string } }) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Porudžbina" />

  const code = parseOrderCode(params.code)
  let order: StaffOrderDetail | null = null
  let team: AssignableStaff[] = []
  let settings: PublicSettings | null = null
  try {
    const id = code ? await findOrderIdByCode(code) : null
    order = id ? await getStaffOrder(id) : null
    if (order) {
      const loaded = await Promise.all([listTeam(), getPublicSettings().catch(() => null)])
      team = loaded[0]
        .filter((m) => m.active)
        .map((m) => ({ id: m.id, displayName: m.displayName, role: m.role }))
      settings = loaded[1]
    }
  } catch {
    return <OpsUnavailable title={code ? orderCodeLabel(code) : 'Porudžbina'} />
  }

  if (!order) {
    return (
      <>
        <AdminPageHeader title="Porudžbina nije pronađena" backHref={ORDERS_PAGE_PATH} backLabel="Porudžbine" />
        <EmptyState
          icon={<Search className="h-6 w-6" aria-hidden="true" />}
          title={code ? `Ne postoji porudžbina ${orderCodeLabel(code)}` : 'Broj porudžbine nije ispravan'}
          description="Proverite broj ili potražite porudžbinu u listi."
          action={
            <Link href={ORDERS_PAGE_PATH} className={buttonClasses('primary', 'md')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Sve porudžbine
            </Link>
          }
        />
      </>
    )
  }

  return (
    <OrderDetailView
      key={order.id}
      initialOrder={order}
      team={team}
      currentStaffId={gate.staff.id}
      defaultCourierName={courierSuggestion(settings)}
    />
  )
}
