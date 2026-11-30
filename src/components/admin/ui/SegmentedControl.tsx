'use client'

// Izbor jedne od nekoliko opcija (filteri, kartice). Animirani "klizač" ispod izabrane opcije.
// Tastatura: strelice levo/desno (i Home/End) menjaju izbor, kao radio grupa.
import { motion, useReducedMotion } from 'framer-motion'
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useUiTheme, type UiTheme } from './theme'

export interface SegmentOption<V extends string> {
  value: V
  label: ReactNode
  /** broj stavki (prikazuje se kao značka) */
  count?: number | null
  icon?: ReactNode
}

export interface SegmentedControlProps<V extends string> {
  value: V
  onChange: (value: V) => void
  options: SegmentOption<V>[]
  ariaLabel: string
  size?: 'sm' | 'md'
  className?: string
  theme?: UiTheme
}

const SKIN: Record<UiTheme, { track: string; idle: string; active: string; pill: string; count: string; countActive: string }> = {
  dark: {
    track: 'bg-forest-950/60 ring-cream-100/10',
    idle: 'text-cream-200/70 hover:text-cream-50',
    active: 'text-forest-950',
    pill: 'bg-leaf-400 shadow-glow-leaf',
    count: 'bg-cream-100/10 text-cream-200/80',
    countActive: 'bg-forest-950/15 text-forest-950',
  },
  light: {
    track: 'bg-white ring-ink/10 shadow-soft',
    idle: 'text-ink/60 hover:text-ink',
    active: 'text-cream-50',
    pill: 'bg-forest-800',
    count: 'bg-ink/[0.07] text-ink/70',
    countActive: 'bg-cream-50/20 text-cream-50',
  },
}

export function SegmentedControl<V extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = 'md',
  className = '',
  theme,
}: SegmentedControlProps<V>) {
  const ctxTheme = useUiTheme()
  const skin = SKIN[theme || ctxTheme]
  const layoutId = useId()
  const reduce = useReducedMotion()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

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

  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1 ring-1 ring-inset [scrollbar-width:none] ${skin.track} ${className}`}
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
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`relative inline-flex shrink-0 select-none items-center rounded-xl font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-300 ${pad} ${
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
            </span>
          </button>
        )
      })}
    </div>
  )
}
