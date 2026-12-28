// Klase dugmadi bez 'use client', bezbedno za Server Components (npr. <Link className={buttonClasses(...)}>).
// Button.tsx je klijentska komponenta; funkcije iz 'use client' modula ne mogu da se pozovu na serveru.
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'honey'
export type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-leaf-700 text-white hover:bg-leaf-800',
  secondary: 'bg-white text-forest-900 ring-1 ring-inset ring-forest-900/15 hover:bg-forest-900/[0.03]',
  ghost: 'text-forest-900/70 hover:bg-forest-900/[0.05] hover:text-forest-900',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  honey: 'bg-honey-400 text-forest-950 hover:bg-honey-300',
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-[13px]',
  md: 'h-11 gap-2 rounded-2xl px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-2xl px-6 text-base',
}

const ICON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-11 w-11 rounded-2xl',
  lg: 'h-12 w-12 rounded-2xl',
}

const BASE =
  'inline-flex select-none items-center justify-center whitespace-nowrap font-bold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

/** Klase dugmeta, za <Link> ili <a> koji treba da izgledaju kao dugme. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = ''): string {
  return `${BASE} ${FOCUS} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim()
}

/** Klase kvadratnog dugmeta sa ikonicom. */
export function iconButtonClasses(variant: ButtonVariant = 'ghost', size: ButtonSize = 'md', extra = ''): string {
  return `${BASE} ${FOCUS} ${VARIANTS[variant]} ${ICON_SIZES[size]} ${extra}`.trim()
}
