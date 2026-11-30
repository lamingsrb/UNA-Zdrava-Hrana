// Porudžbine prijavljenog kupca (najnovije prve), sa tokenom za link praćenja.
import { requireCustomer } from '@/lib/shop/auth'
import { ok, withErrors } from '@/lib/shop/http'
import { listCustomerOrders } from '@/lib/shop/orders'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = withErrors(async () => {
  const customer = await requireCustomer()
  const orders = await listCustomerOrders(customer.id)
  return ok({ orders })
})
