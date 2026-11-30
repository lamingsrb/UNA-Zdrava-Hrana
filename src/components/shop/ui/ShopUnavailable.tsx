// Zamena za sadržaj prodavnice kada baza nije podešena ili trenutno ne odgovara.
// Serverska komponenta (bez 'use client') — koristi se iz stranica izloga, korpe, naloga i pravnih strana.
import { Leaf, Phone } from 'lucide-react'
import { site } from '@/lib/site'
import { SHOP_BASE } from '@/lib/shop/urls'

export function ShopUnavailable({
  title = 'Prodavnica je na kratkoj pauzi',
  message = 'Sređujemo ponudu — pokušajte ponovo za nekoliko minuta. Ako vam je hitno, pozovite nas i poručite telefonom.',
  retryHref = SHOP_BASE,
  className = '',
}: {
  title?: string
  message?: string
  retryHref?: string
  className?: string
}) {
  return (
    <div
      role="status"
      className={`mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-cream-200 bg-paper px-6 py-12 text-center shadow-soft sm:px-10 ${className}`}
    >
      <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-100 text-leaf-700">
        <Leaf className="h-7 w-7" aria-hidden="true" />
      </span>
      <h2 className="text-balance font-display text-2xl font-semibold text-forest-900 sm:text-3xl">{title}</h2>
      <p className="mt-3 max-w-md text-pretty font-sans text-base leading-relaxed text-forest-800/75">{message}</p>
      <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
        <a href={retryHref} className="btn btn-primary">
          Pokušaj ponovo
        </a>
        <a
          href={`tel:${site.phones.landline.e164}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 font-sans text-sm font-semibold text-forest-800 transition hover:bg-cream-100"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          {site.phones.landline.display}
        </a>
      </div>
    </div>
  )
}
