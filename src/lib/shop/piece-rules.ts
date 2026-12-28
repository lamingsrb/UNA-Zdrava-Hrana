// Količina robe koja se prodaje na komad: korak, najmanje i najviše. Isto pravilo važi u izlogu, u korpi
// i pri slanju porudžbine, pa roba koja ide po 6 ne može da se poruči u 7 komada.

export interface PieceRules {
  step: number
  min: number
  max: number
}

export function pieceRules(qtyStep: number | null, minQty: number | null, maxPerOrder: number | null): PieceRules {
  const step = Math.max(1, Math.round(qtyStep || 1))
  const min = Math.max(1, Math.ceil(Math.max(1, minQty || 1) / step - 1e-9)) * step
  const max = Math.max(min, Math.floor((maxPerOrder || min) / step + 1e-9) * step)
  return { step, min, max }
}

/** Najbliža dozvoljena količina. */
export function fitPieces(value: number, rules: PieceRules): number {
  const next = Math.round(value / rules.step) * rules.step
  return Math.min(rules.max, Math.max(rules.min, next))
}

export function isPieceQuantity(value: number, rules: PieceRules): boolean {
  return Number.isInteger(value) && value % rules.step === 0
}
