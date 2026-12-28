// Boje kategorija (Tailwind klase moraju biti doslovne zbog JIT-a).
import type { CategoryTone } from '@/lib/shop/types'

export interface ToneClasses {
  /** blaga pozadina kartice/placeholdera */
  soft: string
  /** gradijent placeholdera slike (from/via/to) */
  gradient: string
  /** boja ikonice */
  icon: string
  /** tekst na blagoj pozadini */
  text: string
  /** čip / bedž */
  chip: string
  ring: string
  /** ravna pastelna podloga za crtež ili fotografiju */
  tile: string
}

export const CATEGORY_TONES: Record<CategoryTone, ToneClasses> = {
  leaf: { soft: 'bg-leaf-50', gradient: 'from-leaf-100 via-cream-50 to-leaf-50', icon: 'text-leaf-600', text: 'text-leaf-800', chip: 'bg-leaf-100 text-leaf-800', ring: 'ring-leaf-200', tile: 'bg-[#E4F1E6]' },
  honey: { soft: 'bg-honey-50', gradient: 'from-honey-100 via-cream-50 to-honey-50', icon: 'text-honey-600', text: 'text-honey-800', chip: 'bg-honey-100 text-honey-800', ring: 'ring-honey-200', tile: 'bg-[#FBEFD2]' },
  rose: { soft: 'bg-rose-50', gradient: 'from-rose-100 via-cream-50 to-rose-50', icon: 'text-rose-500', text: 'text-rose-800', chip: 'bg-rose-100 text-rose-800', ring: 'ring-rose-200', tile: 'bg-[#FBE6EA]' },
  amber: { soft: 'bg-amber-50', gradient: 'from-amber-100 via-cream-50 to-amber-50', icon: 'text-amber-600', text: 'text-amber-800', chip: 'bg-amber-100 text-amber-800', ring: 'ring-amber-200', tile: 'bg-[#FCEDD3]' },
  sky: { soft: 'bg-sky-50', gradient: 'from-sky-100 via-cream-50 to-sky-50', icon: 'text-sky-600', text: 'text-sky-800', chip: 'bg-sky-100 text-sky-800', ring: 'ring-sky-200', tile: 'bg-[#E1EFF7]' },
  violet: { soft: 'bg-violet-50', gradient: 'from-violet-100 via-cream-50 to-violet-50', icon: 'text-violet-500', text: 'text-violet-800', chip: 'bg-violet-100 text-violet-800', ring: 'ring-violet-200', tile: 'bg-[#ECE7F7]' },
  orange: { soft: 'bg-orange-50', gradient: 'from-orange-100 via-cream-50 to-orange-50', icon: 'text-orange-500', text: 'text-orange-800', chip: 'bg-orange-100 text-orange-800', ring: 'ring-orange-200', tile: 'bg-[#FBE7D8]' },
  lime: { soft: 'bg-lime-50', gradient: 'from-lime-100 via-cream-50 to-lime-50', icon: 'text-lime-600', text: 'text-lime-800', chip: 'bg-lime-100 text-lime-800', ring: 'ring-lime-200', tile: 'bg-[#ECF4D3]' },
  teal: { soft: 'bg-teal-50', gradient: 'from-teal-100 via-cream-50 to-teal-50', icon: 'text-teal-600', text: 'text-teal-800', chip: 'bg-teal-100 text-teal-800', ring: 'ring-teal-200', tile: 'bg-[#DDF1ED]' },
  stone: { soft: 'bg-stone-100', gradient: 'from-stone-200 via-cream-50 to-stone-100', icon: 'text-stone-500', text: 'text-stone-700', chip: 'bg-stone-200 text-stone-700', ring: 'ring-stone-200', tile: 'bg-[#EDEBE5]' },
}

export function toneClasses(tone: CategoryTone | null | undefined): ToneClasses {
  return (tone && CATEGORY_TONES[tone]) || CATEGORY_TONES.leaf
}
