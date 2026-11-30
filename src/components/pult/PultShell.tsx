'use client'

// Gornja traka UNA Pulta: znak, živi brojač novih porudžbina, navigacija, Kontrolna tabla (samo
// vlasnik) i odjava. Na telefonu samo ikonice (dodir ≥ 48 px); pri štampi se ne prikazuje.
import { motion, useReducedMotion } from 'framer-motion'
import { ClipboardList, LayoutDashboard, Leaf, User } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { plural } from '@/lib/shop/format'
import type { StaffRole } from '@/lib/shop/types'
import { usePultLive } from './PultLiveProvider'
import { ADMIN_HOME, PULT_ACCOUNT, PULT_FOCUS, PULT_HOME, PULT_TAB_EVENT } from './shared'

const NAV_LINK =
  'relative inline-flex h-12 min-w-[48px] items-center justify-center gap-2 rounded-2xl px-3 text-[15px] font-semibold transition'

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
  const nova = counts ? counts.nova : null

  const onBoard = pathname === PULT_HOME
  const onOrders = onBoard || pathname.indexOf('/pult/porudzbina') === 0
  const onAccount = pathname.indexOf(PULT_ACCOUNT) === 0

  function showNew() {
    if (onBoard) {
      window.dispatchEvent(new CustomEvent(PULT_TAB_EVENT, { detail: 'nova' }))
    } else {
      router.push(PULT_HOME)
    }
  }

  const novaLabel =
    nova === null
      ? 'Nove porudžbine'
      : `${nova} ${plural(nova, 'nova porudžbina', 'nove porudžbine', 'novih porudžbina')}`

  return (
    <>
      <a
        href="#sadrzaj"
        className="sr-only z-[100] rounded-xl bg-forest-800 px-5 py-3 text-sm font-bold text-cream-50 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Preskoči na sadržaj
      </a>

      <header className="sticky top-0 z-40 border-b border-ink/[0.07] bg-cream-50/95 backdrop-blur supports-[backdrop-filter]:bg-cream-50/80 print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-3 sm:h-[72px] sm:gap-3 sm:px-6">
          <Link
            href={PULT_HOME}
            className={`mr-auto flex min-h-[48px] shrink-0 items-center gap-2 rounded-2xl pr-2 ${PULT_FOCUS}`}
            aria-label="UNA Pult — porudžbine"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-forest-800 text-leaf-300">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="leading-none">
              <span className="block font-display text-lg font-bold tracking-tight text-ink sm:text-xl">UNA Pult</span>
              <span className="hidden text-xs font-semibold text-ink/50 sm:block">{staff.displayName}</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={showNew}
            aria-label={novaLabel}
            title={novaLabel}
            className={`inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl px-3 text-[15px] font-bold transition ${PULT_FOCUS} ${
              nova
                ? 'bg-honey-400 text-forest-950 shadow-soft hover:bg-honey-300'
                : 'bg-white text-ink/70 ring-1 ring-inset ring-ink/10 hover:bg-cream-100'
            }`}
          >
            <span className="relative flex h-2.5 w-2.5">
              {nova && !reduce ? (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-forest-950/40" />
              ) : null}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${nova ? 'bg-forest-950' : 'bg-ink/25'}`} />
            </span>
            <motion.span
              key={nova === null ? 'x' : nova}
              initial={reduce ? false : { scale: 1.35, opacity: 0.4 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              className="tabular-nums"
              aria-hidden="true"
            >
              {nova === null ? '—' : nova}
            </motion.span>
            <span className="hidden sm:inline" aria-hidden="true">
              {nova === 1 ? 'nova' : 'novih'}
            </span>
          </button>

          <nav aria-label="Pult" className="flex shrink-0 items-center gap-1">
            <Link
              href={PULT_HOME}
              aria-current={onOrders ? 'page' : undefined}
              className={`${NAV_LINK} ${PULT_FOCUS} ${onOrders ? 'bg-forest-800 text-cream-50' : 'text-ink/70 hover:bg-ink/5 hover:text-ink'}`}
            >
              <ClipboardList className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="sr-only md:not-sr-only">Porudžbine</span>
            </Link>
            <Link
              href={PULT_ACCOUNT}
              aria-current={onAccount ? 'page' : undefined}
              className={`${NAV_LINK} ${PULT_FOCUS} ${onAccount ? 'bg-forest-800 text-cream-50' : 'text-ink/70 hover:bg-ink/5 hover:text-ink'}`}
            >
              <User className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="sr-only md:not-sr-only">Nalog</span>
            </Link>
            {staff.role === 'admin' ? (
              <a
                href={ADMIN_HOME}
                className={`${NAV_LINK} ${PULT_FOCUS} text-ink/70 hover:bg-ink/5 hover:text-ink`}
                title="Kontrolna tabla"
              >
                <LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="sr-only lg:not-sr-only">Kontrolna tabla</span>
              </a>
            ) : null}
            <LogoutButton
              redirectTo="/pult/prijava"
              iconOnly
              className={`h-12 w-12 justify-center rounded-2xl text-ink/60 hover:bg-rose-50 hover:text-rose-700 ${PULT_FOCUS}`}
            />
          </nav>
        </div>
      </header>

      <main
        id="sadrzaj"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 focus:outline-none sm:px-6 sm:pt-8 print:max-w-none print:p-0"
      >
        {children}
      </main>
    </>
  )
}
