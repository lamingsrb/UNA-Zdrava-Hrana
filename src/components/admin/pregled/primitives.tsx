'use client'

// Zajednički delovi Pregleda: broj koji odbrojava do vrednosti, promena prema prethodnom periodu,
// mini-grafikon, prsten napretka, trakasta lista i podeljena traka. Tekst je uvek u bojama teksta
// kontrolne table; boja serije je samo na oznakama (linija, traka, tačka).
import { animate, motion, useReducedMotion } from 'framer-motion'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ADMIN } from '@/components/admin/ui'
import { formatDeltaPercent, formatShare, SERIES_COLOR, SURFACE_COLOR } from './format'

export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

/** id bezbedan za SVG url(#…) i aria reference (useId vraća dvotačke) */
export function useSafeId(prefix: string): string {
  const raw = useId()
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`
}

// ---------------------------------------------------------------- kriva

export interface ChartPoint {
  x: number
  y: number
}

function fx(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/**
 * Monotona kubna kriva (Fritsch–Carlson): glatka, ali nikad ne "prebacuje" preko tačaka — linija
 * ne pada ispod nule i ne izmišlja vrhove kojih u podacima nema.
 */
export function monotonePath(points: ChartPoint[]): string {
  const n = points.length
  if (n === 0) return ''
  if (n === 1) return `M${fx(points[0].x)},${fx(points[0].y)}`
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const h = points[i + 1].x - points[i].x
    dx.push(h)
    slope.push(h === 0 ? 0 : (points[i + 1].y - points[i].y) / h)
  }
  const tangent: number[] = [slope[0]]
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]
    const b = slope[i]
    if (a * b <= 0) {
      tangent.push(0)
    } else {
      const w1 = 2 * dx[i] + dx[i - 1]
      const w2 = dx[i] + 2 * dx[i - 1]
      tangent.push((w1 + w2) / (w1 / a + w2 / b))
    }
  }
  tangent.push(slope[n - 2])
  let d = `M${fx(points[0].x)},${fx(points[0].y)}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d +=
      `C${fx(points[i].x + h)},${fx(points[i].y + tangent[i] * h)},` +
      `${fx(points[i + 1].x - h)},${fx(points[i + 1].y - tangent[i + 1] * h)},` +
      `${fx(points[i + 1].x)},${fx(points[i + 1].y)}`
  }
  return d
}

// ---------------------------------------------------------------- broj koji odbrojava

/**
 * Prvi put odmah prikazuje tačan broj (i pre nego što se JavaScript učita), a posle promene odbrojava
 * od prethodne vrednosti do nove. Čitač ekrana odmah dobija konačnu vrednost.
 */
