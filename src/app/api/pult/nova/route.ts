// Porudžbina koju osoblje upisuje dok razgovara sa kupcem (telefon). Isti obračun kao u kasi.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { createOrder } from '@/lib/shop/orders'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { orderInputSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  const input = orderInputSchema.parse(await readJson(req, 24 * 1024))
  const result = await createOrder(input, { customerId: null, ipHash: null, staff })
  return ok({ code: result.code, total: result.total }, result.idempotent ? 200 : 201)
})
