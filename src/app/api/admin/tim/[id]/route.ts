// Kontrolna tabla — jedan član tima. Samo vlasnik.
// PATCH { displayName?, role?, active? } → { member }  (ne možete isključiti/razvlastiti sebe ni poslednjeg administratora)
// POST { action: 'reset_password' } → { member, temporaryPassword }  (sve prijave tog naloga se prekidaju)
import {
  getTeamMember,
  resetTeamPassword,
  teamActionSchema,
  teamUpdateSchema,
  updateTeamMember,
} from '@/lib/shop/admin/ops-admin'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { uuidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

const NOT_FOUND_MESSAGE = 'Član tima nije pronađen.'

function memberId(raw: string): string {
  const parsed = uuidSchema.safeParse(raw)
  if (!parsed.success) throw notFound(NOT_FOUND_MESSAGE)
  return parsed.data
}

export const GET = withErrors(async (_req: Request, { params }: RouteContext) => {
  await requireStaff({ role: 'admin' })
  const member = await getTeamMember(memberId(params.id))
  if (!member) throw notFound(NOT_FOUND_MESSAGE)
  return ok({ member })
})

export const PATCH = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = memberId(params.id)
  const patch = teamUpdateSchema.parse(await readJson(req, 2048))
  const member = await updateTeamMember(staff, id, patch)
  return ok({ member })
})

export const POST = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = memberId(params.id)
  teamActionSchema.parse(await readJson(req, 1024))
  const result = await resetTeamPassword(staff, id)
  return ok(result)
})
