'use client'

// Pregled Kontrolne table. Period (7/30/90 dana, 12 meseci) se čuva u adresi (?period=) bez
// ponovnog učitavanja stranice; podaci se sami osvežavaju na 60 s (useStats). Dok prodavnica nema
// nijednu porudžbinu, prvi pogled je „Spremnost prodavnice" umesto praznih grafikona.
import { motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, Clock, ExternalLink, LogIn, MapPin, RefreshCw, Sparkles, Store, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ADMIN, AdminPageHeader, Button, Skeleton, buttonClasses } from '@/components/admin/ui'
import type { AdminStats, StatsPeriod } from '@/lib/shop/admin/stats'
import { formatTime } from '@/lib/shop/format'
import { DailyChart } from './DailyChart'
import { FounderControls } from './FounderControls'
import { Heatmap } from './Heatmap'
import { KpiTiles } from './KpiTiles'
import {
  AlertsPanel,
  CitiesDeliveryPanel,
  PipelinePanel,
  RecentOrdersPanel,
  TodayStrip,
  TopCategoriesPanel,
  TopProductsPanel,
} from './OverviewPanels'
import { ReadinessPanel } from './ReadinessPanel'
import { DEFAULT_PERIOD, PERIOD_OPTIONS, capitalize, periodOption, rangeLabel } from './format'
import { EASE_OUT } from './primitives'
import { useStats } from './useStats'

// ---------------------------------------------------------------- izbor perioda

