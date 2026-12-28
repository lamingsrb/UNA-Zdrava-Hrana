// Zamena za sadržaj prodavnice kada baza nije podešena ili trenutno ne odgovara.
// Serverska komponenta (bez 'use client'); koristi se iz strana izloga, korpe, naloga i pravnih strana.
import { Leaf, Phone } from 'lucide-react'
import { site } from '@/lib/site'
import { SHOP_BASE } from '@/lib/shop/urls'

export function ShopUnavailable({
  title = 'Prodavnica je na kratkoj pauzi',
  message = 'Sređujemo ponudu, pokušajte ponovo za nekoliko minuta. Možete i da nas pozovete i poručite telefonom.',
  retryHref = SHOP_BASE,
  className = '',
}: {
  title?: string
  message?: string
  retryHref?: string
  className?: string
}) {
  return (
    <div role="status" className={`mx-auto flex max-w-xl flex-col items-center px-2 py-8 text-center lg:py-14 ${className}`}>
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
        <Leaf className="h-7 w-7" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-balance font-display text-2xl font-semibold text-forest-900">{title}</h2>
      <p className="mt-2 max-w-md font-sans text-[15px] leading-relaxed text-forest-900/75">{message}</p>
      <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row">
        <a href={retryHref} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[48px]">
          Pokušaj ponovo
        </a>
        <a href={`tel:${site.phones.landline.e164}`} className="btn-outline-dark min-h-[48px]">
          <Phone className="h-4 w-4" aria-hidden="true" />
          {site.phones.landline.display}
        </a>
      </div>
    </div>
  )
}
