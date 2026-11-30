'use client'
// Sitni animirani elementi kataloga: brojač, prsten napretka, blago pojavljivanje, traka učitavanja.
// Svaka animacija poštuje sistemsko podešavanje "smanji pokrete" (prefers-reduced-motion).
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatNumber } from '@/lib/shop/format'

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

export interface CountUpProps {
  value: number
  className?: string
  format?: (value: number) => string
}

/** Broj koji se pri promeni "odbroji" do nove vrednosti (prvi prikaz je odmah konačan). */
export function CountUp({ value, className = '', format = formatNumber }: CountUpProps) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(value)
  const shownRef = useRef(value)

  useEffect(() => {
    const from = shownRef.current
    if (reduce || from === value) {
      shownRef.current = value
      setShown(value)
      return
    }
    const controls = animate(from, value, {
      duration: 0.8,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => {
        shownRef.current = latest
        setShown(latest)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  return <span className={`tabular-nums ${className}`}>{format(Math.round(shown))}</span>
}

export interface ProgressRingProps {
  /** 0..1 */
  value: number
  size?: number
  stroke?: number
  /** opis za čitače ekrana, npr. "72% aktivnih proizvoda ima fotografiju" */
  label?: string
  barClassName?: string
  children?: ReactNode
}

export function ProgressRing({ value, size = 96, stroke = 9, label, barClassName = 'stroke-leaf-400', children }: ProgressRingProps) {
  const reduce = useReducedMotion()
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-cream-100/10" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          className={barClassName}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - clamped) }}
          transition={reduce ? { duration: 0 } : { duration: 1.1, ease: EASE_OUT_EXPO, delay: 0.15 }}
        />
      </svg>
      {children ? (
        <div className="absolute inset-0 grid place-items-center" aria-hidden={label ? true : undefined}>
          {children}
        </div>
      ) : null}
    </div>
  )
}

/** Blago pojavljivanje (bledi + 14 px naviše). Bez pokreta kada je uključeno "smanji pokrete". */
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.5, delay, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.div>
  )
}

/** Tanka traka na vrhu liste dok traje učitavanje. */
export function LoadingBar({ active, className = '' }: { active: boolean; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <div className={`relative h-0.5 overflow-hidden rounded-full ${className}`} aria-hidden="true">
      <AnimatePresence>
        {active ? (
          <motion.div
            key="bar"
            className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-gradient-to-r from-leaf-400 via-leaf-300 to-honey-300"
            initial={{ scaleX: reduce ? 1 : 0, opacity: 1 }}
            animate={{ scaleX: reduce ? 1 : 0.85, opacity: 1 }}
            exit={{ scaleX: 1, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 1.6, ease: EASE_OUT_EXPO }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
