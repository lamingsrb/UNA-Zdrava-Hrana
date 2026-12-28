'use client'

// Grafikon poručenog iznosa ili broja porudžbina po danima (po mesecima za 12 meseci), sa prethodnim
// periodom kao sivom linijom za poređenje. Krstić prati najbliži dan — mišem, dodirom ili
// strelicama na tastaturi — a iste vrednosti su i u tabeli ispod grafikona.
import { motion, useReducedMotion } from 'framer-motion'
import { LineChart } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ADMIN, SegmentedControl } from '@/components/admin/ui'
import type { StatsBucket, StatsPeriod, StatsSeriesPoint } from '@/lib/shop/admin/stats'
import { formatNumber, formatRsd } from '@/lib/shop/format'
import {
  bucketLabelLong,
  bucketLabelShort,
  compactNumber,
  ordersLabel,
  periodOption,
  previousKey,
  SERIES_COLOR,
  SURFACE_COLOR,
} from './format'
import { EASE_OUT, LineKey, monotonePath, useSafeId, type ChartPoint } from './primitives'

type Metric = 'revenue' | 'orders'
type Source = 'pointer' | 'keyboard'

const MARGIN = { top: 22, right: 10, bottom: 30, left: 6 }
const TOOLTIP_WIDTH = 224

const METRIC_OPTIONS: { value: Metric; label: string }[] = [
  { value: 'revenue', label: 'Poručeno' },
  { value: 'orders', label: 'Porudžbine' },
]

function r2(value: number): number {
  return Math.round(value * 100) / 100
}

function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text
}

/** Korak ose: 1, 2, 2,5 ili 5 × 10^k (uvek ceo broj), tako da stane oko četiri podeoka. */
function niceStep(max: number, target: number): number {
  const rough = max / target
  if (rough <= 1) return 1
  const pow = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10))
  const factors = [1, 2, 2.5, 5, 10]
  for (const factor of factors) {
    const step = factor * pow
    if (step % 1 !== 0) continue
    if (step >= rough - 1e-9) return step
  }
  return 10 * pow
}

/** Širina i visina elementa (0 dok se ne izmeri — na serveru se grafikon ne crta). */
function useElementSize(ref: { current: HTMLElement | null }): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const width = el.clientWidth
      const height = el.clientHeight
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => measure())
      observer.observe(el)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [ref])
  return size
}

