// Kontrolna tabla — dnevnik izmena (ko je šta menjao). Samo vlasnik.
// GET ?entity=product|category|order|staff|customer|settings|import (prazno = sve); ?strana= (od 1). 30 po strani.
import { isAuditEntity } from '@/components/admin/ops/labels'
import { listAuditLog } from '@/lib/shop/audit'
import { requireStaff } from '@/lib/shop/auth'
import { ShopError } from '@/lib/shop/errors'
import { intParam, ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 30

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const params = new URL(req.url).searchParams
  const entityParam = params.get('entity')
  if (entityParam && !isAuditEntity(entityParam)) {
    throw new ShopError('INVALID_INPUT', 400, 'Nepoznata vrsta izmene.')
  }
  const pageParam = params.get('strana')
  const page = intParam(pageParam, 1, 100000)
  if (pageParam && page === null) throw new ShopError('INVALID_INPUT', 400, 'Neispravan broj strane.')
  const result = await listAuditLog({
    page: page === null ? 1 : page,
    pageSize: PAGE_SIZE,
    entity: entityParam || null,
  })
  return ok(result)
})
