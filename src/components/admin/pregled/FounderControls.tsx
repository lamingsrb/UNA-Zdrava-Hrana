import { ArrowUpRight, Box, ClipboardList, Settings2, Tag } from 'lucide-react'
import Link from 'next/link'
import type { AdminStats } from '@/lib/shop/admin/stats'
import { formatDateTime, formatNumber } from '@/lib/shop/format'

export function FounderControls({ data }: { data: AdminStats }) {
  const tiles = [
    { title: 'Porudžbine', value: data.pipeline.nova, hint: 'Nove za obradu', icon: ClipboardList, href: '/admin/porudzbine', color: 'from-sky-400/20 text-sky-100' },
    { title: 'Proizvodi', value: data.catalog.activeProducts, hint: `${formatNumber(data.catalog.inactiveProducts)} skrivenih`, icon: Box, href: '/admin/proizvodi', color: 'from-leaf-400/20 text-leaf-100' },
    { title: 'Akcije', value: data.catalog.activeOffers, hint: 'Aktivne u izlogu', icon: Tag, href: '/admin/proizvodi?akcije=1', color: 'from-honey-400/20 text-honey-100' },
    { title: 'Podešavanja', value: null, hint: data.settings.storeOpen ? 'Poručivanje uključeno' : 'Poručivanje pauzirano', icon: Settings2, href: '/admin/podesavanja', color: 'from-violet-400/25 text-violet-100' },
  ]

  return (
    <section className="space-y-2.5">
    <nav aria-label="Founder prečice" data-testid="founder-shop-controls" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {tiles.map(({ title, value, hint, icon: Icon, href, color }) => (
        <Link
          key={href}
          href={href}
          className={`group min-w-0 rounded-2xl bg-gradient-to-br ${color} to-forest-950/85 p-3.5 ring-1 ring-white/15 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-leaf-300 sm:p-4`}
        >
          <span className="flex items-center gap-2 text-xs font-extrabold sm:text-sm">
            <Icon size={17} aria-hidden="true" />
            {title}
            <ArrowUpRight size={14} className="ml-auto shrink-0 opacity-70" aria-hidden="true" />
          </span>
          {value === null ? null : <span className="mt-2 block text-2xl font-bold tabular-nums sm:text-3xl">{formatNumber(value)}</span>}
          <span className="mt-1.5 block text-xs text-cream-100/75">{hint}</span>
        </Link>
      ))}
    </nav>
      <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-xl bg-forest-950/65 px-3.5 py-2.5 text-xs text-cream-100/80 ring-1 ring-white/10">
        <strong className="text-cream-50">Cene iz kase</strong>
        {data.catalog.priceCaptureAt ? `Primena očitavanja od ${formatDateTime(data.catalog.priceCaptureAt)}` : 'Čeka prvo očitavanje'}
        {data.catalog.priceCaptureAt && !data.catalog.priceCaptureFresh ? <span className="font-bold text-honey-200">Čeka novo očitavanje</span> : null}
      </p>
    </section>
  )
}
