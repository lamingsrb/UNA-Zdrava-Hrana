// Zajednički pokreti ekrana Kontrolne table (poštuju „smanji pokrete” u sistemu).
import type { MotionProps } from 'framer-motion'

export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

/** Stavke liste se pojavljuju redom; posle osme bez čekanja. */
export function itemMotion(reduce: boolean | null, index: number): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  if (reduce) return { initial: false, animate: { opacity: 1, y: 0 }, transition: { duration: 0 } }
  return {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.22, delay: Math.min(index, 8) * 0.02, ease: EASE_OUT },
  }
}
