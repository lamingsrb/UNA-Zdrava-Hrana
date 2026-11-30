// Jedna porudžbina za UNA Pult i Kontrolnu tablu. [id] = UUID porudžbine ili njen broj (1001).
// GET  -> StaffOrderDetail
// POST -> radnja (staffOrderActionSchema: set_status, item_picked, item_missing, item_weight, courier, note, assign)
//         vraća svež StaffOrderDetail
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { applyStaffAction, findOrderIdByCode, getStaffOrder } from '@/lib/shop/orders'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { staffOrderActionSchema, uuidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

const NOT_FOUND_MESSAGE = 'Porudžbina nije pronađena.'

async function resolveOrderId(raw: string): Promise<string> {
  const value = decodeURIComponent(String(raw || '')).trim()
  if (uuidSchema.safeParse(value).success) return value.toLowerCase()
  if (/^\d{1,9}$/.test(value)) {
    const id = await findOrderIdByCode(Number(value))
    if (id) return id
  }
  throw notFound(NOT_FOUND_MESSAGE)
}

export const GET = withErrors(async (_req: Request, { params }: RouteContext) => {
  await requireStaff()
  const id = await resolveOrderId(params.id)
  const order = await getStaffOrder(id)
  if (!order) throw notFound(NOT_FOUND_MESSAGE)
  return ok(order)
})

export const POST = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff()
  await enforceRateLimit('worker', staff.id, LIMITS.workerMutation)
  const action = staffOrderActionSchema.parse(await readJson(req, 8 * 1024))
  const id = await resolveOrderId(params.id)
  const order = await applyStaffAction(id, action, staff)
  return ok(order)
})