export function DailyChart({
  series,
  bucket,
  period,
  className = '',
}: {
  series: StatsSeriesPoint[]
  bucket: StatsBucket
  period: StatsPeriod
  className?: string
}) {
  const reduce = useReducedMotion()
  const titleId = useSafeId('daily-title')
  const gradientId = useSafeId('daily-area')
  const [metric, setMetric] = useState<Metric>('revenue')
  const plotRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const { width, height } = useElementSize(plotRef)
  const [active, setActive] = useState<number | null>(null)
  const [source, setSource] = useState<Source | null>(null)

  const option = periodOption(period)
  const n = series.length
  const isMonth = bucket === 'month'

  // drugi period ima druge tačke — izbor se poništava
  useEffect(() => {
    setActive(null)
    setSource(null)
  }, [period, n])

  // na dodirnim ekranima oblačić ostaje posle podizanja prsta; dodir van grafikona ga zatvara
  useEffect(() => {
    if (active === null) return
    const onDown = (event: PointerEvent) => {
      const el = plotRef.current
      if (el && event.target instanceof Node && el.contains(event.target)) return
      setActive(null)
      setSource(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [active])

  const valueOf = (p: StatsSeriesPoint) => (metric === 'revenue' ? p.revenue : p.orders)
  const previousOf = (p: StatsSeriesPoint) => (metric === 'revenue' ? p.prevRevenue : p.prevOrders)
  const formatValue = (v: number) => (metric === 'revenue' ? formatRsd(v) : ordersLabel(v))

  let total = 0
  let previousTotal = 0
  let maxValue = 0
  let best = 0
  let bestIndex = -1
  let anyOrders = false
  for (let i = 0; i < n; i++) {
    const p = series[i]
    const v = valueOf(p)
    const pv = previousOf(p)
    total += v
    previousTotal += pv
    if (v > maxValue) maxValue = v
    if (pv > maxValue) maxValue = pv
    if (v > best) {
      best = v
      bestIndex = i
    }
    if (p.orders > 0 || p.prevOrders > 0) anyOrders = true
  }
  const hasPrevious = previousTotal > 0

  // ---------------------------------------------------------------- skala i geometrija
  const step = maxValue > 0 ? niceStep(maxValue, 4) : 1
  const tickCount = maxValue > 0 ? Math.max(1, Math.ceil(maxValue / step - 1e-9)) : 4
  const yMax = step * tickCount
  const compactTicks = yMax >= 10000
  const ticks: number[] = []
  for (let i = 0; i <= tickCount; i++) ticks.push(i * step)

  const ready = width > 0 && height > 0 && n > 0
  const plotLeft = MARGIN.left
  const plotRight = Math.max(plotLeft + 1, width - MARGIN.right)
  const plotTop = MARGIN.top
  const plotBottom = Math.max(plotTop + 1, height - MARGIN.bottom)
  const plotW = plotRight - plotLeft
  const plotH = plotBottom - plotTop
  const xAt = (i: number) => (n <= 1 ? plotLeft + plotW / 2 : plotLeft + (i * plotW) / (n - 1))
  const yAt = (v: number) => plotBottom - (Math.max(0, v) / yMax) * plotH

  const currentPoints: ChartPoint[] = series.map((p, i) => ({ x: xAt(i), y: yAt(valueOf(p)) }))
  const previousPoints: ChartPoint[] = series.map((p, i) => ({ x: xAt(i), y: yAt(previousOf(p)) }))
  const linePath = ready ? monotonePath(currentPoints) : ''
  const previousPath = ready && hasPrevious ? monotonePath(previousPoints) : ''
  const areaPath =
    ready && n > 1 && total > 0
      ? `${linePath}L${r2(xAt(n - 1))},${r2(plotBottom)}L${r2(xAt(0))},${r2(plotBottom)}Z`
      : ''

  // natpisi na x osi: unazad od poslednjeg dana, koliko god ih stane bez preklapanja
  const slot = isMonth ? 48 : 76
  const half = isMonth ? 12 : 24
  const maxLabels = Math.max(1, Math.floor(plotW / slot))
  const every = Math.max(1, Math.ceil(n / maxLabels))
  const xLabels: { i: number; anchor: 'start' | 'middle' | 'end' }[] = []
  if (ready) {
    for (let i = n - 1; i >= 0; i -= every) {
      const x = xAt(i)
      const anchor: 'start' | 'middle' | 'end' = x + half > width ? 'end' : x - half < 0 ? 'start' : 'middle'
      xLabels.push({ i, anchor })
    }
  }

  // ---------------------------------------------------------------- interakcija
  const pickAt = (clientX: number) => {
    const svg = svgRef.current
    if (!svg || n === 0) return
    const rect = svg.getBoundingClientRect()
    const x = clientX - rect.left
    const i = n <= 1 ? 0 : Math.round(((x - plotLeft) / plotW) * (n - 1))
    setActive(Math.max(0, Math.min(n - 1, i)))
    setSource('pointer')
  }

  const onPointerMove = (event: ReactPointerEvent<SVGRectElement>) => pickAt(event.clientX)
  const onPointerLeave = (event: ReactPointerEvent<SVGRectElement>) => {
    if (event.pointerType !== 'mouse') return
    setActive(null)
    setSource(null)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (n === 0) return
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = active === null ? n - 1 : Math.max(0, active - 1)
        break
      case 'ArrowRight':
        next = active === null ? n - 1 : Math.min(n - 1, active + 1)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = n - 1
        break
      case 'Escape':
        if (active !== null) {
          event.preventDefault()
          setActive(null)
          setSource(null)
        }
        return
      default:
        return
    }
    event.preventDefault()
    setActive(next)
    setSource('keyboard')
  }

  const onBlur = () => {
    if (source === 'keyboard') {
      setActive(null)
      setSource(null)
    }
  }

  const activePoint = active !== null && active < n ? series[active] : null
  const activeX = active !== null ? xAt(active) : 0
  let tooltipLeft = 0
  if (activePoint) {
    tooltipLeft = activeX + 14 + TOOLTIP_WIDTH <= width ? activeX + 14 : activeX - 14 - TOOLTIP_WIDTH
    tooltipLeft = Math.max(0, Math.min(Math.max(0, width - TOOLTIP_WIDTH), tooltipLeft))
  }
  const previousLabel = (key: string) => {
    const prevKey = previousKey(key, bucket, period)
    return isMonth ? bucketLabelLong(prevKey, bucket) : bucketLabelShort(prevKey, bucket)
  }

  const liveText =
    source === 'keyboard' && activePoint
      ? `${bucketLabelLong(activePoint.key, bucket)} ${formatValue(valueOf(activePoint))}` +
        (hasPrevious ? `; prethodni period: ${formatValue(previousOf(activePoint))}` : '')
      : ''

  // ---------------------------------------------------------------- tekstualni sažetak
  const metricName = metric === 'revenue' ? 'Poručeno' : 'Porudžbine'
  const totalText = metric === 'revenue' ? formatRsd(total) : formatNumber(total)
  const previousText = metric === 'revenue' ? formatRsd(previousTotal) : formatNumber(previousTotal)
  let summary = `${metricName} u ${option.long}: ${totalText}`
  summary += hasPrevious ? ` (${option.previous}: ${previousText}).` : '.'
  if (bestIndex >= 0) {
    summary += ` Najjači ${isMonth ? 'mesec' : 'dan'}: ${lowerFirst(bucketLabelLong(series[bestIndex].key, bucket))}, ${formatValue(best)}.`
  }

  const animationKey = `${period}:${metric}`

  return (
    <section data-testid="admin-chart-daily" aria-labelledby={titleId} className={`${ADMIN.card} ${className}`}>
      <header className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-start sm:justify-between sm:px-6 sm:pt-6">
        <div className="min-w-0 sm:flex-1">
          <h2 id={titleId} className="text-lg font-extrabold tracking-tight text-forest-900 max-sm:sr-only">
            {metricName} po {isMonth ? 'mesecima' : 'danima'}
          </h2>
          <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-forest-900/65 max-sm:sr-only">{summary}</p>
        </div>
        <SegmentedControl<Metric>
          value={metric}
          onChange={setMetric}
          options={METRIC_OPTIONS}
          ariaLabel="Šta grafikon prikazuje"
          size="sm"
        />
      </header>

      <div className="px-4 pb-4 pt-3 sm:px-6 sm:pb-6 sm:pt-4">
        {hasPrevious ? (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-forest-900/65">
            <span className="inline-flex items-center gap-2">
              <LineKey color={SERIES_COLOR} />
              Ovaj period
            </span>
            <span className="inline-flex items-center gap-2">
              <LineKey className="bg-forest-900/25" />
              Prethodni period
            </span>
          </div>
        ) : null}

        <div
          ref={plotRef}
          role="group"
          tabIndex={0}
          aria-label={`Grafikon: ${lowerFirst(metricName)} po ${isMonth ? 'mesecima' : 'danima'}. Strelicama levo i desno birate ${isMonth ? 'mesec' : 'dan'}.`}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          className={`relative h-48 rounded-xl sm:h-64 lg:h-72 ${ADMIN.focus}`}
        >
          {ready ? (
            <svg
              ref={svgRef}
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              className="absolute inset-0 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES_COLOR} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={SERIES_COLOR} stopOpacity={0} />
                </linearGradient>
              </defs>

              {ticks.map((tick) => {
                const y = r2(yAt(tick))
                return (
                  <g key={tick}>
                    <line
                      x1={0}
                      x2={width}
                      y1={y}
                      y2={y}
                      strokeWidth={1}
                      className={tick === 0 ? 'stroke-forest-900/[0.14]' : 'stroke-forest-900/[0.07]'}
                    />
                    {maxValue > 0 ? (
                      <text x={plotLeft} y={y - 6} className="fill-forest-900/60 text-[11px]">
                        {compactTicks ? compactNumber(tick) : formatNumber(tick)}
                      </text>
                    ) : null}
                  </g>
                )
              })}

              {xLabels.map((label) => (
                <text
                  key={label.i}
                  x={r2(xAt(label.i))}
                  y={plotBottom + 19}
                  textAnchor={label.anchor}
                  className="fill-forest-900/60 text-[11px]"
                >
                  {bucketLabelShort(series[label.i].key, bucket)}
                </text>
              ))}

              {previousPath ? (
                <path
                  d={previousPath}
                  fill="none"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="stroke-forest-900/25"
                />
              ) : null}

              {areaPath ? (
                <motion.path
                  key={`area:${animationKey}`}
                  d={areaPath}
                  fill={`url(#${gradientId})`}
                  initial={reduce ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.2, ease: EASE_OUT }}
                />
              ) : null}

              {linePath && total > 0 ? (
                <motion.path
                  key={`line:${animationKey}`}
                  d={linePath}
                  fill="none"
                  stroke={SERIES_COLOR}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  initial={reduce ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.9, ease: EASE_OUT }}
                />
              ) : null}

              {total > 0 && active !== n - 1 ? (
                <circle
                  cx={r2(xAt(n - 1))}
                  cy={r2(yAt(valueOf(series[n - 1])))}
                  r={4}
                  fill={SERIES_COLOR}
                  stroke={SURFACE_COLOR}
                  strokeWidth={2}
                />
              ) : null}

              {activePoint ? (
                <g>
                  <line
                    x1={r2(activeX)}
                    x2={r2(activeX)}
                    y1={plotTop - 8}
                    y2={plotBottom}
                    strokeWidth={1}
                    className="stroke-forest-900/25"
                  />
                  {hasPrevious ? (
                    <circle
                      cx={r2(activeX)}
                      cy={r2(yAt(previousOf(activePoint)))}
                      r={3.5}
                      stroke={SURFACE_COLOR}
                      strokeWidth={2}
                      className="fill-forest-900/65"
                    />
                  ) : null}
                  <circle
                    cx={r2(activeX)}
                    cy={r2(yAt(valueOf(activePoint)))}
                    r={5}
                    fill={SERIES_COLOR}
                    stroke={SURFACE_COLOR}
                    strokeWidth={2}
                  />
                </g>
              ) : null}

              <rect
                x={0}
                y={0}
                width={width}
                height={plotBottom}
                fill="transparent"
                style={{ touchAction: 'pan-y' }}
                onPointerMove={onPointerMove}
                onPointerDown={onPointerMove}
                onPointerLeave={onPointerLeave}
              />
            </svg>
          ) : null}

          {ready && !anyOrders ? (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center px-6 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-leaf-100 text-leaf-700">
                <LineChart className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-forest-900">Još nema porudžbina u ovom periodu</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-forest-900/65">
                Grafikon se popunjava sam čim stignu porudžbine.
              </p>
            </div>
          ) : null}

          {activePoint ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 z-10 rounded-2xl bg-white px-3.5 py-3 shadow-lift ring-1 ring-forest-900/[0.08]"
              style={{ left: tooltipLeft, width: Math.min(TOOLTIP_WIDTH, width) }}
            >
              <p className="text-xs font-semibold text-forest-900/75">{bucketLabelLong(activePoint.key, bucket)}</p>
              <p className="mt-1.5 flex items-center gap-2">
                <LineKey color={SERIES_COLOR} />
                <span className="text-base font-semibold text-forest-900">{formatValue(valueOf(activePoint))}</span>
              </p>
              <p className="mt-0.5 pl-6 text-xs text-forest-900/65">
                {metric === 'revenue' ? ordersLabel(activePoint.orders) : formatRsd(activePoint.revenue)}
              </p>
              {hasPrevious ? (
                <div className="mt-2 border-t border-forest-900/[0.08] pt-2">
                  <p className="flex items-center gap-2">
                    <LineKey className="bg-forest-900/25" />
                    <span className="text-sm font-semibold text-forest-900">
                      {formatValue(previousOf(activePoint))}
                    </span>
                  </p>
                  <p className="mt-0.5 pl-6 text-xs text-forest-900/60">{previousLabel(activePoint.key)}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <p className="sr-only" aria-live="polite">
          {liveText}
        </p>

        <details className="mt-4 max-sm:hidden">
          <summary
            className={`inline-flex cursor-pointer select-none items-center rounded-lg text-sm font-semibold text-forest-900/75 transition hover:text-forest-900 ${ADMIN.focus}`}
          >
            Prikaži podatke u tabeli
          </summary>
          <div className={`${ADMIN.tableWrap} mt-3 max-h-80 overflow-auto`}>
            <table className={ADMIN.table}>
              <caption className="sr-only">
                Poručeno i broj porudžbina po {isMonth ? 'mesecima' : 'danima'}, {option.long}, uz isti deo prethodnog perioda
              </caption>
              <thead>
                <tr>
                  <th scope="col" className={ADMIN.th}>
                    {isMonth ? 'Mesec' : 'Dan'}
                  </th>
                  <th scope="col" className={`${ADMIN.th} text-right`}>
                    Poručeno
                  </th>
                  <th scope="col" className={`${ADMIN.th} text-right`}>
                    Porudžbine
                  </th>
                  <th scope="col" className={`${ADMIN.th} text-right`}>
                    Prethodni period: poručeno
                  </th>
                  <th scope="col" className={`${ADMIN.th} text-right`}>
                    Prethodni period: porudžbine
                  </th>
                </tr>
              </thead>
              <tbody>
                {series
                  .slice()
                  .reverse()
                  .map((p) => (
                    <tr key={p.key} className={ADMIN.tr}>
                      <th scope="row" className={`${ADMIN.td} whitespace-nowrap text-left font-medium`}>
                        {bucketLabelLong(p.key, bucket)}
                      </th>
                      <td className={`${ADMIN.td} ${ADMIN.num} whitespace-nowrap text-right`}>{formatRsd(p.revenue)}</td>
                      <td className={`${ADMIN.td} ${ADMIN.num} text-right`}>{formatNumber(p.orders)}</td>
                      <td className={`${ADMIN.td} ${ADMIN.num} whitespace-nowrap text-right`}>
                        {formatRsd(p.prevRevenue)}
                      </td>
                      <td className={`${ADMIN.td} ${ADMIN.num} text-right`}>{formatNumber(p.prevOrders)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  )
}
