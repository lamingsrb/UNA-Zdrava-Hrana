// Pregled slanja za vlasnika: šta čeka, šta putuje, koliko otkupnine duguje kurir i stanje veze sa Poštom.
import { requireStaff } from '@/lib/shop/auth'
import { ok, withErrors } from '@/lib/shop/http'
import { getShippingBoard } from '@/lib/shop/shipping'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  return ok(await getShippingBoard())
})
