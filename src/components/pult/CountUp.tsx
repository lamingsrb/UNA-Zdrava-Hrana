'use client'

// Broj koji se kratko „odbrojava" do nove vrednosti — pokret samo kad se broj zaista promeni.
// Pre učitavanja prikazuje tačkicu, nikad lažnu nulu.
import { animate, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function CountUp({ value, className = '' }: { value: number | null; className?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState<number | null>(value)
  const shownRef = useRef<number | null>(value)

  useEffect(() => {
    if (value === null) {
      shownRef.current = null
      setShown(null)
      return
    }
    const from = shownRef.current
    // prvo pojavljivanje i smanjen pokret: odmah tačan broj
    if (from === null || reduce || from === value) {
      shownRef.current = value
      setShown(value)
      return
    }
    const controls = animate(from, value, {
      duration: 0.6,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        const rounded = Math.round(latest)
        shownRef.current = rounded
        setShown(rounded)
      },
      onComplete: () => {
        shownRef.current = value
        setShown(value)
      },
    })
    return () => controls.stop()
  }, [value, reduce])

  return <span className={`tabular-nums ${className}`}>{shown === null ? '·' : shown}</span>
}
