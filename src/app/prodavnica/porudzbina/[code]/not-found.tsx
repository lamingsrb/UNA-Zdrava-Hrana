// Porudžbina bez ispravnog tokena (ili nepostojeći broj): isti odgovor u oba slučaja, da se ne
// otkriva koji brojevi porudžbina postoje.
import Link from 'next/link'
import { LogIn, Phone } from 'lucide-react'
import { LOGIN_URL, authLink } from '@/components/shop/account/next-path'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { ACCOUNT_URL } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export default function OrderNotFound() {
  return (
    <div className="container-shop">
      <EmptyState
        icon="search"
        level={1}
        title="Porudžbina nije pronađena"
        message="Otvorite link koji ste dobili posle poručivanja, na istom uređaju, ili se prijavite ako ste poručili preko naloga. Ako link više nemate, pozovite nas i recite broj porudžbine i ime."
      >
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Link href={authLink(LOGIN_URL, ACCOUNT_URL)} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[48px]">
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Prijavite se
          </Link>
          <a href={`tel:${site.phones.landline.e164}`} className="btn-outline-dark min-h-[48px]">
            <Phone className="h-4 w-4" aria-hidden="true" />
            {site.phones.landline.display}
          </a>
        </div>
      </EmptyState>
    </div>
  )
}
