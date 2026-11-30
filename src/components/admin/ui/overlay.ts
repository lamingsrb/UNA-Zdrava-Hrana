'use client'

// Zajednička logika preklopnih prozora (Modal, Drawer): Escape samo za gornji prozor,
// zadržavanje fokusa (Tab), zaključavanje skrola i vraćanje fokusa po zatvaranju.
import { useEffect, useRef, useState, type RefObject } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const stack: number[] = []
let sequence = 0
let lockCount = 0
let savedOverflow = ''
let savedPaddingRight = ''

function isTop(id: number): boolean {
  return stack.length > 0 && stack[stack.length - 1] === id
}

export interface OverlayOptions {
  onClose: () => void
  containerRef: RefObject<HTMLElement>
  /** element koji dobija fokus pri otvaranju; inače [data-autofocus] ili sam prozor */
  initialFocusRef?: RefObject<HTMLElement>
  closeOnEscape?: boolean
}

export function useOverlay(open: boolean, options: OverlayOptions): void {
  const onCloseRef = useRef(options.onClose)
  onCloseRef.current = options.onClose
  const { containerRef, initialFocusRef } = options
  const closeOnEscape = options.closeOnEscape !== false

  useEffect(() => {
    if (!open) return
    sequence += 1
    const id = sequence
    stack.push(id)
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null

    if (lockCount === 0) {
      const scrollbar = window.innerWidth - document.documentElement.clientWidth
      savedOverflow = document.body.style.overflow
      savedPaddingRight = document.body.style.paddingRight
      document.body.style.overflow = 'hidden'
      if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`
    }
    lockCount += 1

    const focusTimer = window.setTimeout(() => {
      const node = containerRef.current
      if (!node) return
      const target =
        (initialFocusRef && initialFocusRef.current) || node.querySelector<HTMLElement>('[data-autofocus]') || node
      target.focus({ preventScroll: true })
    }, 40)

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop(id)) return
      if (event.key === 'Escape') {
        if (!closeOnEscape) return
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const node = containerRef.current
      if (!node) return
      const all = node.querySelectorAll<HTMLElement>(FOCUSABLE)
      const items: HTMLElement[] = []
      for (let i = 0; i < all.length; i += 1) {
        const el = all[i]
        if (el.offsetParent !== null || el === document.activeElement) items.push(el)
      }
      if (items.length === 0) {
        event.preventDefault()
        node.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const inside = active instanceof Node && node.contains(active)
      if (event.shiftKey) {
        if (!inside || active === first || active === node) {
          event.preventDefault()
          last.focus()
        }
      } else if (!inside || active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      const index = stack.indexOf(id)
      if (index >= 0) stack.splice(index, 1)
      lockCount = Math.max(0, lockCount - 1)
      if (lockCount === 0) {
        document.body.style.overflow = savedOverflow
        document.body.style.paddingRight = savedPaddingRight
      }
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true })
    }
  }, [open, closeOnEscape, containerRef, initialFocusRef])
}

/** true posle prvog renderovanja u pregledaču (za createPortal). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}
