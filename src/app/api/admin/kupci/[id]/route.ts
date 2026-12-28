// Kontrolna tabla — jedan kupac: profil + porudžbine (GET) i radnje nad nalogom (POST).
// POST { action: 'reset_password' | 'deactivate' | 'activate' } → { customer, temporaryPassword }
// Privremena lozinka se vraća samo u ovom odgovoru i nigde se ne čuva u čitljivom obliku.
import { applyCustomerAction, customerActionSchema, getAdminCustomer, parseCustomerRef } from '@/lib/shop/admin/ops-admin'
import { requireStaff } from '@/lib/shop/auth'
import { assertSameOrigin, notFound, ok, readJson, withErrors } from '@/lib/shop/http'
import { enforceRateLimit, LIMITS } from '@/lib/shop/rate-limit'
import { uuidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: { id: string }
}

const NOT_FOUND_MESSAGE = 'Kupac nije pronađen.'

function customerId(raw: string): string {
  const parsed = uuidSchema.safeParse(raw)
  if (!parsed.success) throw notFound(NOT_FOUND_MESSAGE)
  return parsed.data
}

export const GET = withErrors(async (_req: Request, { params }: RouteContext) => {
  await requireStaff({ role: 'admin' })
  const ref = parseCustomerRef(params.id)
  const customer = ref ? await getAdminCustomer(ref) : null
  if (!customer) throw notFound(NOT_FOUND_MESSAGE)
  return ok({ customer })
})

export const POST = withErrors(async (req: Request, { params }: RouteContext) => {
  assertSameOrigin(req)
  const staff = await requireStaff({ role: 'admin' })
  await enforceRateLimit('admin', staff.id, LIMITS.adminMutation)
  const id = customerId(params.id)
  const input = customerActionSchema.parse(await readJson(req, 2048))
  const result = await applyCustomerAction(staff, id, input.action)
  return ok(result)
})
