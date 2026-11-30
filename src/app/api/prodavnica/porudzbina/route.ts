// Nova porudžbina iz kase (gost ili prijavljen kupac).
// Idempotentno po idempotencyKey: ponovljen isti zahtev vraća istu porudžbinu (200), nova je 201.
import { getCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { createOrder, findRepeatedOrder } from '@/lib/shop/orders'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { orderInputSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const meta = clientMeta(req)
  const input = orderInputSchema.parse(await readJson(req, 24 * 1024))
  // ponovljen isti zahtev (npr. posle prekida veze) vraća postojeću porudžbinu i ne troši kvotu
  const repeated = await findRepeatedOrder(input)
  if (repeated) {
    return ok(
      {
        code: repeated.code,
        token: repeated.token,
        total: repeated.total,
        status: repeated.status,
        idempotent: true,
        linked: false,
      },
      200,
    )
  }
  await enforceRateLimit('order', meta.ipHash, LIMITS.order)
  const customer = await getCustomer()
  const result = await createOrder(input, { customerId: customer ? customer.id : null, ipHash: meta.ipHash })
  return ok(
    {
      code: result.code,
      token: result.token,
      total: result.total,
      status: result.status,
      idempotent: result.idempotent,
      // vezana za prijavljeni nalog: kasa otvara praćenje bez tokena (kolačić sa tokenom se ne pravi)
      linked: Boolean(customer) && !result.idempotent,
    },
    result.idempotent ? 200 : 201,
  )
})
