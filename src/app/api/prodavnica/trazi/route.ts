// „Javite mi kad stigne": kontakt kupca za artikal kog trenutno nema. Vlasnik i radnice ga vide u
// Kontrolnoj tabli i javljaju se ručno.
import { z } from 'zod'
import { getSql } from '@/lib/shop/db'
import { assertSameOrigin, clientMeta, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { emailSchema, normalizePhone } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z
  .object({
    productId: z.number().int().positive(),
    contact: z
      .string()
      .max(120)
      .transform((v, ctx) => {
        const value = v.trim()
        const phone = normalizePhone(value)
        if (phone) return phone
        const email = emailSchema.safeParse(value)
        if (email.success) return email.data
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Upišite broj telefona ili e-mail adresu.' })
        return z.NEVER
      }),
  })
  .strict()

export const POST = withErrors(async (req: Request) => {
  assertSameOrigin(req)
  await enforceRateLimit('trazi', clientMeta(req).ipHash, LIMITS.request)
  const input = schema.parse(await readJson(req, 2 * 1024))
  const rows = await getSql()<{ id: number }[]>`
    insert into shop.product_requests (product_id, contact)
    select p.id, ${input.contact} from shop.products p
    where p.id = ${input.productId} and p.active
      and not exists (
        select 1 from shop.product_requests r where r.product_id = p.id and r.contact = ${input.contact} and r.handled_at is null
      )
    returning id
  `
  if (!rows[0]) {
    const known = await getSql()<{ id: number }[]>`select id from shop.products where id = ${input.productId} and active`
    if (!known[0]) throw notFound('Artikal nije pronađen.')
  }
  return ok({}, 201)
})
