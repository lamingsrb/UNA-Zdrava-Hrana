'use client'

// Zajednička animacija za ekrane operacija (poštuje "smanji pokrete" u sistemu).
import { animate, motion, useReducedMotion, type MotionProps } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatNumber, formatRsd } from '@/lib/shop/format'

export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

/** Broj koji "odbrojava" do vrednosti (1 s). Čitač ekrana dobija samo konačnu vrednost. */
export function CountUp({
  value,
  format = 'number',
  className = '',
}: {
  value: number
  format?: 'number' | 'rsd'
  className?: string
}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(0)
  const currentRef = useRef(0)

  useEffect(() => {
    if (reduce) {
      currentRef.current = value
      setShown(value)
      return
    }
    const controls = animate(currentRef.current, value, {
      duration: 1.0,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        currentRef.current = latest
        setShown(Math.round(latest))
      },
      onComplete: () => {
        currentRef.current = value
        setShown(value)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  const text = format === 'rsd' ? formatRsd(shown) : formatNumber(shown)
  const finalText = format === 'rsd' ? formatRsd(value) : formatNumber(value)
  return (
    <span className={`tabular-nums ${className}`}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{finalText}</span>
    </span>
  )
}

/** Blago pojavljivanje odozdo. */
export function Reveal({
  children,
  delay = 0,
  className,
  y = 12,
}: {
  children: ReactNode
  delay?: number
  className?: string
  y?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.55, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  )
}

/** Props za stavku liste koja se pojavljuje redom (najviše ~12 koraka kašnjenja). */
export function itemMotion(
  reduce: boolean | null,
  index: number,
): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  if (reduce) return { initial: false, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, delay: Math.min(index, 12) * 0.035, ease: EASE_OUT },
  }
}
