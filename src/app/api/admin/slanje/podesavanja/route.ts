// Podešavanja slanja (vlasnik). Korisničko ime i lozinka za Poštu se ovde ne upisuju: oni su samo kod posrednika.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { updateShippingSettings } from '@/lib/shop/shipping'
import { shippingSettingsSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const PATCH = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  return ok(await updateShippingSettings(shippingSettingsSchema.parse(await readJson(req, 8 * 1024)), staff))
})
