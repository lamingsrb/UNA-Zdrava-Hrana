// Lista porudžbina za UNA Pult i Kontrolnu tablu (radnica ili vlasnik) + brojevi po statusima.
// ?status=aktivne (podrazumevano: nova, u pripremi, spakovana) | sve | nova | nova,u_pripremi ...
// ?q= ime / broj porudžbine (UNA-1001) / telefon; ?method=kurir|preuzimanje; ?order=oldest|newest
// ?from=, ?to= ISO datum; ?limit= (1–200, podrazumevano 100); ?offset=
import { requireStaff } from '@/lib/shop/auth'
import { ShopError } from '@/lib/shop/errors'
import { intParam, ok, withErrors } from '@/lib/shop/http'
import { ACTIVE_STATUSES, ORDER_STATUSES } from '@/lib/shop/order-status'
import { listStaffOrders } from '@/lib/shop/orders'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function invalid(message: string): ShopError {
  return new ShopError('INVALID_INPUT', 400, message)
}

function parseStatuses(value: string | null): OrderStatus[] | null {
  if (!value || value === 'aktivne') return ACTIVE_STATUSES.slice()
  if (value === 'sve') return null
  const out: OrderStatus[] = []
  const parts = value.split(',')
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim()
    if (!part) continue
    const status = ORDER_STATUSES.filter((s) => s === part)[0]
    if (!status) throw invalid(`Nepoznat status porudžbine: ${part.slice(0, 30)}`)
    if (out.indexOf(status) < 0) out.push(status)
  }
  return out.length ? out : ACTIVE_STATUSES.slice()
}

function parseDate(value: string | null, name: string): string | null {
  if (!value) return null
  const time = Date.parse(value)
  if (isNaN(time)) throw invalid(`Neispravan datum (${name}).`)
  return new Date(time).toISOString()
}

export const GET = withErrors(async (req: Request) => {
  const staff = await requireStaff()
  const params = new URL(req.url).searchParams

  const methodParam = params.get('method')
  let deliveryMethod: DeliveryMethod | null = null
  if (methodParam === 'kurir' || methodParam === 'preuzimanje') deliveryMethod = methodParam
  else if (methodParam) throw invalid('Neispravan način isporuke.')

  const orderParam = params.get('order')
  if (orderParam && orderParam !== 'oldest' && orderParam !== 'newest') throw invalid('Neispravan redosled.')

  const limitParam = params.get('limit')
  const offsetParam = params.get('offset')
  const limit = intParam(limitParam, 1, 200)
  const offset = intParam(offsetParam, 0, 1000000)
  if (limitParam && limit === null) throw invalid('Neispravan limit.')
  if (offsetParam && offset === null) throw invalid('Neispravan offset.')

  const { orders, counts } = await listStaffOrders({
    statuses: parseStatuses(params.get('status')),
    q: params.get('q'),
    deliveryMethod,
    createdFrom: parseDate(params.get('from'), 'from'),
    createdTo: parseDate(params.get('to'), 'to'),
    // radnici je dovoljno poslednjih mesec dana; cela istorija kupaca je samo za vlasnika
    finishedWithinDays: staff.role === 'admin' ? null : 30,
    order: orderParam === 'newest' ? 'newest' : 'oldest',
    limit: limit === null ? 100 : limit,
    offset: offset === null ? 0 : offset,
  })
  return ok({ orders, counts, serverTime: new Date().toISOString() })
})
