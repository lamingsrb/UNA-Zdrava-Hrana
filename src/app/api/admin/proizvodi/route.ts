// Katalog Kontrolne table — samo vlasnik (admin).
// GET  ?q=&kategorija=<id>|bez&status=sve|aktivni|neaktivni&foto=sve|sa|bez&istaknuto=1&sort=&strana=&velicina=
//      -> AdminProductListResult (stavke strane, ukupno, brojevi po filterima, pregled kataloga)
// POST ProductPayload (prazan slug = automatski iz naziva) -> AdminProduct (201)
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { createProduct, listAdminProducts, productCreateSchema } from '@/lib/shop/admin/catalog-admin'
import { parseAdminProductQuery } from '@/components/admin/katalog/shared'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const url = new URL(req.url)
  const query = parseAdminProductQuery((key) => url.searchParams.get(key))
  return ok(await listAdminProducts(query))
})

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = productCreateSchema.parse(await readJson(req, 32 * 1024))
  const product = await createProduct(staff, input)
  return ok(product, 201)
})
