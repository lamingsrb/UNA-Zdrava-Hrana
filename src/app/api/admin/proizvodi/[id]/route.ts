// Jedan proizvod u Kontrolnoj tabli — samo vlasnik (admin).
// GET   -> AdminProduct
// PATCH Partial<ProductPayload> (+ opciono expectedUpdatedAt: odbija izmenu ako je proizvod u međuvremenu
//       menjan, 409 { reason: 'stale' }) -> AdminProduct. Promena cene odmah važi u prodavnici.
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, intParam, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { getAdminProduct, productPatchSchema, updateProduct } from '@/lib/shop/admin/catalog-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

const NOT_FOUND_MESSAGE = 'Proizvod nije pronađen.'

function productId(raw: string): number {
  const id = intParam(raw, 1, 2147483647)
  if (id === null) throw notFound(NOT_FOUND_MESSAGE)
  return id
}

export const GET = withErrors(async (_req: Request, { params }: RouteContext) => {
  await requireStaff({ role: 'admin' })
  const product = await getAdminProduct(productId(params.id))
  if (!product) throw notFound(NOT_FOUND_MESSAGE)
  return ok(product)
})

export const PATCH = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = productId(params.id)
  const patch = productPatchSchema.parse(await readJson(req, 32 * 1024))
  return ok(await updateProduct(staff, id, patch))
})
