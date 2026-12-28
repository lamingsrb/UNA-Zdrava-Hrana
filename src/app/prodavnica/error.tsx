'use client'

// Granica greške za strane prodavnice: kratko objašnjenje, ponovni pokušaj (osvežava i podatke sa
// servera) i telefon radnje. U konzolu ide samo oznaka greške, bez detalja i ličnih podataka.
import { RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useTransition } from 'react'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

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
    <div className="container-shop" role="alert" data-testid="shop-error">
      <EmptyState
        icon="leaf"
        level={1}
        title="Strana se nije učitala"
        message={
          <>
            Pokušajte ponovo za koji trenutak. Ako vam se žuri, pozovite radnju na{' '}
            <a href={`tel:${site.phones.landline.e164}`} className="whitespace-nowrap font-bold text-leaf-800 underline underline-offset-2">
              {site.phones.landline.display}
            </a>
            .{error.digest ? <span className="mt-1 block text-[13px] text-forest-900/55">Oznaka greške: {error.digest}</span> : null}
          </>
        }
      >
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button type="button" onClick={retry} disabled={retrying} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[48px] disabled:cursor-wait disabled:opacity-70">
            <RefreshCw className={`h-4 w-4 ${retrying ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
            {retrying ? 'Učitavamo…' : 'Pokušaj ponovo'}
          </button>
          <Link href={SHOP_BASE} className="btn-outline-dark min-h-[48px]">
            Nazad u prodavnicu
          </Link>
        </div>
      </EmptyState>
    </div>
  )
}
