// Kategorije kataloga — samo vlasnik (admin).
// GET  -> AdminCategoryListResult { categories (po redosledu, sa brojem svih i aktivnih proizvoda), uncategorized }
// POST CategoryPayload -> CategoryMutationResult (201); adresa (slug) se pravi automatski iz naziva
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import {
  categoryCreateSchema,
  countUncategorizedProducts,
  createCategory,
  listAdminCategories,
} from '@/lib/shop/admin/catalog-admin'
import type { AdminCategoryListResult } from '@/components/admin/katalog/shared'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  const [categories, uncategorized] = await Promise.all([listAdminCategories(), countUncategorizedProducts()])
  const result: AdminCategoryListResult = { categories, uncategorized }
  return ok(result)
})

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = categoryCreateSchema.parse(await readJson(req, 8 * 1024))
  return ok(await createCategory(staff, input), 201)
})
