'use client'

// Granica greške za strane prodavnice: kratko objašnjenje, ponovni pokušaj (osvežava i podatke sa
// servera) i telefon radnje. U konzolu ide samo oznaka greške, bez detalja i ličnih podataka.
import { AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useTransition } from 'react'
import { EYEBROW_CLASS } from '@/components/shop/storefront/labels'
import { SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

const buttonBase =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 font-sans text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-wait disabled:opacity-70'

export default function ShopError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  const [retrying, startRetry] = useTransition()

  useEffect(() => {
    console.error('[prodavnica] strana nije prikazana', error.digest ? `(oznaka ${error.digest})` : '')
  }, [error])

  function retry() {
    startRetry(() => {
      router.refresh()
      reset()
    })
  }

  return (
    <div className="container-custom py-12 sm:py-20">
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-[32px] border border-cream-200 bg-paper px-5 py-10 text-center shadow-soft sm:px-12 sm:py-14"
        data-testid="shop-error"
      >
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-honey-50 ring-1 ring-honey-200">
          <AlertTriangle className="h-8 w-8 text-honey-700" strokeWidth={1.6} aria-hidden="true" />
        </span>
        <p className={`mt-5 ${EYEBROW_CLASS}`}>Prodavnica</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-forest-900 text-balance sm:text-4xl">
          Nešto nije u redu
        </h1>
        <p className="mx-auto mt-3 max-w-md font-sans text-base leading-relaxed text-forest-800/80">
          Strana trenutno nije mogla da se prikaže. Pokušajte ponovo za nekoliko trenutaka, a ako vam se
          žuri, pozovite radnju na{' '}
          <a
            href={`tel:${site.phones.landline.e164}`}
            className="whitespace-nowrap font-bold text-leaf-700 underline underline-offset-4 hover:text-leaf-800"
          >
            {site.phones.landline.display}
          </a>
          .
        </p>
        {error.digest ? (
          <p className="mt-3 font-sans text-xs font-semibold text-forest-800/60">Oznaka greške: {error.digest}</p>
        ) : null}

        <div className="mt-7 flex flex-col items-stretch justify-center gap-3 min-[420px]:flex-row min-[420px]:items-center">
          <button
            type="button"
            onClick={retry}
            disabled={retrying}
            className={`${buttonBase} bg-leaf-700 text-cream-50 hover:bg-leaf-800`}
          >
            <RefreshCw
              className={`h-4 w-4 ${retrying ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            {retrying ? 'Učitavamo…' : 'Pokušaj ponovo'}
          </button>
          <Link href={SHOP_BASE} className={`${buttonBase} border border-cream-300 bg-paper text-forest-900 hover:bg-cream-100`}>
            Nazad u prodavnicu
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
