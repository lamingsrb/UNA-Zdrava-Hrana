// Prijava kupca e-mailom i lozinkom. Ograničenja pokušaja su u loginCustomer (po IP-u i po nalogu).
import { loginCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { customerLoginSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const meta = clientMeta(req)
  const input = customerLoginSchema.parse(await readJson(req, 4 * 1024))
  const customer = await loginCustomer(input.email, input.password, meta)
  return ok({ customer })
})
