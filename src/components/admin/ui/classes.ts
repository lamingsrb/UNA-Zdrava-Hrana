// Zajedničke Tailwind klase UNA Kontrolne table (tamna "šuma" tema).
// Klase moraju biti doslovne (JIT). Koristi ih za tabele/kartice koje kit ne pokriva komponentom.
export const ADMIN = {
  page: 'bg-forest-950 text-cream-50',
  /** staklena kartica (osnovna površina) */
  card: 'rounded-3xl bg-forest-900/60 ring-1 ring-cream-100/10 backdrop-blur-xl',
  /** dodatak za klikabilnu karticu */
  cardHover: 'transition duration-300 hover:bg-forest-900/80 hover:ring-cream-100/20',
  /** uvučena površina unutar kartice (red liste, mini-panel) */
  inset: 'rounded-2xl bg-forest-950/50 ring-1 ring-inset ring-cream-100/[0.08]',
  input:
    'block w-full rounded-xl bg-forest-950/70 px-3.5 py-2.5 text-sm text-cream-50 placeholder:text-cream-200/30 ring-1 ring-inset ring-cream-100/15 transition focus:outline-none focus:ring-2 focus:ring-leaf-400 disabled:cursor-not-allowed disabled:opacity-50',
  inputInvalid: '!ring-2 !ring-rose-400/70 focus:!ring-rose-400',
  label: 'text-sm font-semibold text-cream-100/85',
  hint: 'text-xs leading-relaxed text-cream-200/55',
  error: 'text-xs font-semibold text-rose-300',
  title: 'font-display text-cream-50',
  muted: 'text-cream-200/60',
  subtle: 'text-cream-200/40',
  divider: 'border-cream-100/10',
  link: 'font-semibold text-leaf-300 underline-offset-4 transition hover:text-leaf-200 hover:underline',
  focus:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950',
  tableWrap: 'overflow-x-auto',
  table: 'w-full border-collapse text-left text-sm',
  th: 'whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-cream-200/50',
  td: 'px-4 py-3 align-middle text-cream-100/90',
  tr: 'border-t border-cream-100/[0.06] transition-colors hover:bg-cream-100/[0.03]',
  num: 'tabular-nums',
} as const

export type ChipTone = 'leaf' | 'honey' | 'rose' | 'sky' | 'violet' | 'gray'

export const CHIP_TONES: Record<ChipTone, string> = {
  leaf: 'bg-leaf-400/15 text-leaf-200 ring-leaf-400/30',
  honey: 'bg-honey-400/15 text-honey-200 ring-honey-400/30',
  rose: 'bg-rose-400/15 text-rose-200 ring-rose-400/30',
  sky: 'bg-sky-400/15 text-sky-200 ring-sky-400/30',
  violet: 'bg-violet-400/15 text-violet-200 ring-violet-400/30',
  gray: 'bg-cream-100/10 text-cream-200/80 ring-cream-100/15',
}
