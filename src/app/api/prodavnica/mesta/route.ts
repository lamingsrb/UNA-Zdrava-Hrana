// GET /api/prodavnica/mesta?q=jag -> predlozi mesta sa poštanskim brojem za kasu i Pult.
import { clientMeta, ok, withErrors } from '@/lib/shop/http'
import { suggestPlaces } from '@/lib/shop/places'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await enforceRateLimit('search', clientMeta(req).ipHash, LIMITS.search)
  const q = (new URL(req.url).searchParams.get('q') || '').slice(0, 60)
  return ok(await suggestPlaces(q))
})
