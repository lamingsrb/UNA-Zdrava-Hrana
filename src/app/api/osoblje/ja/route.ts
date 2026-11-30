// Ko je prijavljen (za klijentske komponente Pulta i Kontrolne table).
import { requireStaff } from '@/lib/shop/auth'
import { ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  const staff = await requireStaff({ allowPasswordChange: true })
  return ok({ staff })
})
