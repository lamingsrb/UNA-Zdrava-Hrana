// Registracija kupca. Posle uspeha kupac je odmah prijavljen (kolačić postavlja registerCustomer).
import { registerCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { customerRegisterSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const meta = clientMeta(req)
  // broji i neispravne zahteve (botovi); registerCustomer dodatno ograničava uspele pokušaje
  await enforceRateLimit('register', meta.ipHash, LIMITS.register)
  const input = customerRegisterSchema.parse(await readJson(req, 8 * 1024))
  const customer = await registerCustomer(
    {
      email: input.email,
      password: input.password,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone ?? null,
    },
    meta,
  )
  return ok({ customer }, 201)
})
