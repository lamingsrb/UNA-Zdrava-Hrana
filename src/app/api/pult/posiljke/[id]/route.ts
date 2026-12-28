// Radnje nad paketom: broj pošiljke, ponovno slanje Pošti, poništavanje, odštampana adresnica.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { applyShipmentAction } from '@/lib/shop/shipping'
import { shipmentActionSchema, uuidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request, { params }: { params: { id: string } }) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  if (!uuidSchema.safeParse(params.id).success) throw notFound('Pošiljka nije pronađena.')
  return ok(await applyShipmentAction(params.id, shipmentActionSchema.parse(await readJson(req, 4 * 1024)), staff))
})
