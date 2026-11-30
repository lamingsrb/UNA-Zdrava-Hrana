// Kontrolna tabla — tim (radnice i administratori). Samo vlasnik.
// GET → { members }. POST { username, displayName, role, password? } → 201 { member, temporaryPassword }
// (bez lozinke server pravi 12 nasumičnih znakova; nalog mora da promeni lozinku pri prvoj prijavi).
import { createTeamMember, listTeam, teamCreateSchema } from '@/lib/shop/admin/ops-admin'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  const members = await listTeam()
  return ok({ members })
})

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = teamCreateSchema.parse(await readJson(req, 4096))
  const result = await createTeamMember(staff, input)
  return ok(result, 201)
})
