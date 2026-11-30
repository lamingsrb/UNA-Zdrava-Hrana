// Promena sopstvene lozinke (radi i dok je obavezna promena posle privremene lozinke).
import { changeStaffPassword, requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { passwordChangeSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ allowPasswordChange: true })
  const input = passwordChangeSchema.parse(await readJson(req, 4 * 1024))
  const updated = await changeStaffPassword(staff, input.currentPassword, input.newPassword, clientMeta(req))
  return ok({ staff: updated })
})
