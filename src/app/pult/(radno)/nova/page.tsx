// Porudžbina koju radnica upisuje dok razgovara sa kupcem.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PhoneOrderScreen } from '@/components/pult/PhoneOrderScreen'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { PULT_LOGIN, PULT_NEW_ORDER } from '@/components/pult/shared'
import { getStaff } from '@/lib/shop/auth'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Porudžbina telefonom' }

export default async function PhoneOrderPage() {
  let staff: StaffUser | null
  try {
    staff = await getStaff()
  } catch {
    return <PultUnavailable retryHref={PULT_NEW_ORDER} />
  }
  if (!staff) redirect(PULT_LOGIN)
  return <PhoneOrderScreen />
}
