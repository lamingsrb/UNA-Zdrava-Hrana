// Kontrolna tabla — podešavanja prodavnice (jedan red). Samo vlasnik.
// GET → { settings }. PUT (sva polja forme + expectedUpdatedAt) → { settings }.
// 409 { reason: 'stale' } kada je neko drugi u međuvremenu sačuvao izmene.
import { getAdminSettings, settingsUpdateSchema, updateAdminSettings } from '@/lib/shop/admin/ops-admin'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  const settings = await getAdminSettings()
  return ok({ settings })
})

export const PUT = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = settingsUpdateSchema.parse(await readJson(req, 16 * 1024))
  const settings = await updateAdminSettings(staff, input)
  return ok({ settings })
})
