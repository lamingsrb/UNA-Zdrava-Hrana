'use client'

// Jednokratni prikaz privremene lozinke (kupac ili član tima) sa dugmetom za kopiranje.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Copy, KeyRound } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, useToast } from '@/components/admin/ui'
import { EASE_OUT } from './motion'

function selectNode(node: HTMLElement | null): void {
  if (!node || typeof window === 'undefined') return
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(node)
  selection.removeAllRanges()
  selection.addRange(range)
}

function legacyCopy(text: string): boolean {
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    area.style.top = '0'
    area.style.left = '0'
    document.body.appendChild(area)
    area.select()
    const done = document.execCommand('copy')
    document.body.removeChild(area)
    return done
  } catch {
    return false
  }
}

export function OneTimeSecret({
  secret,
  label = 'Privremena lozinka',
  instruction,
  extra,
  className = '',
  testId,
}: {
  secret: string
  label?: string
  /** šta da radite sa lozinkom (kome i kako da je saopštite) */
  instruction: ReactNode
  /** dodatni red iznad lozinke (npr. korisničko ime) */
  extra?: ReactNode
  className?: string
  testId?: string
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const [copied, setCopied] = useState(false)
  const secretRef = useRef<HTMLElement | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    setCopied(false)
  }, [secret])

  const markCopied = () => {
    setCopied(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setCopied(false), 2500)
  }

  const copy = async () => {
    let done = false
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(secret)
        done = true
      }
    } catch {
      done = false
    }
    if (!done) done = legacyCopy(secret)
    if (done) {
      markCopied()
      toast.success('Lozinka je kopirana')
    } else {
      selectNode(secretRef.current)
      toast.info('Lozinka je označena', 'Kopirajte je ručno (dugi pritisak ili Ctrl+C).')
    }
  }

  return (
    <motion.div
      data-testid={testId}
      initial={reduce ? false : { opacity: 0, scale: 0.97, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.45, ease: EASE_OUT }}
      className={`rounded-[24px] bg-honey-50 p-5 ${className}`}
    >
      <div>
        {extra ? <div className="mb-3 text-sm text-forest-900">{extra}</div> : null}
        <p className="text-sm font-semibold text-honey-900">{label}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <code
            ref={(node) => {
              secretRef.current = node
            }}
            className="select-all break-all rounded-2xl bg-white px-4 py-2.5 font-mono text-2xl font-bold tracking-wider text-forest-900"
          >
            {secret}
          </code>
          <Button
            variant={copied ? 'secondary' : 'honey'}
            size="md"
            onClick={copy}
            icon={copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            aria-live="polite"
          >
            {copied ? 'Kopirano' : 'Kopiraj'}
          </Button>
        </div>
        <div className="mt-4 flex gap-3 rounded-2xl bg-white/70 p-3.5">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-honey-800" aria-hidden="true" />
          <div className="space-y-1.5 text-sm leading-relaxed text-forest-900">
            <p className="font-semibold text-forest-900">Prikazuje se samo jednom, pa je sačuvajte pre zatvaranja.</p>
            <div className="text-forest-900/75">{instruction}</div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
