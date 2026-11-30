// GET /api/prodavnica/proizvodi?q=&kategorija=&sort=&strana=&velicina=
// Javna lista proizvoda (predlozi pretrage u traci izloga i ostali klijenti). Samo čitanje, bez
// kolačića; ograničenje učestalosti po heširanoj IP adresi (opseg "search").
import { cleanSearch, isValidSlug, PAGE_SIZE } from '@/components/shop/storefront/list-params'
import { listProducts, parseSort } from '@/lib/shop/catalog'
import { clientMeta, intParam, ok, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import type { ProductListResult } from '@/lib/shop/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_PAGE = 500
const MAX_PAGE_SIZE = 60
const NO_STORE = { 'Cache-Control': 'no-store' }

export const GET = withErrors(async (req: Request) => {
  await enforceRateLimit('search', clientMeta(req).ipHash, LIMITS.search)

  const params = new URL(req.url).searchParams
  const q = cleanSearch(params.get('q') || '')
  const kategorija = (params.get('kategorija') || '').trim().toLowerCase()
  const sort = parseSort(params.get('sort'))
  const page = intParam(params.get('strana'), 1, MAX_PAGE) ?? 1
  const pageSize = intParam(params.get('velicina'), 1, MAX_PAGE_SIZE) ?? PAGE_SIZE

  // Neispravna oznaka kategorije ne može da postoji u bazi — prazna lista, bez upita.
  if (kategorija && !isValidSlug(kategorija)) {
    const empty: ProductListResult = { items: [], total: 0, page, pageSize, pageCount: 0 }
    return ok(empty, 200, NO_STORE)
  }

  const result = await listProducts({
    q: q || null,
    kategorija: kategorija || null,
    sort,
    page,
    pageSize,
  })
  return ok(result, 200, NO_STORE)
})
