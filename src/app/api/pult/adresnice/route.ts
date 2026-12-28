// Beleži da su adresnice odštampane, da se isti paket ne lepi dva puta.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { markLabelsPrinted } from '@/lib/shop/shipping'
import { labelsPrintedSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  const { shipmentIds } = labelsPrintedSchema.parse(await readJson(req, 8 * 1024))
  await markLabelsPrinted(shipmentIds)
  return ok({ count: shipmentIds.length })
})
