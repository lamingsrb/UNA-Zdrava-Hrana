// Odjava kupca: briše sesiju i kolačić. Bezbedno i kada kupac već nije prijavljen.
import { logoutCustomer } from '@/lib/shop/auth'
import { assertSameOrigin, ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  await logoutCustomer()
  return ok({ loggedOut: true })
})
