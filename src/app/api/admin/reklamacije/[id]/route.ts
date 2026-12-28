import { updateClaim } from '@/lib/shop/admin/claims'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, intParam, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { claimUpdateSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const PATCH = withErrors(async (req: Request, { params }: { params: { id: string } }) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = intParam(params.id, 1, 2147483647)
  if (id === null) throw notFound('Reklamacija nije pronađena.')
  await updateClaim(id, claimUpdateSchema.parse(await readJson(req, 12 * 1024)))
  return ok({})
})
