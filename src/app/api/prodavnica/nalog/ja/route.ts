// GET: prijavljeni kupac ili null (popunjavanje kase, zaglavlje).
// PATCH: izmena imena, telefona i adrese prijavljenog kupca.
import { getCustomer, requireCustomer } from '@/lib/shop/auth'
import { updateCustomerProfile } from '@/lib/shop/customer-account'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { customerProfileSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  const customer = await getCustomer()
  return ok({ customer })
})

export const PATCH = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const customer = await requireCustomer()
  await enforceRateLimit('profile', `customer:${customer.id}`, LIMITS.profile)
  const input = customerProfileSchema.parse(await readJson(req, 8 * 1024))
  const updated = await updateCustomerProfile(customer.id, input)
  return ok({ customer: updated })
})
