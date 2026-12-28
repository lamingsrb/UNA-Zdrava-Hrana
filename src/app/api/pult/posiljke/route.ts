// Nov paket za porudžbinu (masa, broj paketa, broj pošiljke). Bez broja ide Pošti ako je veza uključena.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { createShipment } from '@/lib/shop/shipping'
import { shipmentCreateSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  const input = shipmentCreateSchema.parse(await readJson(req, 4 * 1024))
  return ok(await createShipment(input, staff), 201)
})
