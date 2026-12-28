// Kontrolna tabla: slanje (?deo=slanje|putuje|otkupnina|podesavanja).
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { ShippingScreen } from '@/components/admin/slanje/ShippingScreen'
import { parseShippingTab } from '@/components/admin/slanje/shared'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'
import { readSettings } from '@/lib/shop/catalog'
import { courierDisplayName } from '@/lib/shop/format'
import { getShippingBoard, type ShippingBoard } from '@/lib/shop/shipping'
import type { PublicSettings } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Slanje' }

export default async function AdminShippingPage({ searchParams }: { searchParams: { deo?: string | string[] } }) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Slanje" />
  let settings: PublicSettings
  let board: ShippingBoard | null = null
  try {
    const loaded = await Promise.all([readSettings(), getShippingBoard().catch(() => null)])
    settings = loaded[0]
    board = loaded[1]
  } catch {
    return <OpsUnavailable title="Slanje" />
  }
  return (
    <ShippingScreen
      initialTab={parseShippingTab(searchParams.deo)}
      initial={board}
      courierName={courierDisplayName(settings.courierName) || ''}
      seller={{
        sellerName: settings.sellerName || '',
        sellerAddress: settings.sellerAddress || '',
        sellerEmail: settings.sellerEmail || '',
        sellerPib: settings.sellerPib || '',
        codAccount: '',
      }}
    />
  )
}
