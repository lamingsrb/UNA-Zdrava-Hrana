// Kupac sam otkazuje porudžbinu dok je niko nije preuzeo. Adresa je ispod strane za praćenje, jer
// kolačić sa tokenom važi samo za tu putanju.
import { cookies } from 'next/headers'
import { getCustomer } from '@/lib/shop/auth'
import { ownerTrackingToken } from '@/lib/shop/customer-account'
import { assertSameOrigin, clientMeta, notFound, ok, withErrors } from '@/lib/shop/http'
import { cancelByCustomer } from '@/lib/shop/orders'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { trackingCookieName } from '@/lib/shop/urls'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request, { params }: { params: { code: string } }) => {
  assertSameOrigin(req)
  if (!/^\d{1,9}$/.test(params.code)) throw notFound('Porudžbina nije pronađena.')
  await enforceRateLimit('track', clientMeta(req).ipHash, LIMITS.tracking)
  const code = Number(params.code)
  let token = cookies().get(trackingCookieName(code))?.value || null
  if (!token) {
    const customer = await getCustomer()
    token = customer ? await ownerTrackingToken(code, customer.id) : null
  }
  await cancelByCustomer(code, token)
  return ok({ code })
})
