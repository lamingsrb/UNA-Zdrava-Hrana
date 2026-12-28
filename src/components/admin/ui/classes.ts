// Zajedničke Tailwind klase Kontrolne table: isti svetli izgled kao prodavnica i Pult.
// Klase moraju biti doslovne (JIT). Koristi ih za tabele i kartice koje kit ne pokriva komponentom.
export const ADMIN = {
  page: 'bg-canvas text-forest-900',
  /** osnovna površina */
  card: 'rounded-[24px] bg-white ring-1 ring-forest-900/[0.07]',
  /** dodatak za klikabilnu karticu */
  cardHover: 'transition duration-200 hover:ring-forest-900/[0.16] hover:shadow-soft',
  /** uvučena površina unutar kartice (red liste, mini-panel) */
  inset: 'rounded-2xl bg-forest-900/[0.035]',
  input:
    'block w-full rounded-2xl bg-white px-3.5 py-2.5 text-[15px] text-forest-900 placeholder:text-forest-900/35 ring-1 ring-inset ring-forest-900/15 transition focus:outline-none focus:ring-2 focus:ring-leaf-600 disabled:cursor-not-allowed disabled:opacity-50',
  inputInvalid: '!ring-2 !ring-rose-400 focus:!ring-rose-500',
  label: 'text-sm font-bold text-forest-900/85',
  hint: 'text-[13px] leading-relaxed text-forest-900/60',
  error: 'text-[13px] font-semibold text-rose-700',
  title: 'font-extrabold tracking-tight text-forest-900',
  muted: 'text-forest-900/65',
  subtle: 'text-forest-900/50',
  divider: 'border-forest-900/[0.08]',
  link: 'font-bold text-leaf-700 underline-offset-4 transition hover:text-leaf-800 hover:underline',
  focus:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  tableWrap: 'overflow-x-auto',
  table: 'w-full border-collapse text-left text-sm',
  th: 'whitespace-nowrap px-4 py-3 text-[13px] font-semibold text-forest-900/55',
  td: 'px-4 py-3 align-middle text-forest-900/90',
  tr: 'border-t border-forest-900/[0.06] transition-colors hover:bg-forest-900/[0.02]',
  num: 'tabular-nums',
} as const

export type ChipTone = 'leaf' | 'honey' | 'rose' | 'sky' | 'violet' | 'gray'

export const CHIP_TONES: Record<ChipTone, string> = {
  leaf: 'bg-leaf-100 text-leaf-800',
  honey: 'bg-honey-100 text-honey-800',
  rose: 'bg-rose-100 text-rose-800',
  sky: 'bg-sky-100 text-sky-800',
  violet: 'bg-violet-100 text-violet-800',
  gray: 'bg-forest-900/[0.06] text-forest-900/75',
}
