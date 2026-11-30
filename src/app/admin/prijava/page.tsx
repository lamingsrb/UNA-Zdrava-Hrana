// Prijava na Kontrolnu tablu. Ako je neko već prijavljen: vlasnik ide na /admin (ili na bezbedan
// ?next=), radnica na Pult.
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AdminUnavailable } from '@/components/admin/shell/AdminUnavailable'
import { AdminWordmark } from '@/components/admin/shell/LeafMark'
import { StaffLoginForm } from '@/components/staff/StaffLoginForm'
import { getStaff } from '@/lib/shop/auth'
import { siteHref } from '@/lib/shop/hosting'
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

// Ista pravila kao safeStaffDestination u StaffLoginForm (taj modul je klijentski, pa ga server ne
// sme pozvati): samo putanje unutar dozvoljenih delova, nikad nazad na prijavu ni na drugi sajt.
function destinationFor(next: string | null, staff: StaffUser, home: string): string {
  if (!next || next.charAt(0) !== '/' || next.startsWith('//') || next.indexOf('\\') !== -1) return home
  const allowed = staff.role === 'admin' ? ['/admin', '/pult'] : ['/pult']
  for (const prefix of allowed) {
    const inside = next === prefix || next.startsWith(prefix + '/') || next.startsWith(prefix + '?')
    if (!inside) continue
    if (next.startsWith(prefix + '/prijava')) return home
    return next
  }
  return home
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  if (!isShopConfigured()) return <AdminUnavailable retryHref="/admin/prijava" />

  const next = firstParam(searchParams.next)
  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    // baza trenutno ne odgovara — prikazujemo formu, a prijava će javiti grešku
    staff = null
  }

  if (staff) {
    if (staff.role === 'admin') redirect(destinationFor(next, staff, '/admin'))
    redirect('/pult')
  }

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center px-4 py-5 sm:px-8 [@media(max-height:719px)]:hidden">
        <Link
          href={siteHref('/')}
          aria-label="UNA — nazad na sajt prodavnice"
          className="pointer-events-auto rounded-2xl opacity-90 transition hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
        >
          <AdminWordmark subtitle="Nazad na sajt" />
        </Link>
      </div>
      <StaffLoginForm area="admin" theme="dark" next={next} />
    </div>
  )
}
