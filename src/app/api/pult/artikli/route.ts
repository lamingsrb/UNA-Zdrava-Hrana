// Artikli za zamenu, dopunu i telefonsku porudžbinu: ?q= (naziv, šifra, barkod) ili ?slicno=<id artikla>.
import { requireStaff } from '@/lib/shop/auth'
import { intParam, ok, withErrors } from '@/lib/shop/http'
import { searchStaffProducts, similarStaffProducts } from '@/lib/shop/staff-lookup'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async (req: Request) => {
  await requireStaff()
  const params = new URL(req.url).searchParams
  const similarTo = intParam(params.get('slicno'), 1, 2147483647)
  if (similarTo !== null) return ok(await similarStaffProducts(similarTo))
  return ok(await searchStaffProducts((params.get('q') || '').slice(0, 80)))
})
