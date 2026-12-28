'use client'

// Pregled Kontrolne table: prvo šta čeka i dokle su stigle porudžbine, pa prodaja za izabrani period.
// Period (7/30/90 dana, 12 meseci) se čuva u adresi (?period=) bez ponovnog učitavanja stranice; podaci se
// sami osvežavaju na 60 s (useStats).
import { motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, LogIn, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { ADMIN, AdminPageHeader, Button, SegmentedControl, Skeleton, buttonClasses, usePhoneParts } from '@/components/admin/ui'
import type { AdminStats, StatsPeriod } from '@/lib/shop/admin/stats'
import { formatRsd, formatTime } from '@/lib/shop/format'
import { DailyChart } from './DailyChart'
import { Heatmap } from './Heatmap'
import { KpiTiles } from './KpiTiles'
import { CitiesDeliveryPanel, RecentOrdersPanel, TopCategoriesPanel, TopProductsPanel } from './OverviewPanels'
import { ReadinessPanel } from './ReadinessPanel'
import { PushPrompt } from '@/components/staff/PushPanel'
import { FlowStrip, WaitingPanel, waitingRows } from './WaitingPanel'
import { DEFAULT_PERIOD, PERIOD_OPTIONS, ordersLabel, rangeLabel } from './format'
import { EASE_OUT } from './primitives'
import { useStats } from './useStats'

// ---------------------------------------------------------------- izbor perioda

function PeriodSwitch({ value, onChange }: { value: StatsPeriod; onChange: (next: StatsPeriod) => void }) {
  const reduce = useReducedMotion()
  return (
    <div role="group" aria-label="Period" className="inline-flex max-w-full overflow-x-auto rounded-2xl bg-forest-900/[0.045] p-1 [scrollbar-width:none]">
      {PERIOD_OPTIONS.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            data-testid={`admin-period-${option.value}`}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`relative min-h-[40px] whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors sm:px-4 ${ADMIN.focus} ${
              active ? 'text-forest-900' : 'text-forest-900/65 hover:text-forest-900'
            }`}
          >
            {active ? (
              <motion.span
                layoutId="pregled-period-pill"
                aria-hidden="true"
                className="absolute inset-0 rounded-xl bg-white shadow-soft"
                transition={{ duration: reduce ? 0 : 0.35, ease: EASE_OUT }}
              />
            ) : null}
            <span className="relative">
              <span className="sm:hidden">{option.shortLabel}</span>
              <span className="hidden sm:inline">{option.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- stanja bez podataka

function PregledSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Učitavanje pregleda…</span>
      <div aria-hidden="true" className="space-y-3 sm:space-y-5">
        <Skeleton className="h-[152px] rounded-[24px] lg:h-[76px]" />
        <div className="grid gap-3 sm:gap-5 xl:grid-cols-2">
          <Skeleton className="h-72 rounded-[24px]" />
          <Skeleton className="h-72 rounded-[24px]" />
        </div>
        <Skeleton className="h-80 rounded-[24px]" />
      </div>
    </div>
  )
}

function SessionExpiredNotice() {
  return (
    <section role="alert" className={`${ADMIN.card} mb-4 flex flex-col gap-3 p-5 sm:mb-6 sm:flex-row sm:items-center`}>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-honey-100 text-honey-800">
        <LogIn className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 text-sm text-forest-900">
        Sesija je istekla, pa se brojevi više ne osvežavaju. Prijavite se ponovo.
      </p>
      <a href="/admin/prijava?next=%2Fadmin" className={buttonClasses('primary', 'md')}>
        Prijava
      </a>
    </section>
  )
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className={`${ADMIN.card} p-6 sm:p-8`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-honey-100 text-honey-800">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className={`${ADMIN.title} text-xl`}>Pregled trenutno ne može da se učita</h2>
          <p className={`mt-2 max-w-prose text-sm leading-relaxed ${ADMIN.muted}`}>
            Proverite internet vezu i pokušajte ponovo. Porudžbine i dalje stižu normalno.
          </p>
          <Button className="mt-5" variant="primary" icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />} onClick={onRetry}>
            Pokušaj ponovo
          </Button>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- ekran

type Part = 'danas' | 'prodaja' | 'artikli' | 'kupci' | 'sajt'

/** Ispod ovoga su mape po satu i gradu samo šum, pa se ne prikazuju. */
const ENOUGH_FOR_PATTERNS = 10

export function PregledScreen({
  initialPeriod,
  initialData,
}: {
  initialPeriod: StatsPeriod
  initialData: AdminStats | null
}) {
  const [period, setPeriod] = useState<StatsPeriod>(initialPeriod)
  const stats = useStats(period, initialData)
  const data = stats.data
  const { part, open, inPart } = usePhoneParts<Part>('danas')
  const [top, setTop] = useState<'proizvodi' | 'kategorije'>('proizvodi')
  const [habit, setHabit] = useState<'kada' | 'kako'>('kada')
  const sold = Boolean(data && data.topProducts.byRevenue.length)
  const patterns = Boolean(data && (data.kpis.orders.current || 0) >= ENOUGH_FOR_PATTERNS)
  const byPeriod = part === 'prodaja' || part === 'artikli' || part === 'kupci'

  function choosePeriod(next: StatsPeriod) {
    if (next === period) return
    setPeriod(next)
    try {
      const url = new URL(window.location.href)
      if (next === DEFAULT_PERIOD) url.searchParams.delete('period')
      else url.searchParams.set('period', next)
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    } catch {
      // adresa samo pamti izbor; ekran radi i bez nje
    }
  }

  // relativna vremena ("pre 5 min") računaju se od trenutka kada je server sastavio podatke,
  // pa server i pregledač ispisuju isto (podaci se ionako osvežavaju svakog minuta)
  const now = data ? Date.parse(data.generatedAt) : 0

  return (
    <div>
      <AdminPageHeader
        title="Pregled"
        description={
          data ? (
            <>
              Danas {ordersLabel(data.today.orders)}
              {data.today.revenue > 0 ? `, ${formatRsd(Math.round(data.today.revenue))}` : ''}
            </>
          ) : undefined
        }
      />

      {stats.sessionExpired ? <SessionExpiredNotice /> : null}

      {!data ? (
        stats.error && !stats.loading ? (
          <LoadFailed onRetry={stats.reload} />
        ) : (
          <PregledSkeleton />
        )
      ) : (
        <div className="flex flex-col gap-3 sm:gap-5">
          <SegmentedControl<Part>
            value={part}
            onChange={open}
            ariaLabel="Deo pregleda"
            wide
            className="lg:hidden"
            options={[
              { value: 'danas' as Part, label: 'Danas' },
              { value: 'prodaja' as Part, label: 'Prodaja' },
              { value: 'artikli' as Part, label: 'Artikli' },
              { value: 'kupci' as Part, label: 'Kupci' },
              { value: 'sajt' as Part, label: 'Sajt', alert: data.readiness.done < data.readiness.total },
            ].filter((option) => option.value === part || (option.value === 'artikli' ? sold : option.value === 'kupci' ? patterns : true))}
          />
          {stats.error && !stats.sessionExpired ? (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-honey-100 px-4 py-2 text-sm text-honey-900">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">Osvežavanje nije uspelo. Brojevi su od {formatTime(data.generatedAt)}.</span>
              <button type="button" onClick={stats.reload} className={`min-h-[44px] rounded-xl px-3 font-bold underline-offset-4 hover:underline ${ADMIN.focus}`}>
                Pokušaj ponovo
              </button>
            </div>
          ) : null}

          <div className={inPart('danas')}>
            <FlowStrip data={data} />
          </div>
          <div className={`grid gap-3 sm:gap-5 xl:grid-cols-2 ${inPart('danas')}`}>
            <div className="flex min-w-0 flex-col gap-3 sm:gap-5">
              <PushPrompt area="/admin" />
              <WaitingPanel data={data} now={now} className="flex-1" />
            </div>
            {/* na telefonu samo kad ima mesta; sve porudžbine su na svojoj kartici u meniju */}
            <RecentOrdersPanel data={data} now={now} className={waitingRows(data, now).length > 1 ? 'max-sm:hidden' : ''} />
          </div>

          <div className={`flex-wrap items-center justify-between gap-x-3 gap-y-2 lg:flex lg:pt-3 ${byPeriod ? 'flex' : 'hidden'}`}>
            <div className="min-w-0 max-sm:sr-only">
              <h2 className="text-xl font-extrabold tracking-tight text-forest-900 sm:text-[22px]">Prodaja</h2>
              <p className="text-sm text-forest-900/60" aria-live="polite">
                {stats.refreshing || stats.switching ? 'Osvežava se…' : rangeLabel(data.range)}
              </p>
            </div>
            <PeriodSwitch value={period} onChange={choosePeriod} />
          </div>

          <div aria-busy={stats.switching} className={`flex flex-col gap-3 transition-opacity duration-300 sm:gap-5 ${stats.switching ? 'opacity-60' : 'opacity-100'} ${byPeriod ? '' : 'max-lg:hidden'}`}>
            <div className={`flex flex-col gap-3 sm:gap-5 ${inPart('prodaja')}`}>
              <KpiTiles data={data} />
              <DailyChart series={data.series} bucket={data.bucket} period={data.period} />
            </div>
            {sold ? (
              <div className={`grid gap-3 sm:gap-5 xl:grid-cols-2 ${inPart('artikli')}`}>
                <SegmentedControl
                  value={top}
                  onChange={setTop}
                  ariaLabel="Šta se poredi"
                  size="sm"
                  className="justify-self-start sm:hidden"
                  options={[
                    { value: 'proizvodi', label: 'Proizvodi' },
                    { value: 'kategorije', label: 'Kategorije' },
                  ]}
                />
                <TopProductsPanel data={data} className={top === 'proizvodi' ? '' : 'max-sm:hidden'} />
                <TopCategoriesPanel data={data} className={top === 'kategorije' ? '' : 'max-sm:hidden'} />
              </div>
            ) : null}
            {patterns ? (
              <div className={`grid gap-3 sm:gap-5 xl:grid-cols-3 ${inPart('kupci')}`}>
                <SegmentedControl
                  value={habit}
                  onChange={setHabit}
                  ariaLabel="Šta se gleda"
                  size="sm"
                  className="justify-self-start sm:hidden"
                  options={[
                    { value: 'kada', label: 'Kada poručuju' },
                    { value: 'kako', label: 'Kurir ili radnja' },
                  ]}
                />
                <Heatmap heatmap={data.heatmap} period={data.period} className={`min-w-0 xl:col-span-2 ${habit === 'kada' ? '' : 'max-sm:hidden'}`} />
                <CitiesDeliveryPanel data={data} className={habit === 'kako' ? '' : 'max-sm:hidden'} />
              </div>
            ) : null}
            {data.cancelled.cancelled + data.cancelled.returned > 0 ? (
              <p className="px-1 text-sm text-forest-900/60 max-lg:hidden">
                U poručeno ne ulaze dostava, otkazane ({data.cancelled.cancelled}) i vraćene ({data.cancelled.returned}) porudžbine.
              </p>
            ) : null}
          </div>

          <div className={inPart('sajt')}>
            <ReadinessPanel data={data} />
          </div>
        </div>
      )}
    </div>
  )
}
