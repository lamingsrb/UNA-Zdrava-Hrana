'use client'

// Toplotna mapa: u koje dane u nedelji i u koje sate stižu porudžbine (beogradsko vreme). Jedna
// boja, svetlije = manje; polje se bira mišem, dodirom ili strelicama, a brojevi su i u tabeli.
import { CalendarClock } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ADMIN } from '@/components/admin/ui'
import type { StatsPeriod } from '@/lib/shop/admin/stats'
import { formatNumber } from '@/lib/shop/format'
import {
  capitalize,
  formatShare,
  hourRange,
  ordersLabel,
  periodOption,
  weekdayInstrumental,
  WEEKDAYS_LONG,
  WEEKDAYS_SHORT,
} from './format'
import { useSafeId } from './primitives'

/** 0 = nema porudžbina, 1–5 = rastuća gustina (jedna nijansa, raste neprozirnost) */
const LEVELS = [
  'bg-forest-900/[0.045]',
  'bg-leaf-200',
  'bg-leaf-300',
  'bg-leaf-500',
  'bg-leaf-700',
  'bg-leaf-900',
]
const DAYS = 7
const HOURS = 24
/** visina n redova: polje (--cell, zavisi od širine ekrana) i razmak od 2 px */
const rows = (n: number) => `${n} * (var(--cell) + 2px)`
const LABEL_COLUMN = '2.25rem'

interface Cell {
  d: number
  h: number
}

