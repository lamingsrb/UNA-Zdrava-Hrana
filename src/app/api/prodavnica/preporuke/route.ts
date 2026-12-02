import { z } from 'zod'
import { getCartAddOns } from '@/lib/shop/catalog'
import { clientMeta, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const inputSchema = z.object({
  ids: z.array(z.number().int().min(1).max(2147483647)).min(1).max(50),
  courier: z.boolean(),
}).strict()

export const POST = withErrors(async (request: Request) => {
  const input = inputSchema.parse(await readJson(request, 2048))
  await enforceRateLimit('recommendations', clientMeta(request).ipHash, LIMITS.search)
  return ok(await getCartAddOns(Array.from(new Set(input.ids)), input.courier))
})