function PeriodSwitch({ value, onChange }: { value: StatsPeriod; onChange: (next: StatsPeriod) => void }) {
  const reduce = useReducedMotion()
  return (
    <div role="group" aria-label="Period" className="inline-flex max-w-full rounded-2xl bg-forest-950/60 p-1 ring-1 ring-cream-100/10">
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
              active ? 'text-forest-950' : 'text-cream-200/70 hover:text-cream-50'
            }`}
          >
            {active ? (
              <motion.span
                layoutId="pregled-period-pill"
                aria-hidden="true"
                className="absolute inset-0 rounded-xl bg-leaf-400 shadow-glow-leaf"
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
    <div role="status" aria-live="polite" className="space-y-4 sm:space-y-6">
      <span className="sr-only">Učitavanje pregleda…</span>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <Skeleton className="col-span-2 h-40 rounded-3xl lg:col-span-1" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
      </div>
      <div aria-hidden="true" className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-3xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    </div>
  )
}

function SessionExpiredNotice() {
  return (
    <section role="alert" className={`${ADMIN.card} mb-4 flex flex-col gap-3 p-5 sm:mb-6 sm:flex-row sm:items-center`}>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-honey-400/15 text-honey-200 ring-1 ring-inset ring-honey-400/30">
        <LogIn className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="min-w-0 flex-1 text-sm text-cream-100/90">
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
    <section role="alert" className={`${ADMIN.card} relative overflow-hidden p-6 sm:p-8`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-honey-400/15 text-honey-200 ring-1 ring-inset ring-honey-400/30">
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

// ---------------------------------------------------------------- početak (još nema porudžbina)

const WHAT_APPEARS: Array<{ key: string; icon: ReactNode; text: string }> = [
  { key: 'promet', icon: <TrendingUp className="h-4 w-4" aria-hidden="true" />, text: 'promet i porudžbine po danima' },
  { key: 'top', icon: <Sparkles className="h-4 w-4" aria-hidden="true" />, text: 'najprodavaniji proizvodi i kategorije' },
  { key: 'gradovi', icon: <MapPin className="h-4 w-4" aria-hidden="true" />, text: 'gradovi i odnos kurir / radnja' },
  { key: 'sati', icon: <Clock className="h-4 w-4" aria-hidden="true" />, text: 'dani i sati kada se najviše poručuje' },
]

function LaunchHero({ className = '' }: { className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.5, ease: EASE_OUT }}
      aria-labelledby="pregled-pocetak"
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-forest-800/80 via-forest-900/70 to-forest-950 p-6 ring-1 ring-leaf-400/20 sm:p-8 ${className}`}
    >
      <span aria-hidden="true" className="glow-blob -left-16 -top-20 h-56 w-56 bg-leaf-400/20" />
      <span aria-hidden="true" className="glow-blob -bottom-24 -right-10 h-56 w-56 bg-honey-400/10" />
      <div className="relative">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-leaf-400/15 text-leaf-200 ring-1 ring-inset ring-leaf-400/30">
          <Store className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="pregled-pocetak" className="mt-5 font-display text-2xl leading-tight text-cream-50 sm:text-3xl">
          Prodavnica čeka prvu porudžbinu
        </h2>
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-cream-200/70">
          Čim kupac poruči, porudžbina stiže radnicama u Pult, a ovde se pojavljuju:
        </p>
        <ul className="mt-4 space-y-2">
          {WHAT_APPEARS.map((item) => (
            <li key={item.key} className="flex items-center gap-3 text-sm text-cream-100/90">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cream-100/[0.06] text-leaf-300">
                {item.icon}
              </span>
              {item.text}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-2">
          <a href="/prodavnica" target="_blank" rel="noopener" className={buttonClasses('primary', 'md')}>
            Pogledaj prodavnicu
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
          <Link href="/admin/proizvodi" className={buttonClasses('secondary', 'md')}>
            Proizvodi
          </Link>
        </div>
      </div>
    </motion.section>
  )
}

// ---------------------------------------------------------------- ekran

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
  const launch = data ? data.allTimeOrders === 0 : false
  const shownPeriod = data ? data.period : period

  const description = data ? (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>
        {capitalize(periodOption(shownPeriod).long)} · {rangeLabel(data.range)}
      </span>
      <span className="inline-flex items-center gap-1.5 text-cream-200/45" aria-live="polite">
        {stats.refreshing || stats.switching ? (
          <>
            <RefreshCw className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Osvežava se…
          </>
        ) : (
          <>· ažurirano u {formatTime(data.generatedAt)}</>
        )}
      </span>
    </span>
  ) : (
    'Promet, porudžbine i stanje prodavnice na jednom mestu.'
  )

  return (
    <div>
      <AdminPageHeader
        eyebrow="Kontrolna tabla"
        title="Founder centar"
        description={description}
        actions={<PeriodSwitch value={period} onChange={choosePeriod} />}
      />

      {stats.sessionExpired ? <SessionExpiredNotice /> : null}

      {!data ? (
        stats.error && !stats.loading ? (
          <LoadFailed onRetry={stats.reload} />
        ) : (
          <PregledSkeleton />
        )
      ) : (
        <div
          aria-busy={stats.switching}
          className={`space-y-4 transition-opacity duration-300 sm:space-y-6 ${stats.switching ? 'opacity-60' : 'opacity-100'}`}
        >
          {stats.error && !stats.sessionExpired ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-honey-400/10 px-4 py-3 text-sm text-honey-100 ring-1 ring-inset ring-honey-400/25"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                Osvežavanje nije uspelo — prikazani su podaci od {formatTime(data.generatedAt)}.
              </span>
              <button
                type="button"
                onClick={stats.reload}
                className={`min-h-[36px] rounded-xl px-3 font-semibold text-honey-100 underline-offset-4 hover:underline ${ADMIN.focus}`}
              >
                Pokušaj ponovo
              </button>
            </div>
          ) : null}

          <FounderControls data={data} />
          <AlertsPanel alerts={data.alerts} now={now} />

          {launch ? (
            <>
              <div className="grid gap-4 sm:gap-6 xl:grid-cols-5">
                <LaunchHero className="xl:col-span-2" />
                <ReadinessPanel data={data} className="xl:col-span-3" />
              </div>
              <KpiTiles data={data} />
              <DailyChart series={data.series} bucket={data.bucket} period={data.period} />
            </>
          ) : (
            <>
              <TodayStrip data={data} />
              <KpiTiles data={data} />
              <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                <DailyChart series={data.series} bucket={data.bucket} period={data.period} className="min-w-0 xl:col-span-2" />
                <PipelinePanel data={data} />
              </div>
              <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                <TopProductsPanel data={data} />
                <TopCategoriesPanel data={data} />
              </div>
              <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                <Heatmap heatmap={data.heatmap} period={data.period} className="min-w-0 xl:col-span-2" />
                <CitiesDeliveryPanel data={data} />
              </div>
              <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                <RecentOrdersPanel data={data} now={now} />
                <ReadinessPanel data={data} />
              </div>
              {data.cancelled.cancelled + data.cancelled.returned > 0 ? (
                <p className="text-center text-xs text-cream-200/45">
                  Otkazane ({data.cancelled.cancelled}) i vraćene ({data.cancelled.returned}) porudžbine u ovom periodu ne
                  ulaze u promet.
                </p>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  )
}
