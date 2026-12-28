// Šta čeka vlasnika: cene iz kase za proveru i artikli koje kupci traže.
import { z } from 'zod'
import { closeProductRequests, decidePriceReview, getOwnerInbox } from '@/lib/shop/admin/inbox'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.discriminatedUnion('action', [
  z
    .object({ action: z.literal('cena'), productId: z.number().int().positive(), choice: z.enum(['kasa', 'sajt']), posPrice: z.number().positive() })
    .strict(),
  z.object({ action: z.literal('javljeno'), productId: z.number().int().positive() }).strict(),
])

export const GET = withErrors(async () => {
  await requireStaff({ role: 'admin' })
  return ok(await getOwnerInbox())
})

/** Vraća svež spisak, da ekran ne mora ponovo da pita. */
export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const input = schema.parse(await readJson(req, 2 * 1024))
  if (input.action === 'cena') await decidePriceReview(input.productId, input.choice, input.posPrice, staff)
  else await closeProductRequests(input.productId, staff)
  return ok(await getOwnerInbox())
})
