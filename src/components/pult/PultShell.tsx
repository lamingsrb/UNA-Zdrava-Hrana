'use client'

// Okvir UNA Pulta. Telefon: tanko zaglavlje i donja traka sa četiri mesta, a ekran porudžbine zauzima
// ceo ekran i ima svoju donju traku sa sledećim korakom. Računar: sve je u gornjoj traci.
import { motion, useReducedMotion } from 'framer-motion'
import { ClipboardList, LayoutDashboard, Leaf, PhoneCall, Truck, User, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { plural } from '@/lib/shop/format'
import type { StaffRole } from '@/lib/shop/types'
import { usePultLive } from './PultLiveProvider'
import { SoundToggle } from './SoundToggle'
import { ADMIN_HOME, PULT_ACCOUNT, PULT_COURIER, PULT_FOCUS, PULT_HOME, PULT_NEW_ORDER, PULT_TAB_EVENT } from './shared'

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  active: boolean
  badge: number
  /** nova porudžbina traži pažnju, spakovani paketi su samo obaveštenje */
  urgent?: boolean
}

function Badge({ count, urgent }: { count: number; urgent?: boolean }) {
  if (!count) return null
  return (
    <span
      className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-extrabold tabular-nums ${
        urgent ? 'bg-honey-400 text-forest-950' : 'bg-forest-900/10 text-forest-900'
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

export function PultShell({
  staff,
  children,
}: {
  staff: { displayName: string; role: StaffRole }
  children: ReactNode
}) {
  const pathname = usePathname() || PULT_HOME
  const router = useRouter()
  const reduce = useReducedMotion()
  const { counts } = usePultLive()
  const nova = counts ? counts.nova : 0

  const onBoard = pathname === PULT_HOME
  const inOrder = pathname.indexOf('/pult/porudzbina') === 0
  const items: NavItem[] = [
    { href: PULT_HOME, label: 'Porudžbine', icon: ClipboardList, active: onBoard || inOrder, badge: nova, urgent: true },
    { href: PULT_COURIER, label: 'Kurir', icon: Truck, active: pathname.indexOf(PULT_COURIER) === 0, badge: counts ? counts.zaKurira : 0 },
    { href: PULT_NEW_ORDER, label: 'Telefonom', icon: PhoneCall, active: pathname === PULT_NEW_ORDER, badge: 0 },
    { href: PULT_ACCOUNT, label: 'Nalog', icon: User, active: pathname.indexOf(PULT_ACCOUNT) === 0, badge: 0 },
  ]

  function showNew() {
    if (onBoard) window.dispatchEvent(new CustomEvent(PULT_TAB_EVENT, { detail: 'nova' }))
    else router.push(PULT_HOME)
  }

  return (
    <>
      <a
        href="#sadrzaj"
        className="sr-only z-[100] rounded-xl bg-leaf-700 px-5 py-3 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Preskoči na sadržaj
      </a>

      <header
        className={`sticky top-0 z-40 border-b border-forest-900/[0.06] bg-canvas/90 backdrop-blur-md print:hidden ${inOrder ? 'hidden lg:block' : ''}`}
      >
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:h-[68px] sm:px-6">
          <Link href={PULT_HOME} aria-label="UNA Pult, porudžbine" className={`mr-auto flex min-h-[44px] items-center gap-2.5 rounded-2xl pr-2 ${PULT_FOCUS}`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf-700 text-white">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block font-sans text-[17px] font-extrabold tracking-tight text-forest-900">UNA Pult</span>
              <span className="hidden text-xs font-semibold text-forest-900/50 sm:block">{staff.displayName}</span>
            </span>
          </Link>

          <nav aria-label="Pult" className="mr-2 hidden items-center gap-1 lg:flex">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? 'page' : undefined}
                className={`relative inline-flex h-11 items-center gap-2 rounded-2xl px-3.5 text-[15px] font-bold transition ${PULT_FOCUS} ${
                  item.active ? 'text-leaf-800' : 'text-forest-900/65 hover:bg-forest-900/[0.04] hover:text-forest-900'
                }`}
              >
                {item.active ? (
                  <motion.span
                    layoutId={reduce ? undefined : 'pult-nav'}
                    className="absolute inset-0 -z-10 rounded-2xl bg-leaf-100"
                    transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                  />
                ) : null}
                <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {item.label}
                <Badge count={item.badge} urgent={item.urgent} />
              </Link>
            ))}
          </nav>

          {nova > 0 && !onBoard ? (
            <button
              type="button"
              onClick={showNew}
              className={`inline-flex h-11 items-center gap-2 rounded-2xl bg-honey-400 px-3.5 text-sm font-extrabold tabular-nums text-forest-950 transition hover:bg-honey-300 lg:hidden ${PULT_FOCUS}`}
            >
              {nova} {plural(nova, 'nova', 'nove', 'novih')}
            </button>
          ) : null}
          <SoundToggle />
          {staff.role === 'admin' ? (
            <a
              href={ADMIN_HOME}
              title="Kontrolna tabla"
              className={`inline-flex h-11 items-center gap-2 rounded-2xl px-3 text-[15px] font-bold text-forest-900/65 transition hover:bg-forest-900/[0.04] hover:text-forest-900 ${PULT_FOCUS}`}
            >
              <LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="sr-only xl:not-sr-only">Kontrolna tabla</span>
            </a>
          ) : null}
        </div>
      </header>

      <main
        id="sadrzaj"
        tabIndex={-1}
        className={`mx-auto w-full max-w-6xl focus:outline-none print:max-w-none print:p-0 ${
          inOrder ? 'px-4 pt-0 sm:px-6 lg:pb-12 lg:pt-6' : 'px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 lg:pb-12 lg:pt-7'
        }`}
      >
        {children}
      </main>

      {inOrder ? null : (
        <nav
          aria-label="Pult, donja traka"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-forest-900/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden print:hidden"
        >
          <ul className="mx-auto grid max-w-lg grid-cols-4">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={item.active ? 'page' : undefined}
                  className={`flex h-16 flex-col items-center justify-center gap-1 text-[11.5px] font-bold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 ${
                    item.active ? 'text-leaf-800' : 'text-forest-900/55'
                  }`}
                >
                  <span className="relative flex h-8 w-14 items-center justify-center">
                    {item.active ? (
                      <motion.span
                        layoutId={reduce ? undefined : 'pult-tab'}
                        className="absolute inset-0 rounded-full bg-leaf-100"
                        transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                      />
                    ) : null}
                    <item.icon className="relative h-[22px] w-[22px]" aria-hidden="true" />
                    <span className="absolute -right-0.5 -top-1">
                      <Badge count={item.badge} urgent={item.urgent} />
                    </span>
                  </span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  )
}
