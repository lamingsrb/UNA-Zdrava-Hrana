// Promena lozinke prijavljenog kupca. Ostale sesije se gase, ova dobija novi kolačić.
import { changeCustomerPassword, requireCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { passwordChangeSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const customer = await requireCustomer()
  const input = passwordChangeSchema.parse(await readJson(req, 4 * 1024))
  await changeCustomerPassword(customer, input.currentPassword, input.newPassword, clientMeta(req))
  return ok({ changed: true })
})
