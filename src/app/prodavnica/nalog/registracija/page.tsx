// Otvaranje naloga kupca. ?next= se prihvata samo ako vodi unutar /prodavnica (next-path.ts); već
// prijavljen kupac ide pravo na odredište.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/shop/account/AuthShell'
import { RegisterForm } from '@/components/shop/account/RegisterForm'
import { LOGIN_URL, REGISTER_URL, afterAuthPath, authLink, safeShopNext } from '@/components/shop/account/next-path'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { getCustomer } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { CustomerUser } from '@/lib/shop/types'
import { CHECKOUT_URL } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Novi nalog',
  description: 'Napravite nalog u UNA prodavnici zdrave hrane: sačuvani podaci za dostavu i sve porudžbine na jednom mestu.',
  robots: { index: false, follow: false },
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  if (!isShopConfigured()) {
    return (
      <div className="container-custom py-8 sm:py-12">
        <ShopUnavailable
          title="Otvaranje naloga je trenutno nedostupno"
          message="Nalog trenutno ne može da se napravi. Pokušajte ponovo za nekoliko minuta."
          retryHref={REGISTER_URL}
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
    // baza trenutno ne odgovara — prikazujemo formu, a greška slanja biće jasno objašnjena
    customer = null
  }
  if (customer) redirect(redirectTo)

  const fromCheckout = next !== null && next.indexOf(CHECKOUT_URL) === 0

  return (
    <AuthShell
      eyebrow="Moj nalog"
      title="Napravite nalog"
      description={
        fromCheckout
          ? 'Posle otvaranja naloga vraćamo vas u kasu da završite porudžbinu.'
          : 'Sačuvajte podatke za dostavu i pratite sve porudžbine na jednom mestu.'
      }
    >
      <RegisterForm redirectTo={redirectTo} loginHref={authLink(LOGIN_URL, next)} />
    </AuthShell>
  )
}
