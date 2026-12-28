'use client'
// Okvir Kontrolne table: bočna traka na računaru; na telefonu tanko zaglavlje i donja traka sa pet mesta.
// Broj novih porudžbina se osvežava na 30 s. Ekran jedne porudžbine na telefonu zauzima ceo ekran i ima
// svoju donju traku sa sledećim korakom.
// data-testid="admin-nav-<ključ>" nosi samo površina koja je trenutno vidljiva, da bi svaki testid u
// DOM-u postojao najviše jednom.
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronRight, ExternalLink, MoreHorizontal, PackageCheck, Store, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ADMIN, Modal, useApiData } from '@/components/admin/ui'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { plural } from '@/lib/shop/format'
import type { StaffOrderCounts } from '@/lib/shop/types'
import { AdminWordmark } from './LeafMark'
import { ADMIN_MOBILE_KEYS, ADMIN_NAV, isNavActive, type AdminNavItem, type AdminNavKey } from './nav'

export interface AdminShellStaff {
  displayName: string
  username: string
}

const DESKTOP_QUERY = '(min-width: 1024px)'
const COUNTS_PATH = '/api/pult/porudzbine?status=nova&limit=1'
const TAB_FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600'

const MOBILE_ITEMS: AdminNavItem[] = ADMIN_NAV.filter((item) => ADMIN_MOBILE_KEYS.indexOf(item.key) >= 0)
const MORE_ITEMS: AdminNavItem[] = ADMIN_NAV.filter((item) => ADMIN_MOBILE_KEYS.indexOf(item.key) < 0)

function novaText(n: number): string {
  return `${n} ${plural(n, 'nova porudžbina', 'nove porudžbine', 'novih porudžbina')}`
}

function arrivalText(n: number): string {
  return plural(n, `Stigla je ${n} nova porudžbina.`, `Stigle su ${n} nove porudžbine.`, `Stiglo je ${n} novih porudžbina.`)
}

/** Da li je ekran širok kao računar (lg). Na serveru i pre učitavanja: da. */
function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY)
    const update = () => setDesktop(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return desktop
}

/** Brojevi po koracima; poslednji poznati ostaju i kada osvežavanje ne uspe. */
function useCounts(): StaffOrderCounts | null {
  const { data } = useApiData<{ counts?: StaffOrderCounts | null }>(COUNTS_PATH, { refreshMs: 30000 })
  const [counts, setCounts] = useState<StaffOrderCounts | null>(null)
  useEffect(() => {
    if (data && data.counts) setCounts(data.counts)
  }, [data])
  return counts
}

function badgeOf(key: AdminNavKey, counts: StaffOrderCounts | null): number {
  if (!counts) return 0
  return key === 'porudzbine' ? counts.nova : key === 'slanje' ? counts.zaKurira : 0
}

