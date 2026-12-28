// Katalog dobavljača — samo vlasnik (admin).
// GET  ?brend=… -> Excel spisak artikala kojima nedostaju podaci (dobavljač ga popunjava i vraća)
// POST { action: 'poklopi', eans } -> { matches: CatalogMatch[] }
//      { action: 'upisi', source, overwrite, items } -> { updated }
import { applyCatalog, catalogImportSchema, matchCatalog, supplierList } from '@/lib/shop/admin/catalog-import'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { slugify } from '@/lib/shop/search'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const brand = (new URL(req.url).searchParams.get('brend') || '').trim().slice(0, 80) || null
  const file = await supplierList(brand)
  return new Response(file as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="una-artikli${brand ? `-${slugify(brand)}` : ''}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  })
})

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  const input = catalogImportSchema.parse(await readJson(req, 1024 * 1024))
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  if (input.action === 'poklopi') return ok({ matches: await matchCatalog(input.eans) })
  return ok(await applyCatalog(staff, input))
})
