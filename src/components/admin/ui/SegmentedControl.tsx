'use client'

// Izbor jedne od nekoliko opcija (filteri, kartice). Animirani "klizač" ispod izabrane opcije.
// Tastatura: strelice levo/desno (i Home/End) menjaju izbor, kao radio grupa.
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface SegmentOption<V extends string> {
  value: V
  label: ReactNode
  /** broj stavki (prikazuje se kao značka) */
  count?: number | null
  icon?: ReactNode
  /** crvena tačka: u tom delu nešto nije ispravno */
  alert?: boolean
}

export interface SegmentedControlProps<V extends string> {
  value: V
  onChange: (value: V) => void
  options: SegmentOption<V>[]
  ariaLabel: string
  size?: 'sm' | 'md'
  /** kartice strane: na telefonu cela širina, a što ne stane prevlači se prstom od ivice do ivice */
  wide?: boolean
  className?: string
}

const SKIN = {
  track: 'bg-forest-900/[0.045]',
  idle: 'text-forest-900/65 hover:text-forest-900',
  active: 'text-forest-900',
  pill: 'bg-white shadow-soft',
  count: 'bg-forest-900/[0.07] text-forest-900/70',
  countActive: 'bg-leaf-100 text-leaf-800',
} as const

export function SegmentedControl<V extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = 'md',
  wide = false,
  className = '',
}: SegmentedControlProps<V>) {
  const skin = SKIN
  const layoutId = useId()
  const reduce = useReducedMotion()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  // -1: trenutni deo nema svoju karticu (otvara se dugmetom u zaglavlju)
  const activeIndex = options.findIndex((option) => option.value === value)

  // brojevi stižu posle prvog prikaza i menjaju širinu kartica
  const widths = options.map((option) => option.count).join()
  // izabrana kartica je uvek u kadru
  useEffect(() => {
    const box = scroller.current
    const node = refs.current[activeIndex]
    if (!box || !node || box.scrollWidth <= box.clientWidth) return
    box.scrollTo({ left: node.offsetLeft - (box.clientWidth - node.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' })
  }, [activeIndex, reduce, widths])

  const move = (index: number) => {
    const count = options.length
    if (count === 0) return
    const next = ((index % count) + count) % count
    onChange(options[next].value)
    const node = refs.current[next]
    if (node) node.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      move(index + 1)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(index - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      move(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      move(options.length - 1)
    }
  }

  // pet kartica staje na širinu telefona samo sa užim razmakom
  const pad =
    size === 'sm' ? 'min-h-[32px] px-3 text-[13px]' : wide ? `min-h-[42px] text-sm sm:px-3.5 ${options.length > 4 ? 'px-2' : 'px-3'}` : 'min-h-[40px] px-3.5 text-sm'

  const track = (
    <div
      ref={wide ? undefined : scroller}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center rounded-2xl p-1 ${wide && options.length > 4 ? 'gap-0.5 sm:gap-1' : 'gap-1'} ${skin.track} ${
        wide ? 'min-w-full sm:min-w-0' : `max-w-full overflow-x-auto [scrollbar-width:none] ${className}`
      }`}
    >
      {options.map((option, index) => {
        const active = index === activeIndex
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (activeIndex < 0 && index === 0) ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-xl font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 ${pad} ${wide ? 'grow sm:grow-0' : ''} ${
              active ? skin.active : skin.idle
            }`}
          >
            {active ? (
              <motion.span
                layoutId={`segment-${layoutId}`}
                aria-hidden="true"
                className={`absolute inset-0 rounded-xl ${skin.pill}`}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5 [&>svg]:h-4 [&>svg]:w-4">
              {option.icon}
              {option.label}
              {typeof option.count === 'number' ? (
                <span
                  className={`min-w-[1.5rem] rounded-full px-1.5 py-px text-center text-[11px] font-bold tabular-nums ${
                    active ? skin.countActive : skin.count
                  }`}
                >
                  {option.count}
                </span>
              ) : null}
              {option.alert ? <span className="h-2 w-2 rounded-full bg-rose-600" aria-label="Proverite ovaj deo" /> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
  if (!wide) return track
  return (
    <div ref={scroller} className={`relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 ${className}`}>
      {track}
    </div>
  )
}
