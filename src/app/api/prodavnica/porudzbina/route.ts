// Nova porudžbina iz kase (gost ili prijavljen kupac).
// Idempotentno po idempotencyKey: ponovljen isti zahtev vraća istu porudžbinu (200), nova je 201.
import { getCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { createOrder, findRepeatedOrder } from '@/lib/shop/orders'
import { ERROR_MESSAGES, ShopError } from '@/lib/shop/errors'
import { consumeQuota, enforceRateLimit, LIMITS, quotaExhausted } from '@/lib/shop/rate-limit'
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
  await enforceRateLimit('order-try', meta.ipHash, LIMITS.orderAttempt)
  const phone = input.customer.phone
  if ((await quotaExhausted('order', meta.ipHash, LIMITS.order)) || (await quotaExhausted('order-phone', phone, LIMITS.orderPhone))) {
    throw new ShopError('RATE_LIMITED', 429, ERROR_MESSAGES.RATE_LIMITED)
  }
  const customer = await getCustomer()
  const result = await createOrder(input, { customerId: customer ? customer.id : null, ipHash: meta.ipHash })
  // broje se samo napravljene porudžbine: odbijena zbog promene cene ili nestašice ne troši kvotu
  if (!result.idempotent) {
    await consumeQuota('order', meta.ipHash, LIMITS.order)
    await consumeQuota('order-phone', phone, LIMITS.orderPhone)
  }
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
