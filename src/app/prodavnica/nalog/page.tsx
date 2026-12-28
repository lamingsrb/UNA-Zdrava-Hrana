// Nalog kupca: porudžbine, podaci za dostavu, promena lozinke i odjava. Na telefonu su to dve kartice
// (?deo=podaci), na širokom ekranu stoje jedna pored druge. Bez prijave vodi na prijavu sa povratkom ovde.
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AccountOrders } from '@/components/shop/account/AccountOrders'
import { LogoutButton } from '@/components/shop/account/LogoutButton'
import { PasswordForm } from '@/components/shop/account/PasswordForm'
import { ProfileForm } from '@/components/shop/account/ProfileForm'
import { LOGIN_URL } from '@/components/shop/account/next-path'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { getCustomer } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import { listCustomerOrders, type CustomerOrderSummary } from '@/lib/shop/orders'
import type { CustomerUser } from '@/lib/shop/types'
import { ACCOUNT_URL } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Moj nalog',
  description: 'Porudžbine, podaci za dostavu i podešavanja naloga u UNA prodavnici zdrave hrane.',
  robots: { index: false, follow: false },
}

const CARD = 'min-w-0 rounded-[24px] bg-white p-4 ring-1 ring-forest-900/[0.06] sm:p-6'

function Unavailable() {
  return (
    <div className="container-shop py-8">
      <ShopUnavailable
        title="Nalog je trenutno nedostupan"
        message="Ne možemo da učitamo vaš nalog u ovom trenutku. Pokušajte ponovo za nekoliko minuta."
        retryHref={ACCOUNT_URL}
      />
    </div>
  )
}

export default async function AccountPage({ searchParams }: { searchParams: { [key: string]: string | string[] | undefined } }) {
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

  if (customer.passwordTemp) {
    return (
      <div className="container-shop max-w-xl pb-8 pt-4 lg:pb-16 lg:pt-10">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-display text-[28px] font-semibold leading-tight text-forest-900 sm:text-4xl">Izaberite svoju lozinku</h1>
          <LogoutButton className="flex-none" />
        </div>
        <p className="mt-2 font-sans text-[15px] leading-relaxed text-forest-900/75">
          Lozinka koju ste dobili od nas je privremena. Posle promene vidite svoje porudžbine i podatke za dostavu.
        </p>
        <section aria-label="Lozinka" className={`mt-4 ${CARD}`}>
          <PasswordForm email={customer.email} temporary />
        </section>
      </div>
    )
  }

  const details = searchParams.deo === 'podaci'
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      scroll={false}
      aria-current={on ? 'page' : undefined}
      className={`flex min-h-[44px] items-center justify-center rounded-full font-sans text-[15px] font-bold transition-colors ${on ? 'bg-white text-forest-900 shadow-soft' : 'text-forest-900/65'}`}
    >
      {label}
    </Link>
  )

  return (
    <div className="container-shop pb-8 pt-4 lg:pb-16 lg:pt-10">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[28px] font-semibold leading-tight text-forest-900 sm:text-4xl">Zdravo, {customer.firstName}!</h1>
          <p className="truncate font-sans text-sm text-forest-900/65">{customer.email}</p>
        </div>
        <LogoutButton className="flex-none" />
      </header>

      <nav aria-label="Delovi naloga" className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-forest-900/[0.06] p-1 lg:hidden">
        {tab(ACCOUNT_URL, orders.length ? `Porudžbine (${orders.length})` : 'Porudžbine', !details)}
        {tab(`${ACCOUNT_URL}?deo=podaci`, 'Moji podaci', details)}
      </nav>

      <div className="mt-4 grid gap-4 lg:mt-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-6">
        <div className={details ? 'hidden lg:block' : ''}>
          <AccountOrders orders={orders} />
        </div>
        <div className={`min-w-0 space-y-3 ${details ? '' : 'hidden lg:block'}`}>
          <section aria-labelledby="profile-title" className={CARD}>
            <h2 id="profile-title" className="mb-3 font-display text-xl font-semibold text-forest-900 sm:text-2xl">
              Podaci za dostavu
            </h2>
            <ProfileForm customer={customer} />
          </section>
          <section aria-label="Lozinka" className={CARD}>
            <PasswordForm email={customer.email} />
          </section>
        </div>
      </div>
    </div>
  )
}
