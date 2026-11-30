// Stavke navigacije Kontrolne table. Bez 'use client' (čiste vrednosti), koristi ih AdminShell.
import {
  HeartHandshake,
  History,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Settings,
  ShoppingBag,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'

export type AdminNavKey =
  | 'pregled'
  | 'porudzbine'
  | 'proizvodi'
  | 'kategorije'
  | 'kupci'
  | 'tim'
  | 'podesavanja'
  | 'dnevnik'
  | 'nalog'

export interface AdminNavItem {
  key: AdminNavKey
  href: string
  label: string
  icon: LucideIcon
  /** kraći opis za "Više" na telefonu */
  hint: string
}

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { key: 'pregled', href: '/admin', label: 'Pregled', icon: LayoutDashboard, hint: 'Promet, porudžbine i stanje prodavnice' },
  { key: 'porudzbine', href: '/admin/porudzbine', label: 'Porudžbine', icon: ShoppingBag, hint: 'Sve porudžbine i njihov tok' },
  { key: 'proizvodi', href: '/admin/proizvodi', label: 'Proizvodi', icon: Package, hint: 'Cene, opisi, fotografije' },
  { key: 'kategorije', href: '/admin/kategorije', label: 'Kategorije', icon: LayoutGrid, hint: 'Redosled i izgled kategorija' },
  { key: 'kupci', href: '/admin/kupci', label: 'Kupci', icon: Users, hint: 'Registrovani kupci' },
  { key: 'tim', href: '/admin/tim', label: 'Tim', icon: HeartHandshake, hint: 'Nalozi radnica za Pult' },
  { key: 'podesavanja', href: '/admin/podesavanja', label: 'Podešavanja', icon: Settings, hint: 'Prodavnica, dostava, podaci o prodavcu' },
  { key: 'dnevnik', href: '/admin/dnevnik', label: 'Dnevnik', icon: History, hint: 'Ko je šta menjao' },
  { key: 'nalog', href: '/admin/nalog', label: 'Nalog', icon: User, hint: 'Vaša lozinka' },
]

/** Stavke u donjoj traci na telefonu; ostale su u listu "Više". */
export const ADMIN_MOBILE_KEYS: readonly AdminNavKey[] = ['pregled', 'porudzbine', 'proizvodi', 'kategorije', 'kupci']

/** /admin je aktivan samo tačno; ostale stavke i za svoje podstranice (npr. /admin/proizvodi/12). */
export function isNavActive(pathname: string | null | undefined, href: string): boolean {
  const path = (pathname || '').replace(/\/+$/, '') || '/'
  if (href === '/admin') return path === '/admin'
  return path === href || path.indexOf(href + '/') === 0
}
