// Odjava osoblja — briše sesiju i kolačić.
import { logoutStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  await logoutStaff()
  return ok({ loggedOut: true })
})
