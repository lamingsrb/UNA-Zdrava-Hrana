// Ikonica kategorije po ključu iz baze (shop.categories.icon). Nepoznat ključ -> list.
import {
  Baby,
  Cake,
  Candy,
  Coffee,
  CupSoda,
  Droplets,
  Dumbbell,
  Hexagon,
  Home,
  Leaf,
  Milk,
  Nut,
  Pill,
  Soup,
  Sparkles,
  Sprout,
  Vegan,
  Wheat,
  WheatOff,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  candy: Candy,
  wheat: Wheat,
  'wheat-off': WheatOff,
  nut: Nut,
  coffee: Coffee,
  'cup-soda': CupSoda,
  honey: Hexagon,
  droplets: Droplets,
  sprout: Sprout,
  pill: Pill,
  dumbbell: Dumbbell,
  sparkles: Sparkles,
  baby: Baby,
  vegan: Vegan,
  milk: Milk,
  soup: Soup,
  home: Home,
  cake: Cake,
  leaf: Leaf,
}

export function categoryIconComponent(key: string | null | undefined): LucideIcon {
  return (key && ICONS[key]) || Leaf
}

export function CategoryIcon({
  icon,
  className = 'h-5 w-5',
  strokeWidth = 1.8,
}: {
  icon: string | null | undefined
  className?: string
  strokeWidth?: number
}) {
  const Icon = categoryIconComponent(icon)
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />
}
