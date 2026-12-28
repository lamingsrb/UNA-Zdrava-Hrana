// Predaja više paketa kuriru odjednom: porudžbine prelaze u „Poslata" i nastaje spisak za potpis.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { handOver } from '@/lib/shop/shipping'
import { handoverSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  const input = handoverSchema.parse(await readJson(req, 12 * 1024))
  return ok({ id: await handOver(input.orderIds, input.courierName, staff) }, 201)
})
