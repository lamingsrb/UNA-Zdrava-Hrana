'use client'

// Stanja kase koja nisu obrazac: učitavanje, prazna korpa i poslata porudžbina.
import { CheckCircle2, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { orderCodeLabel } from '@/lib/shop/format'
import { ACCOUNT_URL, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export interface PlacedState {
  code: number
  /** false = pregledač ne čuva kolačiće, pa strana za praćenje ne može da se otvori na ovom uređaju */
  redirecting: boolean
}

export function CheckoutSkeleton() {
  const block = 'rounded-[24px] bg-forest-900/[0.05] motion-safe:animate-pulse'
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-6" aria-busy="true">
      <p className="sr-only" role="status">
        Učitavamo porudžbinu…
      </p>
      <div className="space-y-4" aria-hidden="true">
        <div className={`${block} h-48`} />
        <div className={`${block} h-80`} />
      </div>
      <div className={`${block} h-80`} aria-hidden="true" />
    </div>
  )
}

export function EmptyCheckout() {
  return (
    <EmptyState icon="bag" title="Korpa je prazna" message="Dodajte proizvode, pa se vratite ovde da završite porudžbinu.">
      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href={SHOP_BASE} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[48px]">
          Pogledajte ponudu
        </Link>
        <Link href={ACCOUNT_URL} className="btn-outline-dark min-h-[48px]">
          Moje porudžbine
        </Link>
      </div>
    </EmptyState>
  )
}

export function PlacedNotice({ placed }: { placed: PlacedState }) {
  const phone = site.phones.landline
  if (placed.redirecting) {
    return (
      <div role="status" className="mx-auto flex max-w-lg flex-col items-center rounded-[28px] bg-white px-6 py-12 text-center shadow-soft">
        <Loader2 className="h-10 w-10 text-leaf-700 motion-safe:animate-spin" aria-hidden="true" />
        <p className="mt-5 font-display text-2xl font-semibold text-forest-900">Porudžbina je poslata!</p>
        <p className="mt-2 font-sans text-base text-forest-900/70">
          Broj porudžbine: <strong className="font-bold text-forest-900">{orderCodeLabel(placed.code)}</strong>. Otvaramo stranu za praćenje…
        </p>
      </div>
    )
  }
  // bez kolačića link za praćenje ne može da se zapamti; broj ostaje na ekranu, da kupac ne poruči ponovo
  return (
    <div role="status" data-testid="checkout-placed" className="mx-auto flex max-w-lg flex-col items-center rounded-[28px] bg-white px-6 py-12 text-center shadow-soft">
      <CheckCircle2 className="h-12 w-12 text-leaf-700" aria-hidden="true" />
      <p className="mt-5 font-display text-2xl font-semibold text-forest-900">Porudžbina je primljena!</p>
      <p className="mt-2 font-sans text-base text-forest-900/75">
        Broj porudžbine: <strong className="font-bold text-forest-900">{orderCodeLabel(placed.code)}</strong>
      </p>
      <p className="mt-4 font-sans text-sm leading-relaxed text-forest-900/70">
        Vaš pregledač ne čuva kolačiće, pa stranu za praćenje ne možemo da otvorimo na ovom uređaju. Javljamo vam se telefonom u vezi sa porudžbinom. Za
        pitanja pozovite{' '}
        <a href={`tel:${phone.e164}`} className="font-bold text-leaf-800 underline underline-offset-2">
          {phone.display}
        </a>{' '}
        i navedite broj porudžbine.
      </p>
      <Link href={SHOP_BASE} className="btn-outline-dark mt-6 min-h-[48px]">
        Nazad u prodavnicu
      </Link>
    </div>
  )
}