export function Heatmap({
  heatmap,
  period,
  className = '',
}: {
  /** [dan 0 = ponedeljak … 6 = nedelja][sat 0–23] */
  heatmap: number[][]
  period: StatsPeriod
  className?: string
}) {
  const titleId = useSafeId('heatmap-title')
  const [cell, setCell] = useState<Cell | null>(null)
  const [fromKeyboard, setFromKeyboard] = useState(false)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const option = periodOption(period)

  const valueAt = (d: number, h: number): number => {
    const row = heatmap[d]
    const v = row ? row[h] : 0
    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0
  }

  let max = 0
  let total = 0
  let peak: Cell | null = null
  let peakValue = 0
  const dayTotals: number[] = []
  for (let d = 0; d < DAYS; d++) {
    let dayTotal = 0
    for (let h = 0; h < HOURS; h++) {
      const v = valueAt(d, h)
      dayTotal += v
      total += v
      if (v > max) max = v
      if (v > peakValue) {
        peakValue = v
        peak = { d, h }
      }
    }
    dayTotals.push(dayTotal)
  }
  const empty = total === 0

  const level = (v: number): number => {
    if (v <= 0 || max <= 0) return 0
    return Math.max(1, Math.min(5, Math.ceil((v / max) * 5)))
  }

  // dodir van mape zatvara oblačić
  useEffect(() => {
    if (cell === null) return
    const onDown = (event: PointerEvent) => {
      const el = gridRef.current
      if (el && event.target instanceof Node && el.contains(event.target)) return
      setCell(null)
      setFromKeyboard(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [cell])

  const pickAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const h = Math.max(0, Math.min(HOURS - 1, Math.floor((x / rect.width) * HOURS)))
    const d = Math.max(0, Math.min(DAYS - 1, Math.floor((y / rect.height) * DAYS)))
    if (!cell || cell.d !== d || cell.h !== h) setCell({ d, h })
    setFromKeyboard(false)
  }

  const onPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    setCell(null)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const start: Cell = cell || peak || { d: 0, h: 0 }
    let next: Cell
    switch (event.key) {
      case 'ArrowLeft':
        next = cell ? { d: start.d, h: Math.max(0, start.h - 1) } : start
        break
      case 'ArrowRight':
        next = cell ? { d: start.d, h: Math.min(HOURS - 1, start.h + 1) } : start
        break
      case 'ArrowUp':
        next = cell ? { d: Math.max(0, start.d - 1), h: start.h } : start
        break
      case 'ArrowDown':
        next = cell ? { d: Math.min(DAYS - 1, start.d + 1), h: start.h } : start
        break
      case 'Home':
        next = { d: start.d, h: 0 }
        break
      case 'End':
        next = { d: start.d, h: HOURS - 1 }
        break
      case 'Escape':
        if (cell) {
          event.preventDefault()
          setCell(null)
          setFromKeyboard(false)
        }
        return
      default:
        return
    }
    event.preventDefault()
    setCell(next)
    setFromKeyboard(true)
  }

  const onBlur = () => {
    if (fromKeyboard) {
      setCell(null)
      setFromKeyboard(false)
    }
  }

  const activeValue = cell ? valueAt(cell.d, cell.h) : 0
  const cellTitle = (c: Cell) => `${capitalize(WEEKDAYS_LONG[c.d])}, ${hourRange(c.h)}`
  const liveText = fromKeyboard && cell ? `${cellTitle(cell)}: ${ordersLabel(activeValue)}` : ''

  // oblačić: iznad polja (ispod za prva dva reda), poravnat da ne izlazi van kartice
  let tooltipStyle: { left: string; top: string; transform: string } | null = null
  if (cell) {
    const below = cell.d < 2
    const tx = cell.h < 4 ? '-16px' : cell.h > HOURS - 5 ? 'calc(-100% + 16px)' : '-50%'
    const ty = below ? '0' : '-100%'
    tooltipStyle = {
      left: `calc(${LABEL_COLUMN} + (100% - ${LABEL_COLUMN}) * ${(cell.h + 0.5) / HOURS})`,
      top: below ? `calc(${rows(cell.d + 1)} + 4px)` : `calc(${rows(cell.d)} - 4px)`,
      transform: `translate(${tx}, ${ty})`,
    }
  }

  return (
    <section aria-labelledby={titleId} className={`${ADMIN.card} flex flex-col [--cell:1.875rem] sm:[--cell:1.5rem] xl:[--cell:2.25rem] ${className}`}>
      <header className="px-5 pt-5 sm:px-6 sm:pt-6">
        <h2 id={titleId} className="text-lg font-extrabold tracking-tight text-forest-900">
          Kada kupci poručuju
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-forest-900/65">
          {empty || !peak
            ? `Porudžbine u ${option.long} po danu u nedelji i satu (beogradsko vreme).`
            : `Najviše porudžbina stiže ${weekdayInstrumental(peak.d)} između ${peak.h} i ${peak.h + 1} h, ${ordersLabel(peakValue)} u ${option.long}.`}
        </p>
      </header>

      <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
        <div
          role="group"
          tabIndex={0}
          aria-label="Porudžbine po danu u nedelji i satu. Strelicama birate polje."
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          className={`relative rounded-xl ${ADMIN.focus}`}
        >
          <div
            className="grid gap-[2px]"
            style={{ gridTemplateColumns: `${LABEL_COLUMN} repeat(${HOURS}, minmax(0, 1fr))` }}
            aria-hidden="true"
          >
            {WEEKDAYS_SHORT.map((dayLabel, d) => (
              <DayRow
                key={dayLabel}
                label={dayLabel}
                cells={(() => {
                  const row: { h: number; className: string; active: boolean }[] = []
                  for (let h = 0; h < HOURS; h++) {
                    row.push({
                      h,
                      className: LEVELS[level(valueAt(d, h))],
                      active: cell !== null && cell.d === d && cell.h === h,
                    })
                  }
                  return row
                })()}
              />
            ))}
            <span />
            {Array.from({ length: HOURS }, (_, h) => (
              <span
                key={h}
                className={`pt-1 text-[10px] tabular-nums text-forest-900/60 ${
                  h % 6 === 0 ? '' : h % 3 === 0 ? 'hidden sm:block' : 'invisible'
                }`}
              >
                {h % 3 === 0 ? h : ''}
              </span>
            ))}
          </div>

          <div
            ref={gridRef}
            className="absolute right-0 top-0"
            style={{ left: LABEL_COLUMN, height: `calc(${rows(DAYS)} - 2px)`, touchAction: 'pan-y' }}
            onPointerMove={pickAt}
            onPointerDown={pickAt}
            onPointerLeave={onPointerLeave}
          />

          {empty ? (
            <div
              className="pointer-events-none absolute right-0 top-0 grid place-items-center px-4 text-center"
              style={{ left: LABEL_COLUMN, height: `calc(${rows(DAYS)} - 2px)` }}
            >
              <div className="max-w-sm rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-forest-900/[0.08] backdrop-blur">
                <p className="flex items-center justify-center gap-2 text-sm font-semibold text-forest-900">
                  <CalendarClock className="h-4 w-4 text-leaf-700" aria-hidden="true" />
                  Još nema podataka
                </p>
                <p className="mt-1 text-xs leading-relaxed text-forest-900/65">
                  Kada stignu porudžbine, ovde ćete videti u koje dane i sate kupci najčešće poručuju.
                </p>
              </div>
            </div>
          ) : null}

          {cell && tooltipStyle ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-10 w-max max-w-[220px] rounded-2xl bg-white px-3.5 py-2.5 shadow-lift ring-1 ring-forest-900/[0.08]"
              style={tooltipStyle}
            >
              <p className="text-xs font-semibold text-forest-900/75">{cellTitle(cell)}</p>
              <p className="mt-1 text-sm font-semibold text-forest-900">{ordersLabel(activeValue)}</p>
              {total > 0 ? (
                <p className="text-xs text-forest-900/60">{formatShare(activeValue, total)} svih u periodu</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <p className="sr-only" aria-live="polite">
          {liveText}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-forest-900/60" aria-hidden="true">
            <span>Manje</span>
            <span className="flex gap-[2px]">
              {LEVELS.map((levelClass) => (
                <span key={levelClass} className={`h-3 w-4 rounded-[3px] ${levelClass}`} />
              ))}
            </span>
            <span>Više</span>
          </div>
          <details className="w-full max-sm:hidden sm:w-auto">
            <summary
              className={`inline-flex cursor-pointer select-none items-center rounded-lg text-sm font-semibold text-forest-900/75 transition hover:text-forest-900 ${ADMIN.focus}`}
            >
              Prikaži podatke u tabeli
            </summary>
            <div className={`${ADMIN.tableWrap} mt-3 overflow-x-auto`}>
              <table className={ADMIN.table}>
                <caption className="sr-only">
                  Broj porudžbina po danu u nedelji i satu, {option.long}
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={ADMIN.th}>
                      Dan
                    </th>
                    {Array.from({ length: HOURS }, (_, h) => (
                      <th key={h} scope="col" className={`${ADMIN.th} text-right`}>
                        {h} h
                      </th>
                    ))}
                    <th scope="col" className={`${ADMIN.th} text-right`}>
                      Ukupno
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {WEEKDAYS_LONG.map((dayName, d) => (
                    <tr key={dayName} className={ADMIN.tr}>
                      <th scope="row" className={`${ADMIN.td} whitespace-nowrap text-left font-medium`}>
                        {capitalize(dayName)}
                      </th>
                      {Array.from({ length: HOURS }, (_, h) => (
                        <td key={h} className={`${ADMIN.td} ${ADMIN.num} text-right`}>
                          {formatNumber(valueAt(d, h))}
                        </td>
                      ))}
                      <td className={`${ADMIN.td} ${ADMIN.num} text-right font-semibold`}>
                        {formatNumber(dayTotals[d])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </div>
    </section>
  )
}

function DayRow({
  label,
  cells,
}: {
  label: string
  cells: { h: number; className: string; active: boolean }[]
}) {
  return (
    <>
      <span className="flex h-[var(--cell)] items-center text-[11px] font-semibold text-forest-900/60">{label}</span>
      {cells.map((c) => (
        <span
          key={c.h}
          className={`h-[var(--cell)] rounded-[4px] ${c.className} ${c.active ? 'ring-2 ring-inset ring-forest-900' : ''}`}
        />
      ))}
    </>
  )
}
