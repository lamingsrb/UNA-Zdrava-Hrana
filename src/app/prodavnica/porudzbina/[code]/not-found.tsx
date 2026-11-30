// Porudžbina bez ispravnog tokena (ili nepostojeći broj) — isti odgovor u oba slučaja, da se ne
// otkriva koji brojevi porudžbina postoje.
import Link from 'next/link'
import { ArrowLeft, LogIn, Phone, Search } from 'lucide-react'
import { LOGIN_URL, authLink } from '@/components/shop/account/next-path'
import { ACCOUNT_URL, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export default function OrderNotFound() {
  return (
    <div className="container-custom py-10 sm:py-16">
      <div className="relative mx-auto max-w-xl overflow-hidden rounded-[2rem] border border-cream-200 bg-paper px-6 py-12 text-center shadow-soft sm:px-12 sm:py-16">
        <span aria-hidden="true" className="glow-blob -right-20 -top-24 h-64 w-64 bg-honey-200/50" />
        <span aria-hidden="true" className="glow-blob -bottom-24 -left-16 h-56 w-56 bg-leaf-200/40" />

        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-honey-100 text-honey-800 ring-1 ring-honey-200">
          <Search className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="relative mt-6 text-balance font-display text-3xl font-semibold leading-tight text-forest-900 sm:text-4xl">
          Porudžbina nije pronađena
        </h1>
        <p className="relative mx-auto mt-4 max-w-md font-sans text-base leading-relaxed text-ink/70">
          Stranica porudžbine otvara se preko ličnog linka za praćenje — onog koji se otvorio odmah pošto ste poslali
          porudžbinu. Otvorite taj link na uređaju sa kog ste poručili, ili se prijavite ako ste poručili preko svog
          naloga.
        </p>

        <div className="relative mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href={authLink(LOGIN_URL, ACCOUNT_URL)} className="btn-primary min-h-[44px]">
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Prijavite se
          </Link>
          <a href={`tel:${site.phones.landline.e164}`} className="btn-outline-dark min-h-[44px]">
            <Phone className="h-4 w-4" aria-hidden="true" />
            {site.phones.landline.display}
          </a>
        </div>

        <p className="relative mx-auto mt-6 max-w-sm font-sans text-sm leading-relaxed text-ink/60">
          Ako link više nemate, pozovite nas i navedite broj porudžbine i ime na koje je poručeno.
        </p>

        <Link
          href={SHOP_BASE}
          className="relative mt-4 inline-flex min-h-[44px] items-center gap-2 font-sans text-sm font-semibold text-leaf-800 transition hover:text-leaf-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Nazad u prodavnicu
        </Link>
      </div>
    </div>
  )
}
