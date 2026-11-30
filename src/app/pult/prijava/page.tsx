// Prijava na UNA Pult. Ako je neko već prijavljen, ide pravo na tablu (ili na bezbedan ?next=).
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { PULT_HOME, PULT_LOGIN, safePultNext } from '@/components/pult/shared'
import { StaffLoginForm } from '@/components/staff/StaffLoginForm'
import { getStaff } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Prijava',
  robots: { index: false, follow: false },
}

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value.length > 0 && value[0] ? value[0] : null
  return typeof value === 'string' && value ? value : null
}

export default async function PultLoginPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  if (!isShopConfigured()) return <PultUnavailable retryHref={PULT_LOGIN} />

  const next = firstParam(searchParams.next)
  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    // baza trenutno ne odgovara — prikazujemo formu, a prijava će javiti grešku
    staff = null
  }

  // redirect() baca poseban izuzetak — zato je van try/catch bloka.
  if (staff) redirect(safePultNext(next, staff.role) || PULT_HOME)

  return <StaffLoginForm area="pult" theme="light" next={next} />
}
