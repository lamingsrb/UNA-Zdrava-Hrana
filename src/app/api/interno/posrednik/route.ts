// Unutrašnja ruta za posrednika (posrednik/posrednik.py). Spolja se ne vidi: zahtev koji je došao kroz
// Cloudflare tunel nosi cf-ray i odbija se, a unutrašnji mora da ima zajedničku tajnu BRIDGE_SECRET.
import { z } from 'zod'
import {
  addressesToCheck,
  claimShipment,
  confirmSubmit,
  dailyCleanup,
  finishShipment,
  heartbeat,
  noticeResult,
  pendingNotices,
  raiseStuckNotices,
  saveAddressCheck,
  saveMovements,
  shipmentsToTrack,
} from '@/lib/shop/bridge'
import { revalidateCatalog } from '@/lib/shop/catalog'
import { safeEqual, sha256Hex } from '@/lib/shop/crypto'
import { notFound, ok, withErrors } from '@/lib/shop/http'
import type { PostLabel } from '@/lib/shop/shipping'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const text = (max: number) => z.string().max(max)
const party = z
  .object({ name: text(80), phone: text(30), contact: text(80), street: text(200), city: text(80), office: text(80), pak: text(10) })
  .strict()
const label: z.ZodType<PostLabel> = z
  .object({
    number: z.string().regex(/^[A-Z]{2}\d{9}RS$/),
    reference: text(40),
    service: text(80),
    sender: party,
    recipient: party,
    services: z.array(text(10)).max(10),
    weightGrams: z.number().int().positive(),
    valuePara: z.number().int().nonnegative(),
    codPara: z.number().int().nonnegative(),
    account: text(30),
    paymentCode: text(5),
    model: text(5),
    paymentReference: text(40),
    content: text(120),
    payer: z.enum(['POF', 'POG', 'PRG']),
    postagePara: z.number().int().nonnegative(),
    note: text(200),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict()

const nullableText = (max: number) => text(max).nullable()

const bodySchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('heartbeat'),
      states: z
        .array(
          z
            .object({
              name: z.enum(['posta', 'obavestenja', 'posrednik']),
              state: z.enum(['nije_povezano', 'povezano', 'greska']),
              message: nullableText(300),
            })
            .strict(),
        )
        .max(3),
    })
    .strict(),
  z.object({ action: z.literal('work'), post: z.boolean(), telegram: z.boolean() }).strict(),
  z.object({ action: z.literal('submit'), id: z.string().uuid() }).strict(),
  z
    .object({
      action: z.literal('shipment'),
      id: z.string().uuid(),
      outcome: z.enum(['saved', 'failed', 'review']),
      tracking: z.string().regex(/^[A-Z]{2}\d{9}RS$/).nullable(),
      manifest: nullableText(40),
      label: label.nullable(),
      code: nullableText(20),
      message: nullableText(300),
    })
    .strict(),
  z
    .object({
      action: z.literal('movements'),
      numbers: z.array(text(20)).max(100),
      movements: z
        .array(
          z
            .object({
              number: text(20),
              code: z.string().regex(/^[A-Z]{2}$/),
              detail: z.string().regex(/^[A-Z]{2}$/).nullable(),
              place: nullableText(80),
              at: z.string().datetime({ offset: true }),
              final: z.boolean(),
              returned: z.boolean(),
            })
            .strict(),
        )
        .max(600),
    })
    .strict(),
  z
    .object({
      action: z.literal('address'),
      orderId: z.string().uuid(),
      ok: z.boolean().nullable(),
      message: nullableText(300),
      resolved: z.record(z.union([text(120), z.number()])).nullable(),
    })
    .strict(),
  z
    .object({
      action: z.literal('notice'),
      id: z.number().int().positive(),
      sent: z.boolean(),
      error: nullableText(300),
      delivered: z.array(z.string().uuid()).max(40),
      gone: z.array(z.string().uuid()).max(40),
      failed: z.array(z.string().uuid()).max(40),
    })
    .strict(),
  z.object({ action: z.literal('cleanup') }).strict(),
  z.object({ action: z.literal('refresh_catalog') }).strict(),
])

function authorized(req: Request): boolean {
  const secret = process.env.BRIDGE_SECRET || ''
  if (secret.length < 32) return false
  if (req.headers.get('cf-ray') || req.headers.get('cf-connecting-ip')) return false
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  return safeEqual(sha256Hex(given), sha256Hex(secret))
}

export const POST = withErrors(async (req: Request) => {
  if (!authorized(req)) throw notFound()
  const raw = await req.text()
  if (raw.length > 256 * 1024) throw notFound()
  const body = bodySchema.parse(JSON.parse(raw) as unknown)

  switch (body.action) {
    case 'heartbeat':
      await heartbeat(body.states)
      return ok({})
    case 'work': {
      await raiseStuckNotices()
      const shipment = body.post ? await claimShipment() : null
      return ok({
        shipment,
        addresses: body.post ? await addressesToCheck() : [],
        track: body.post ? await shipmentsToTrack() : [],
        notices: await pendingNotices(body.telegram),
      })
    }
    case 'submit':
      return ok({ go: await confirmSubmit(body.id) })
    case 'shipment':
      await finishShipment({
        id: body.id,
        outcome: body.outcome,
        tracking: body.tracking,
        manifest: body.manifest,
        label: body.label,
        code: body.code,
        message: body.message,
      })
      return ok({})
    case 'movements':
      await saveMovements(body.numbers, body.movements)
      return ok({})
    case 'address':
      await saveAddressCheck({ orderId: body.orderId, ok: body.ok, message: body.message, resolved: body.resolved })
      return ok({})
    case 'notice':
      await noticeResult({ id: body.id, sent: body.sent, error: body.error, delivered: body.delivered, gone: body.gone, failed: body.failed })
      return ok({})
    case 'cleanup':
      await dailyCleanup()
      return ok({})
    case 'refresh_catalog':
      revalidateCatalog()
      return ok({})
  }
})
