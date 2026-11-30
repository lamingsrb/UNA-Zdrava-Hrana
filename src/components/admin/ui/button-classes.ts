// Klase dugmadi bez 'use client' — bezbedno za Server Components (npr. <Link className={buttonClasses(...)}>).
// Button.tsx je klijentska komponenta; funkcije iz 'use client' modula ne mogu da se pozovu na serveru.
import type { UiTheme } from './theme'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'honey'
export type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<UiTheme, Record<ButtonVariant, string>> = {
  dark: {
    primary: 'bg-leaf-400 text-forest-950 shadow-glow-leaf hover:bg-leaf-300',
    secondary: 'bg-cream-100/10 text-cream-50 ring-1 ring-inset ring-cream-100/15 hover:bg-cream-100/15',
    ghost: 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
    danger: 'bg-rose-500/15 text-rose-200 ring-1 ring-inset ring-rose-400/30 hover:bg-rose-500/25 hover:text-rose-100',
    honey: 'bg-honey-400 text-forest-950 shadow-glow-honey hover:bg-honey-300',
  },
  light: {
    primary: 'bg-forest-800 text-cream-50 shadow-soft hover:bg-forest-700',
    secondary: 'bg-white text-ink ring-1 ring-inset ring-ink/15 hover:bg-cream-50',
    ghost: 'text-ink/70 hover:bg-ink/5 hover:text-ink',
    danger: 'bg-rose-600 text-white shadow-soft hover:bg-rose-700',
    honey: 'bg-honey-400 text-forest-950 shadow-soft hover:bg-honey-300',
  },
}

const FOCUS: Record<UiTheme, string> = {
  dark: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950',
  light: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cream-50',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-2xl px-6 text-base',
}

const ICON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
}

const BASE =
  'inline-flex select-none items-center justify-center whitespace-nowrap font-bold transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'

/** Klase dugmeta — za <Link> ili <a> koji treba da izgledaju kao dugme. */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
  theme: UiTheme = 'dark',
): string {
  return `${BASE} ${FOCUS[theme]} ${VARIANTS[theme][variant]} ${SIZES[size]} ${extra}`.trim()
}

/** Klase kvadratnog dugmeta sa ikonicom. */
export function iconButtonClasses(
  variant: ButtonVariant = 'ghost',
  size: ButtonSize = 'md',
  extra = '',
  theme: UiTheme = 'dark',
): string {
  return `${BASE} ${FOCUS[theme]} ${VARIANTS[theme][variant]} ${ICON_SIZES[size]} ${extra}`.trim()
}
