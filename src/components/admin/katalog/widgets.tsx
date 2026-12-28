'use client'
// Traka učitavanja kataloga.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

/** Tanka traka na vrhu liste dok traje učitavanje. */
export function LoadingBar({ active, className = '' }: { active: boolean; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <div className={`relative h-0.5 overflow-hidden rounded-full ${className}`} aria-hidden="true">
      <AnimatePresence>
        {active ? (
          <motion.div
            key="bar"
            className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-leaf-600"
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
