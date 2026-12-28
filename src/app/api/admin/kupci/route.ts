// Kontrolna tabla, svi kupci: nalozi i oni koji poručuju bez naloga (samo vlasnik).
// GET ?q= ime / e-pošta / telefon; ?strana= (od 1). Strana ima 25 kupaca.
import { listAdminCustomers } from '@/lib/shop/admin/ops-admin'
import { requireStaff } from '@/lib/shop/auth'
import { ShopError } from '@/lib/shop/errors'
import { intParam, ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 25

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const params = new URL(req.url).searchParams
  const q = (params.get('q') || '').slice(0, 100)
  const pageParam = params.get('strana')
  const page = intParam(pageParam, 1, 10000)
  if (pageParam && page === null) throw new ShopError('INVALID_INPUT', 400, 'Neispravan broj strane.')
  const result = await listAdminCustomers({ q, page: page === null ? 1 : page, pageSize: PAGE_SIZE })
  return ok(result)
})
