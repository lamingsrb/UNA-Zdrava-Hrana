// Nalog kupca: porudžbine, podaci za dostavu, promena lozinke i odjava. Bez prijave vodi na prijavu
// sa povratkom ovde.
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CalendarDays, Clock, ShoppingBag } from 'lucide-react'
import { AccountOrders } from '@/components/shop/account/AccountOrders'
import { LogoutButton } from '@/components/shop/account/LogoutButton'
import { PasswordForm } from '@/components/shop/account/PasswordForm'
import { ProfileForm } from '@/components/shop/account/ProfileForm'
import { LOGIN_URL } from '@/components/shop/account/next-path'
import { isOrderOpen } from '@/components/shop/checkout/checkout-helpers'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { getCustomer } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import { formatDate, plural } from '@/lib/shop/format'
import { listCustomerOrders, type CustomerOrderSummary } from '@/lib/shop/orders'
import type { CustomerUser } from '@/lib/shop/types'
import { ACCOUNT_URL, SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Moj nalog',
  description: 'Porudžbine, podaci za dostavu i podešavanja naloga u UNA prodavnici zdrave hrane.',
  robots: { index: false, follow: false },
}

const CARD = 'min-w-0 rounded-3xl border border-cream-200 bg-paper p-5 shadow-soft sm:p-7'

function Unavailable() {
  return (
    <div className="container-custom py-8 sm:py-12">
      <ShopUnavailable
        title="Nalog je trenutno nedostupan"
        message="Ne možemo da učitamo vaš nalog u ovom trenutku. Pokušajte ponovo za nekoliko minuta."
        retryHref={ACCOUNT_URL}
      />
    </div>
  )
}

function latestOrderDate(orders: CustomerOrderSummary[]): string | null {
  let best: string | null = null
  let bestMs = -Infinity
  for (let i = 0; i < orders.length; i += 1) {
    const ms = Date.parse(orders[i].createdAt)
    if (!isNaN(ms) && ms > bestMs) {
      bestMs = ms
      best = orders[i].createdAt
    }
  }
  return best
}

export default async function AccountPage() {
  if (!isShopConfigured()) return <Unavailable />

  let customer: CustomerUser | null = null
  let orders: CustomerOrderSummary[] = []
  try {
    customer = await getCustomer()
    if (customer) orders = await listCustomerOrders(customer.id)
  } catch (err) {
    console.error('[prodavnica/nalog] nalog nije učitan:', err instanceof Error ? err.name : 'nepoznata greška')
    return <Unavailable />
  }
  if (!customer) redirect(`${LOGIN_URL}?next=${ACCOUNT_URL}`)

  const activeCount = orders.filter((order) => isOrderOpen(order.status)).length
  const latest = latestOrderDate(orders)

  return (
    <div className="container-custom py-8 sm:py-12">
      <header className="relative overflow-hidden rounded-[2rem] bg-forest-900 px-5 py-8 text-cream-50 shadow-soft sm:px-10 sm:py-10">
        <span aria-hidden="true" className="glow-blob -right-24 -top-28 h-72 w-72 bg-leaf-500/25" />
        <span aria-hidden="true" className="glow-blob -bottom-32 left-1/3 h-64 w-64 bg-honey-400/15" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="eyebrow text-xs text-honey-300">
              <span className="eyebrow-dot" aria-hidden="true" />
              Moj nalog
            </p>
            <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Zdravo, {customer.firstName}!
            </h1>
            <p className="mt-2 break-all font-sans text-sm text-cream-100/70">Prijavljeni ste kao {customer.email}</p>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <Link href={SHOP_BASE} className="btn-honey min-h-[44px]">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Nastavite kupovinu
            </Link>
            <LogoutButton />
          </div>
        </div>

        <dl className="relative mt-7 grid gap-3 sm:grid-cols-2 md:max-w-xl">
          <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3 ring-1 ring-white/10">
            <Clock className="h-5 w-5 flex-none text-honey-300" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="font-sans text-xs uppercase tracking-wide text-cream-100/60">U toku</dt>
              <dd className="font-sans text-base font-semibold">
                {activeCount > 0
                  ? `${activeCount} ${plural(activeCount, 'porudžbina', 'porudžbine', 'porudžbina')}`
                  : 'Nema otvorenih'}
              </dd>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3 ring-1 ring-white/10">
            <CalendarDays className="h-5 w-5 flex-none text-honey-300" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="font-sans text-xs uppercase tracking-wide text-cream-100/60">Poslednja porudžbina</dt>
              <dd className="font-sans text-base font-semibold">{latest ? formatDate(latest) : 'Još nema'}</dd>
            </div>
          </div>
        </dl>
      </header>

      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-8">
        <AccountOrders orders={orders} />

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="profile-title" className={CARD}>
            <h2 id="profile-title" className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
              Podaci za dostavu
            </h2>
            <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink/60">
              Upisujemo ih u kasu umesto vas. Pre slanja porudžbine uvek ih možete izmeniti.
            </p>
            <div className="mt-5">
              <ProfileForm customer={customer} />
            </div>
          </section>

          <section aria-labelledby="security-title" className={CARD}>
            <h2 id="security-title" className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
              Prijava i sigurnost
            </h2>
            <p className="mt-1.5 break-all font-sans text-sm leading-relaxed text-ink/60">
              E-mail za prijavu: <strong className="font-semibold text-forest-900">{customer.email}</strong>
            </p>
            <div className="mt-5">
              <PasswordForm email={customer.email} />
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