export function AnimatedNumber({
  value,
  format,
  className = '',
}: {
  value: number | null
  format: (n: number) => string
  className?: string
}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState<number | null>(value !== null && isFinite(value) ? value : null)
  const shownRef = useRef<number | null>(shown)

  useEffect(() => {
    if (value === null || !isFinite(value)) {
      shownRef.current = null
      setShown(null)
      return
    }
    const from = shownRef.current
    if (reduce || from === null || from === value) {
      shownRef.current = value
      setShown(value)
      return
    }
    const controls = animate(from, value, {
      duration: 0.7,
      ease: EASE_OUT,
      onUpdate: (latest: number) => {
        shownRef.current = latest
        setShown(latest)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  const known = value !== null && isFinite(value)
  return (
    <span className={className}>
      <span aria-hidden="true">{shown === null ? '—' : format(shown)}</span>
      <span className="sr-only">{known && value !== null ? format(value) : 'nepoznato'}</span>
    </span>
  )
}

// ---------------------------------------------------------------- promena prema prethodnom periodu

export function DeltaPill({ delta, className = '' }: { delta: number | null; className?: string }) {
  if (delta === null || !isFinite(delta)) {
    return (
      <span
        title="Nema podataka za prethodni period"
        className={`inline-flex items-center rounded-full bg-forest-900/[0.045] px-2 py-0.5 text-xs font-semibold text-forest-900/60 ${className}`}
      >
        <span aria-hidden="true">—</span>
        <span className="sr-only">Nema podataka za poređenje sa prethodnim periodom</span>
      </span>
    )
  }
  const neutral = Math.abs(delta) < 0.005
  const up = !neutral && delta > 0
  const Icon = neutral ? Minus : up ? TrendingUp : TrendingDown
  const tone = neutral
    ? 'bg-forest-900/[0.045] text-forest-900/75'
    : up
      ? 'bg-leaf-100 text-leaf-800'
      : 'bg-rose-100 text-rose-700'
  const text = neutral ? '0%' : formatDeltaPercent(delta)
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12.5px] font-bold tabular-nums ${tone} ${className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">
        {neutral ? 'Bez promene' : up ? `Rast ${text}` : `Pad ${text}`} u odnosu na prethodni period
      </span>
    </span>
  )
}

// ---------------------------------------------------------------- mini-grafikon

/** Ukrasni mini-grafikon (vrednosti su već ispisane pored njega, pa je skriven od čitača ekrana). */
export function Sparkline({ values, className = 'h-9 w-full' }: { values: number[]; className?: string }) {
  const gradientId = useSafeId('spark')
  if (values.length < 2) return <div className={className} aria-hidden="true" />
  let max = 0
  for (const v of values) if (v > max) max = v
  const n = values.length
  const empty = max <= 0
  const points: ChartPoint[] = values.map((v, i) => ({
    x: (i / (n - 1)) * 100,
    y: empty ? 30 : 30 - (Math.max(0, v) / max) * 26,
  }))
  const line = monotonePath(points)
  const last = points[n - 1]
  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        {!empty ? (
          <>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES_COLOR} stopOpacity={0.2} />
                <stop offset="100%" stopColor={SERIES_COLOR} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={`${line}L100,32L0,32Z`} fill={`url(#${gradientId})`} />
          </>
        ) : null}
        <path
          d={line}
          fill="none"
          stroke={empty ? 'currentColor' : SERIES_COLOR}
          className={empty ? 'text-forest-900/35' : undefined}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      {!empty ? (
        <span
          className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${last.x}%`,
            top: `${(last.y / 32) * 100}%`,
            backgroundColor: SERIES_COLOR,
            boxShadow: `0 0 0 2px ${SURFACE_COLOR}`,
          }}
        />
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- prsten napretka

export function ProgressRing({
  value,
  size = 112,
  stroke = 10,
  color = SERIES_COLOR,
  label,
  children,
}: {
  /** 0–1 */
  value: number
  size?: number
  stroke?: number
  color?: string
  /** opis za čitače ekrana */
  label: string
  children?: ReactNode
}) {
  const reduce = useReducedMotion()
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(1, isFinite(value) ? value : 0))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-forest-900/[0.08]" />
        {clamped > 0 ? (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={reduce ? false : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: circumference * (1 - clamped) }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
          />
        ) : null}
      </svg>
      {children ? (
        <div className="absolute inset-0 grid place-items-center text-center" aria-hidden="true">
          {children}
        </div>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------- legenda

/** Ključ linije u legendi i oblačiću (ista boja kao linija). */
export function LineKey({ color, className = '' }: { color?: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-[3px] w-4 shrink-0 rounded-full ${className}`}
      style={color ? { backgroundColor: color } : undefined}
    />
  )
}

/** Kvadratić boje u legendi. */
export function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />
}

// ---------------------------------------------------------------- trakasta lista

export interface BarListItem {
  key: string
  label: ReactNode
  value: number
  valueLabel: ReactNode
  /** sitan tekst desno od trake */
  secondary?: ReactNode
  /** sličica ili ikonica levo */
  leading?: ReactNode
  href?: string | null
  linkTitle?: string
}

/** phoneRows: na telefonu se prikazuje samo toliko prvih redova, da kartica stane na ekran. */
export function BarList({ items, ariaLabel, phoneRows }: { items: BarListItem[]; ariaLabel: string; phoneRows?: number }) {
  const reduce = useReducedMotion()
  let max = 0
  for (const item of items) if (item.value > max) max = item.value
  return (
    <ol aria-label={ariaLabel} className="-mx-2 space-y-0.5">
      {items.map((item, index) => {
        const pct = max > 0 && item.value > 0 ? Math.max(2, (item.value / max) * 100) : 0
        const body = (
          <div className="flex items-center gap-3">
            {item.leading}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-sm font-semibold text-forest-900">{item.label}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-forest-900">{item.valueLabel}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <div className="h-2 min-w-0 flex-1">
                  <motion.div
                    className="h-full rounded-r"
                    style={{ backgroundColor: SERIES_COLOR }}
                    initial={reduce ? false : { width: '0%' }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, ease: EASE_OUT }}
                  />
                </div>
                {item.secondary ? (
                  <span className="shrink-0 text-xs tabular-nums text-forest-900/60">{item.secondary}</span>
                ) : null}
              </div>
            </div>
          </div>
        )
        return (
          <li key={item.key} className={phoneRows && index >= phoneRows ? 'max-sm:hidden' : ''}>
            {item.href ? (
              <Link
                href={item.href}
                title={item.linkTitle}
                className={`block rounded-2xl px-2 py-2 transition hover:bg-forest-900/[0.025] ${ADMIN.focus}`}
              >
                {body}
              </Link>
            ) : (
              <div className="px-2 py-2">{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

// ---------------------------------------------------------------- podeljena traka (deo celine)

export interface SplitSegment {
  key: string
  label: string
  value: number
  color: string
  detail?: ReactNode
  href?: string | null
}

export function SplitBar({
  segments,
  ariaLabel,
  valueLabel,
}: {
  segments: SplitSegment[]
  ariaLabel: string
  valueLabel: (value: number) => string
}) {
  const reduce = useReducedMotion()
  let total = 0
  for (const s of segments) total += Math.max(0, s.value)
  const visible = segments.filter((s) => s.value > 0)
  const description =
    total > 0
      ? segments.map((s) => `${s.label}: ${valueLabel(s.value)} (${formatShare(s.value, total)})`).join(', ')
      : 'još nema podataka'
  return (
    <div>
      <div role="img" aria-label={`${ariaLabel}: ${description}`} className="flex h-3 w-full gap-[2px]">
        {total === 0 ? (
          <div className="h-full w-full rounded bg-forest-900/[0.045]" />
        ) : (
          visible.map((s, i) => (
            <motion.div
              key={s.key}
              className={`h-full min-w-[4px] basis-0 ${i === 0 ? 'rounded-l' : ''} ${i === visible.length - 1 ? 'rounded-r' : ''}`}
              style={{ backgroundColor: s.color }}
              initial={reduce ? false : { flexGrow: 0 }}
              animate={{ flexGrow: s.value }}
              transition={{ duration: 0.9, ease: EASE_OUT }}
            />
          ))
        )}
      </div>
      <ul className="-mx-2 mt-4 space-y-0.5">
        {segments.map((s) => {
          const row = (
            <div className="flex items-center gap-3">
              <Swatch color={s.color} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-forest-900">{s.label}</span>
                {s.detail ? <span className="block text-xs text-forest-900/60">{s.detail}</span> : null}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold tabular-nums text-forest-900">{valueLabel(s.value)}</span>
                <span className="block text-xs tabular-nums text-forest-900/60">{formatShare(s.value, total)}</span>
              </span>
            </div>
          )
          return (
            <li key={s.key}>
              {s.href ? (
                <Link
                  href={s.href}
                  className={`block rounded-2xl px-2 py-2 transition hover:bg-forest-900/[0.025] ${ADMIN.focus}`}
                >
                  {row}
                </Link>
              ) : (
                <div className="px-2 py-2">{row}</div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
