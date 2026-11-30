// Obračun korpe (fioka korpe, stranica korpe, kasa): sveže cene, dostava, minimum i problemi po stavci.
// Ništa ne upisuje; konačnu proveru radi POST /api/prodavnica/porudzbina.
import { cartQuoteInputSchema, quoteCart } from '@/lib/shop/cart-quote'
import { assertSameOrigin, clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const meta = clientMeta(req)
  await enforceRateLimit('quote', meta.ipHash, LIMITS.search)
  const input = cartQuoteInputSchema.parse(await readJson(req, 16 * 1024))
  const quote = await quoteCart(input)
  return ok(quote)
})
