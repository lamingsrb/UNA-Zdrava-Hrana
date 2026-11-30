// Masovne izmene izabranih proizvoda — samo vlasnik (admin).
// POST { action: 'activate' | 'deactivate' | 'feature' | 'unfeature', ids }
//      { action: 'category', ids, categoryId: number | null }
//      { action: 'stock', ids, stockStatus }
//   -> BulkResult { updated, ids } (menjaju se samo proizvodi kojima se vrednost zaista razlikuje)
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { bulkSchema, bulkUpdateProducts } from '@/lib/shop/admin/catalog-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = bulkSchema.parse(await readJson(req, 16 * 1024))
  return ok(await bulkUpdateProducts(staff, input))
})
