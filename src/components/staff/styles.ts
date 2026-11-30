// Zajedničke klase za forme osoblja: svetla tema (UNA Pult) i tamna (UNA Kontrolna tabla).
export type StaffTheme = 'light' | 'dark'

export const STAFF_THEME = {
  light: {
    page: 'bg-cream-50 text-ink',
    card: 'bg-paper ring-1 ring-ink/5 shadow-lift',
    title: 'text-ink',
    muted: 'text-ink/60',
    label: 'text-ink/80',
    input:
      'bg-white text-ink placeholder:text-ink/35 ring-1 ring-ink/10 focus:ring-2 focus:ring-leaf-500 focus:outline-none',
    button:
      'bg-forest-800 text-cream-50 hover:bg-forest-700 focus-visible:ring-2 focus-visible:ring-leaf-500 focus-visible:ring-offset-2 focus-visible:ring-offset-cream-50',
    ghost: 'text-ink/60 hover:text-ink hover:bg-ink/5',
    error: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
    success: 'bg-leaf-50 text-leaf-800 ring-1 ring-leaf-200',
    fieldError: 'text-rose-700',
    meterOff: 'bg-ink/10',
  },
  dark: {
    page: 'bg-forest-950 text-cream-50',
    card: 'bg-forest-900/70 ring-1 ring-cream-100/10 shadow-[0_24px_80px_-24px_rgb(0_0_0/0.6)] backdrop-blur-xl',
    title: 'text-cream-50',
    muted: 'text-cream-200/60',
    label: 'text-cream-100/80',
    input:
      'bg-forest-950/70 text-cream-50 placeholder:text-cream-200/30 ring-1 ring-cream-100/15 focus:ring-2 focus:ring-leaf-400 focus:outline-none',
    button:
      'bg-leaf-400 text-forest-950 hover:bg-leaf-300 focus-visible:ring-2 focus-visible:ring-leaf-300 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950',
    ghost: 'text-cream-200/60 hover:text-cream-50 hover:bg-cream-100/10',
    error: 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-400/30',
    success: 'bg-leaf-400/10 text-leaf-200 ring-1 ring-leaf-400/30',
    fieldError: 'text-rose-300',
    meterOff: 'bg-cream-100/10',
  },
} as const
