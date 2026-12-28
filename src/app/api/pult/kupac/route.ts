// Podaci iz poslednje porudžbine sa zadatog telefona (null kad kupac još nije poručivao).
import { requireStaff } from '@/lib/shop/auth'
import { ok, withErrors } from '@/lib/shop/http'
import { findKnownCustomer } from '@/lib/shop/staff-lookup'
import { normalizePhone } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await requireStaff()
  const phone = normalizePhone((new URL(req.url).searchParams.get('telefon') || '').slice(0, 40))
  return ok(phone ? await findKnownCustomer(phone) : null)
})
