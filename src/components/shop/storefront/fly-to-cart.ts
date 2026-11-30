// Samo za klijentske komponente: animacija "listić leti u korpu" posle dodavanja artikla.
// Cilj je prvi vidljivi [data-cart-target] (traka prodavnice → donja traka na telefonu → zaglavlje).
// Uz smanjene pokrete nema leta — samo signal da dugme korpe kratko "skoči".

export const CART_BUMP_EVENT = 'una:cart-bump'

const TARGET_ORDER = ['toolbar', 'mobile-bar', 'header']
const SIZE = 30

const LEAF_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>' +
  '<path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>'

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function visibleRect(el: HTMLElement): DOMRect | null {
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= window.innerHeight || rect.left >= window.innerWidth) return null
  const style = window.getComputedStyle(el)
  if (style.visibility === 'hidden' || style.opacity === '0') return null
  return rect
}

function findTargetRect(): DOMRect | null {
  for (let t = 0; t < TARGET_ORDER.length; t++) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-cart-target="${TARGET_ORDER[t]}"]`)
    for (let i = 0; i < nodes.length; i++) {
      const rect = visibleRect(nodes[i])
      if (rect) return rect
    }
  }
  return null
}

export function bumpCart(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CART_BUMP_EVENT))
}

/** Pokreće let od dugmeta do korpe; po sletanju javlja CART_BUMP_EVENT. */
export function flyToCart(source: Element | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (!source || prefersReducedMotion()) {
    bumpCart()
    return
  }
  const from = source.getBoundingClientRect()
  const to = findTargetRect()
  if (!to || from.width <= 0 || from.height <= 0) {
    bumpCart()
    return
  }

  const dot = document.createElement('span')
  if (typeof dot.animate !== 'function') {
    bumpCart()
    return
  }
  dot.setAttribute('aria-hidden', 'true')
  dot.className = 'bg-leaf-600 text-cream-50 shadow-lift ring-2 ring-cream-50'
  dot.style.cssText =
    `position:fixed;left:0;top:0;z-index:95;width:${SIZE}px;height:${SIZE}px;border-radius:9999px;` +
    'display:flex;align-items:center;justify-content:center;pointer-events:none;will-change:transform,opacity;'
  dot.innerHTML = LEAF_SVG

  const half = SIZE / 2
  const sx = from.left + from.width / 2 - half
  const sy = from.top + from.height / 2 - half
  const tx = to.left + to.width / 2 - half
  const ty = to.top + to.height / 2 - half
  // luk: preko sredine, malo iznad više tačke
  const mx = sx + (tx - sx) * 0.55
  const my = Math.min(sy, ty) - Math.min(140, Math.abs(tx - sx) * 0.25 + 60)

  document.body.appendChild(dot)
  let finished = false
  const done = () => {
    if (finished) return
    finished = true
    if (dot.parentNode) dot.parentNode.removeChild(dot)
    bumpCart()
  }
  try {
    const animation = dot.animate(
      [
        { transform: `translate(${sx}px, ${sy}px) scale(0.5)`, opacity: 0 },
        { transform: `translate(${sx}px, ${sy - 12}px) scale(1.05)`, opacity: 1, offset: 0.14 },
        { transform: `translate(${mx}px, ${my}px) scale(0.9)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${tx}px, ${ty}px) scale(0.4)`, opacity: 0.35 },
      ],
      { duration: 760, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'forwards' },
    )
    animation.onfinish = done
    animation.oncancel = done
    window.setTimeout(done, 1200)
  } catch {
    done()
  }
}
