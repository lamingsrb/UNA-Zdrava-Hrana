// Prijava osoblja (vlasnik i radnice) — postavlja httpOnly kolačić una_staff.
import { loginStaff } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { staffLoginSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const input = staffLoginSchema.parse(await readJson(req, 4 * 1024))
  const staff = await loginStaff(input.username, input.password, clientMeta(req))
  return ok({ staff, home: staff.role === 'admin' ? '/admin' : '/pult' })
})
