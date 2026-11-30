// GET /api/admin/statistika?period=7d|30d|90d|12m — sve za Pregled Kontrolne table u jednom odgovoru.
// Samo vlasnik (role admin). Samo čitanje; bez ličnih podataka kupaca osim imena i inicijala u
// poslednjim porudžbinama. Granice perioda su po beogradskom vremenu.
import { requireStaff } from '@/lib/shop/auth'
import { getAdminStats, parseStatsPeriod } from '@/lib/shop/admin/stats'
import { ShopError } from '@/lib/shop/errors'
import { ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const period = parseStatsPeriod(new URL(req.url).searchParams.get('period'))
  if (!period) throw new ShopError('INVALID_INPUT', 400, 'Neispravan period. Dozvoljeno: 7d, 30d, 90d ili 12m.')
  return ok(await getAdminStats(period))
})