/** Nova porudžbina je u boji meda jer traži radnju; paketi za slanje su samo obaveštenje. */
function Badge({ item, count }: { item: AdminNavKey; count: number }) {
  if (!count) return null
  return (
    <span
      className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-extrabold tabular-nums ${
        item === 'porudzbine' ? 'bg-honey-400 text-forest-950' : 'bg-forest-900/10 text-forest-900'
      }`}
    >
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">, {item === 'porudzbine' ? novaText(count) : `${count} čeka kurira`}</span>
    </span>
  )
}

function UserBlock({ staff, withLabel = false }: { staff: AdminShellStaff; withLabel?: boolean }) {
  const initial = staff.displayName.trim().charAt(0).toUpperCase() || 'U'
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf-100 text-base font-extrabold text-leaf-800">
        {initial}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-bold text-forest-900">{staff.displayName}</span>
        <span className="mt-0.5 block truncate text-[13px] text-forest-900/55">{staff.username}</span>
      </span>
      <LogoutButton
        redirectTo="/admin/prijava"
        iconOnly={!withLabel}
        className={`h-11 shrink-0 justify-center rounded-2xl text-sm font-bold text-forest-900/70 hover:bg-forest-900/[0.05] hover:text-forest-900 ${ADMIN.focus} ${
          withLabel ? 'px-3.5 ring-1 ring-inset ring-forest-900/15' : 'w-11'
        }`}
      />
    </div>
  )
}

function ExtraLinks({ onNavigate }: { onNavigate?: () => void }) {
  const row = `flex min-h-[44px] items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold text-forest-900/70 transition hover:bg-forest-900/[0.04] hover:text-forest-900 ${ADMIN.focus}`
  const icon = 'h-5 w-5 shrink-0 text-forest-900/45'
  return (
    <>
      <Link href="/pult" className={row} onClick={onNavigate}>
        <PackageCheck className={icon} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Pult za radnice</span>
      </Link>
      <a href="/prodavnica" target="_blank" rel="noopener noreferrer" className={row} onClick={onNavigate}>
        <Store className={icon} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Pogledaj prodavnicu</span>
        <ExternalLink className="h-4 w-4 shrink-0 text-forest-900/35" aria-hidden="true" />
        <span className="sr-only">(otvara se u novoj kartici)</span>
      </a>
    </>
  )
}

export function AdminShell({ staff, children }: { staff: AdminShellStaff; children: ReactNode }) {
  const pathname = usePathname() || '/admin'
  const reduce = Boolean(useReducedMotion())
  const isDesktop = useIsDesktop()
  const counts = useCounts()
  const nova = counts ? counts.nova : null
  const [moreOpen, setMoreOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const previousNova = useRef<number | null>(null)

  useEffect(() => setMoreOpen(false), [pathname])
  useEffect(() => {
    if (isDesktop) setMoreOpen(false)
  }, [isDesktop])

  // Čitači ekrana saznaju za novu porudžbinu (samo za povećanje, ne pri prvom učitavanju).
  useEffect(() => {
    if (nova === null) return
    const before = previousNova.current
    previousNova.current = nova
    if (before !== null && nova > before) setAnnouncement(arrivalText(nova - before))
  }, [nova])

  const inOrder = /^\/admin\/porudzbine\/\d+/.test(pathname)
  const moreActive = MORE_ITEMS.some((item) => isNavActive(pathname, item.href))

  function tab(label: string, Icon: LucideIcon, active: boolean, badge?: ReactNode) {
    return (
      <>
        <span className="relative flex h-8 w-14 items-center justify-center">
          {active ? (
            <motion.span
              layoutId={reduce ? undefined : 'admin-tab'}
              className="absolute inset-0 rounded-full bg-leaf-100"
              transition={{ type: 'spring', stiffness: 520, damping: 40 }}
            />
          ) : null}
          <Icon className="relative h-[22px] w-[22px]" aria-hidden="true" />
          <span className="absolute -right-0.5 -top-1">{badge}</span>
        </span>
        <span className="max-w-full truncate">{label}</span>
      </>
    )
  }
  const tabClass = (active: boolean) =>
    `flex h-16 w-full flex-col items-center justify-center gap-1 text-[11.5px] font-bold transition active:scale-95 ${TAB_FOCUS} ${
      active ? 'text-leaf-800' : 'text-forest-900/55'
    }`

  return (
    <div className="relative min-h-screen">
      <a
        href="#sadrzaj"
        className="sr-only z-[90] rounded-xl bg-leaf-700 px-5 py-3 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Preskoči na sadržaj
      </a>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-forest-900/[0.07] bg-white lg:flex">
        <div className="px-5 pb-4 pt-5">
          <Link href="/admin" aria-label="UNA Kontrolna tabla, pregled" className={`inline-flex rounded-xl ${ADMIN.focus}`}>
            <AdminWordmark />
          </Link>
        </div>
        <nav aria-label="Glavna navigacija" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          <ul className="space-y-0.5">
            {ADMIN_NAV.map((item) => {
              const active = isNavActive(pathname, item.href)
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    data-testid={isDesktop ? `admin-nav-${item.key}` : undefined}
                    className={`relative flex min-h-[44px] items-center gap-3 rounded-2xl px-3 text-[15px] font-bold transition ${ADMIN.focus} ${
                      active ? 'text-leaf-800' : 'text-forest-900/70 hover:bg-forest-900/[0.04] hover:text-forest-900'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={reduce ? undefined : 'admin-nav'}
                        transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                        className="absolute inset-0 rounded-2xl bg-leaf-100"
                        aria-hidden="true"
                      />
                    ) : null}
                    <item.icon className={`relative h-5 w-5 shrink-0 ${active ? '' : 'text-forest-900/45'}`} aria-hidden="true" />
                    <span className="relative min-w-0 flex-1 truncate">{item.label}</span>
                    <span className="relative">
                      <Badge item={item.key} count={badgeOf(item.key, counts)} />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="space-y-0.5 border-t border-forest-900/[0.07] px-3 py-2">
          <ExtraLinks />
        </div>
        <div className="border-t border-forest-900/[0.07] py-3 pl-5 pr-3">
          <UserBlock staff={staff} />
        </div>
      </div>

      <div className="lg:pl-[248px]">
        {inOrder ? null : (
          <header className="sticky top-0 z-30 border-b border-forest-900/[0.06] bg-canvas/90 backdrop-blur-md lg:hidden">
            <div className="flex h-14 items-center justify-between gap-2 px-4">
              <Link href="/admin" aria-label="UNA Kontrolna tabla, pregled" className={`min-w-0 rounded-xl ${ADMIN.focus}`}>
                <AdminWordmark />
              </Link>
              <div className="flex shrink-0 items-center gap-1">
                {nova ? (
                  <Link
                    href="/admin/porudzbine?status=nova"
                    className={`inline-flex h-11 items-center rounded-2xl bg-honey-400 px-3.5 text-sm font-extrabold tabular-nums text-forest-950 transition hover:bg-honey-300 ${ADMIN.focus}`}
                  >
                    {nova > 99 ? '99+' : nova} {plural(nova, 'nova', 'nove', 'novih')}
                  </Link>
                ) : null}
                <Link
                  href="/pult"
                  aria-label="Otvori Pult"
                  title="Otvori Pult"
                  className={`grid h-11 w-11 place-items-center rounded-2xl text-forest-900/65 transition hover:bg-forest-900/[0.05] hover:text-forest-900 ${ADMIN.focus}`}
                >
                  <PackageCheck className="h-[22px] w-[22px]" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </header>
        )}

        <main
          id="sadrzaj"
          tabIndex={-1}
          className={`mx-auto w-full max-w-[1320px] px-4 focus:outline-none sm:px-6 lg:px-8 lg:pb-12 lg:pt-7 ${
            inOrder ? '' : 'pb-[calc(6rem_+_env(safe-area-inset-bottom))] pt-4'
          }`}
        >
          {children}
        </main>
      </div>

      {inOrder ? null : (
        <nav
          aria-label="Glavna navigacija"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-forest-900/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {MOBILE_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href)
              return (
                <li key={item.key} className="min-w-0">
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    data-testid={isDesktop ? undefined : `admin-nav-${item.key}`}
                    className={tabClass(active)}
                  >
                    {tab(item.label, item.icon, active, <Badge item={item.key} count={badgeOf(item.key, counts)} />)}
                  </Link>
                </li>
              )
            })}
            <li className="min-w-0">
              <button
                type="button"
                data-testid="admin-nav-more"
                aria-haspopup="dialog"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen(true)}
                className={tabClass(moreActive)}
              >
                {tab('Više', MoreHorizontal, moreActive)}
              </button>
            </li>
          </ul>
        </nav>
      )}

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Više" size="sm">
        <nav aria-label="Ostali delovi Kontrolne table">
          <ul className="-mx-2">
            {MORE_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href)
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    data-testid={isDesktop ? undefined : `admin-nav-${item.key}`}
                    onClick={() => setMoreOpen(false)}
                    className={`flex min-h-[58px] items-center gap-3.5 rounded-2xl px-2 transition ${ADMIN.focus} ${active ? 'bg-leaf-50' : 'hover:bg-forest-900/[0.04]'}`}
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${active ? 'bg-leaf-100 text-leaf-800' : 'bg-forest-900/[0.05] text-forest-900/70'}`}
                      aria-hidden="true"
                    >
                      <item.icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block truncate text-[15px] font-bold text-forest-900">{item.label}</span>
                      <span className="block truncate text-[13px] text-forest-900/60">{item.hint}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-forest-900/35" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="mt-2 border-t border-forest-900/[0.08] pt-2">
          <ExtraLinks onNavigate={() => setMoreOpen(false)} />
        </div>
        <div className="mt-2 border-t border-forest-900/[0.08] pt-4">
          <UserBlock staff={staff} withLabel />
        </div>
      </Modal>
    </div>
  )
}
