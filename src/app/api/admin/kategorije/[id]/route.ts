// Jedna kategorija — samo vlasnik (admin).
// PATCH { name?, description?, icon?, tone?, active?, move?: 'up' | 'down' } -> CategoryMutationResult
//       (pomeranje menja mesto sa susednom kategorijom u jednoj transakciji)
// DELETE -> CategoryMutationResult; dozvoljeno samo za praznu kategoriju (inače 409 { productCount })
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, intParam, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { categoryPatchSchema, deleteCategory, updateCategory } from '@/lib/shop/admin/catalog-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

function categoryId(raw: string): number {
  const id = intParam(raw, 1, 2147483647)
  if (id === null) throw notFound('Kategorija nije pronađena.')
  return id
}

export const PATCH = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = categoryId(params.id)
  const patch = categoryPatchSchema.parse(await readJson(req, 8 * 1024))
  return ok(await updateCategory(staff, id, patch))
})

export const DELETE = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  return ok(await deleteCategory(staff, categoryId(params.id)))
})
