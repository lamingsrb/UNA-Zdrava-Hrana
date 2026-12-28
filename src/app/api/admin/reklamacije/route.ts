// Evidencija reklamacija, odustanaka i povrata.
import { createClaim, listClaims } from '@/lib/shop/admin/claims'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { claimCreateSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  return ok(await listClaims())
})

// upisuje i radnica: kupac se najčešće javi u radnji
export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  return ok(await createClaim(claimCreateSchema.parse(await readJson(req, 12 * 1024)), staff), 201)
})
