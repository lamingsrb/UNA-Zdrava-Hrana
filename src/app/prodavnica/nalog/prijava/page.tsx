// Prijava kupca. ?next= se prihvata samo ako vodi unutar /prodavnica (next-path.ts); već prijavljen
// kupac ide pravo na odredište.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/shop/account/AuthShell'
import { LoginForm } from '@/components/shop/account/LoginForm'
import { LOGIN_URL, REGISTER_URL, afterAuthPath, authLink, safeShopNext } from '@/components/shop/account/next-path'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { getCustomer } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { CustomerUser } from '@/lib/shop/types'
import { CHECKOUT_URL } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Prijava',
  description: 'Prijavite se na nalog u UNA prodavnici zdrave hrane i pratite svoje porudžbine.',
  robots: { index: false, follow: false },
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  if (!isShopConfigured()) {
    return (
      <div className="container-custom py-8 sm:py-12">
        <ShopUnavailable
          title="Prijava je trenutno nedostupna"
          message="Prijava na nalog trenutno ne radi. Pokušajte ponovo za nekoliko minuta — poručivanje je moguće i bez naloga kada prodavnica ponovo proradi."
          retryHref={LOGIN_URL}
        />
      </div>
    )
  }

  const next = safeShopNext(searchParams.next)
  const redirectTo = afterAuthPath(searchParams.next)

  let customer: CustomerUser | null = null
  try {
    customer = await getCustomer()
  } catch {
    // baza trenutno ne odgovara — prikazujemo formu, a greška prijave biće jasno objašnjena
    customer = null
  }
  if (customer) redirect(redirectTo)

  const fromCheckout = next !== null && next.indexOf(CHECKOUT_URL) === 0

  return (
    <AuthShell
      eyebrow="Moj nalog"
      title="Prijavite se"
      description={
        fromCheckout
          ? 'Posle prijave vraćamo vas u kasu, sa već upisanim podacima za dostavu.'
          : 'Pratite svoje porudžbine i poručujte brže, sa već upisanim podacima za dostavu.'
      }
    >
      <LoginForm redirectTo={redirectTo} registerHref={authLink(REGISTER_URL, next)} />
    </AuthShell>
  )
}
