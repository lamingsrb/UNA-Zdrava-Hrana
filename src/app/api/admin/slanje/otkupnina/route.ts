// Otkupnina koja je stigla na račun: jedan datum za više porudžbina, kako ih kurir uplaćuje.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { markCodPaid } from '@/lib/shop/shipping'
import { codPaidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = codPaidSchema.parse(await readJson(req, 16 * 1024))
  return ok(await markCodPaid(input.orderIds, input.paidAt, staff))
})
