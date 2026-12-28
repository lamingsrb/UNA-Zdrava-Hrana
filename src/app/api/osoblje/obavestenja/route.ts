// Obaveštenja na uređaj prijavljenog osoblja: javni ključ, prijava i odjava uređaja.
import { z } from 'zod'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, ok, readJson, withErrors } from '@/lib/shop/http'
import { countPushDevices, isPushSubscribed, pushPublicKey, subscribePush, unsubscribePush } from '@/lib/shop/push'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const endpoint = z.string().url().max(1000)

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('stanje'), endpoint: endpoint.nullable() }).strict(),
  z
    .object({
      action: z.literal('ukljuci'),
      endpoint,
      p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
      auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
      device: z.string().trim().max(80).nullable(),
    })
    .strict(),
  z.object({ action: z.literal('iskljuci'), endpoint }).strict(),
])

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  const body = bodySchema.parse(await readJson(req, 4 * 1024))
  if (body.action === 'stanje') {
    return ok({
      publicKey: pushPublicKey(),
      subscribed: body.endpoint ? await isPushSubscribed(body.endpoint) : false,
      devices: await countPushDevices(),
    })
  }
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  if (body.action === 'ukljuci') {
    await subscribePush({ endpoint: body.endpoint, p256dh: body.p256dh, auth: body.auth, device: body.device }, staff)
  } else {
    await unsubscribePush(body.endpoint)
  }
  return ok({ subscribed: body.action === 'ukljuci', devices: await countPushDevices() })
})
