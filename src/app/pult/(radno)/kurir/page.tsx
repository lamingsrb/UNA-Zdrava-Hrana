// Predaja spakovanih paketa kuriru i spisak ranijih predaja.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CourierScreen } from '@/components/pult/CourierScreen'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { PULT_COURIER, PULT_LOGIN } from '@/components/pult/shared'
import { getStaff } from '@/lib/shop/auth'
import { readSettings } from '@/lib/shop/catalog'
import { courierDisplayName } from '@/lib/shop/format'
import { listHandovers, readShippingSettings } from '@/lib/shop/shipping'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Predaja kuriru' }

async function load() {
  const staff = await getStaff()
  if (!staff) return null
  const [shipping, settings, handovers] = await Promise.all([readShippingSettings(), readSettings(), listHandovers(8)])
  return { shipping, settings, handovers }
}

export default async function CourierPage() {
  let data: Awaited<ReturnType<typeof load>>
  try {
    data = await load()
  } catch {
    return <PultUnavailable retryHref={PULT_COURIER} />
  }
  if (!data) redirect(PULT_LOGIN)
  const { shipping, settings, handovers } = data
  return (
    <CourierScreen
      handovers={handovers}
      carrier={shipping.carrier}
      defaultWeightG={shipping.defaultWeightG}
      courierName={shipping.carrier === 'post_express' ? 'Post Express' : courierDisplayName(settings.courierName) || ''}
    />
  )
}
