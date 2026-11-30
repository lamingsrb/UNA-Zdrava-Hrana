'use client'
// Okvir Kontrolne table: bočna navigacija na računaru, gornja traka i donja navigacija na telefonu,
// broj novih porudžbina (osvežava se na 30 s), prečice ka Pultu i prodavnici, odjava.
// data-testid="admin-nav-<ključ>" nosi samo površina koja je trenutno vidljiva (bočna traka ili
// donja traka/lista "Više"), da bi svaki testid u DOM-u postojao najviše jednom.
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronRight, ExternalLink, MoreHorizontal, PackageCheck, Store } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ADMIN, Modal, useApiData } from '@/components/admin/ui'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { plural } from '@/lib/shop/format'
import { AdminWordmark } from './LeafMark'
import { ADMIN_MOBILE_KEYS, ADMIN_NAV, isNavActive, type AdminNavItem } from './nav'

export interface AdminShellStaff {
  displayName: string
  username: string
}

interface NovaCountResponse {
  counts?: { nova?: number } | null
}

const DESKTOP_QUERY = '(min-width: 1024px)'
const NOVA_PATH = '/api/pult/porudzbine?status=nova&limit=1'

const MOBILE_ITEMS: AdminNavItem[] = ADMIN_NAV.filter((item) => ADMIN_MOBILE_KEYS.indexOf(item.key) >= 0)
const MORE_ITEMS: AdminNavItem[] = ADMIN_NAV.filter((item) => ADMIN_MOBILE_KEYS.indexOf(item.key) < 0)

function novaText(n: number): string {
  return `${n} ${plural(n, 'nova porudžbina', 'nove porudžbine', 'novih porudžbina')}`
}

function arrivalText(n: number): string {
  const form = plural(n, 'one', 'few', 'many')
  if (form === 'one') return `Stigla je ${n} nova porudžbina.`
  if (form === 'few') return `Stigle su ${n} nove porudžbine.`
  return `Stiglo je ${n} novih porudžbina.`
}

/** Da li je ekran širok kao računar (lg). Na serveru i pre učitavanja: da. */
function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(DESKTOP_QUERY)
    const update = () => setDesktop(mq.matches)
    update()
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update)
      return () => mq.removeEventListener('change', update)
    }
    mq.addListener(update)
    return () => mq.removeListener(update)
  }, [])
  return desktop
}

/** Broj novih porudžbina; zadržava poslednju poznatu vrednost i kada osvežavanje ne uspe. */
function useNovaCount(): number | null {
  const { data } = useApiData<NovaCountResponse>(NOVA_PATH, { refreshMs: 30000 })
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    if (data && data.counts && typeof data.counts.nova === 'number') setCount(data.counts.nova)
  }, [data])
  return count
}

function NovaBadge({ count, reduceMotion }: { count: number | null; reduceMotion: boolean }) {
  if (!count) return null
  return (
    <motion.span
      key={count}
      initial={reduceMotion ? false : { scale: 1.35 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 22 }}
      className="relative inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-honey-400 px-1.5 py-0.5 text-xs font-bold leading-4 text-forest-950 shadow-[0_0_0_3px_rgba(217,165,60,0.18)]"
    >
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">, {novaText(count)}</span>
    </motion.span>
  )
}

function UserBlock({ staff, withLabel = false }: { staff: AdminShellStaff; withLabel?: boolean }) {
  const initial = staff.displayName.trim().charAt(0).toUpperCase() || 'U'
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf-400/15 font-display text-base font-semibold text-leaf-200 ring-1 ring-inset ring-leaf-300/25"
      >
        {initial}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-cream-50">{staff.displayName}</span>
        <span className="mt-0.5 block truncate text-xs text-cream-200/55">Vlasnik · {staff.username}</span>
      </span>
      {withLabel ? (
        <LogoutButton
          redirectTo="/admin/prijava"
          className={`h-11 shrink-0 rounded-xl px-3.5 text-sm font-semibold text-cream-100/85 ring-1 ring-inset ring-cream-100/15 hover:bg-cream-100/[0.06] hover:text-cream-50 ${ADMIN.focus}`}
        />
      ) : (
        <LogoutButton
          redirectTo="/admin/prijava"
          iconOnly
          className={`h-11 w-11 shrink-0 justify-center rounded-xl text-cream-200/70 hover:bg-cream-100/[0.06] hover:text-cream-50 ${ADMIN.focus}`}
        />
      )}
    </div>
  )
}

function ExtraLinks({ onNavigate }: { onNavigate?: () => void }) {
  const row = `flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-cream-200/70 transition-colors hover:bg-cream-100/[0.04] hover:text-cream-50 ${ADMIN.focus}`
  return (
    <>
      <Link href="/pult" className={row} onClick={onNavigate}>
        <PackageCheck className="h-[18px] w-[18px] shrink-0 text-cream-200/50" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Otvori Pult</span>
      </Link>
      <a href="/prodavnica" target="_blank" rel="noopener noreferrer" className={row} onClick={onNavigate}>
        <Store className="h-[18px] w-[18px] shrink-0 text-cream-200/50" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Pogledaj prodavnicu</span>
        <ExternalLink className="h-4 w-4 shrink-0 text-cream-200/40" aria-hidden="true" />
        <span className="sr-only">(otvara se u novoj kartici)</span>
      </a>
    </>
  )
}

export function AdminShell({ staff, children }: { staff: AdminShellStaff; children: ReactNode }) {
  const pathname = usePathname()
  const reduceMotion = Boolean(useReducedMotion())
  const isDesktop = useIsDesktop()
  const nova = useNovaCount()
  const [moreOpen, setMoreOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const previousNova = useRef<number | null>(null)

  // Lista "Više" se zatvara posle prelaska na drugu stranicu i kada ekran postane širok.
  useEffect(() => {
    setMoreOpen(false)
  }, [pathname])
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

  const moreActive = MORE_ITEMS.some((item) => isNavActive(pathname, item.href))

  return (
    <div className="relative min-h-screen">
      <a
        href="#sadrzaj"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-xl focus:bg-leaf-300 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-forest-950"
      >
        Preskoči na sadržaj
      </a>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {/* Računar: bočna traka */}
      <div className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-cream-100/[0.07] bg-forest-950/85 backdrop-blur-xl lg:flex">
        <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-leaf-500/10 blur-3xl" aria-hidden="true" />
        <div className="relative px-5 pb-5 pt-6">
          <Link href="/admin" aria-label="UNA Kontrolna tabla — Pregled" className={`inline-flex rounded-2xl ${ADMIN.focus}`}>
            <AdminWordmark />
          </Link>
        </div>
        <nav aria-label="Glavna navigacija" className="relative min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <ul className="space-y-1">
            {ADMIN_NAV.map((item) => {
              const active = isNavActive(pathname, item.href)
              const Icon = item.icon
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    data-testid={isDesktop ? `admin-nav-${item.key}` : undefined}
                    className={`group relative flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${ADMIN.focus} ${
                      active ? 'text-cream-50' : 'text-cream-200/65 hover:bg-cream-100/[0.04] hover:text-cream-50'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={reduceMotion ? undefined : 'admin-nav-active'}
                        transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                        className="absolute inset-0 rounded-2xl bg-leaf-400/[0.12] ring-1 ring-inset ring-leaf-300/20"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon
                      className={`relative h-[18px] w-[18px] shrink-0 transition-colors ${
                        active ? 'text-leaf-300' : 'text-cream-200/50 group-hover:text-cream-100'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="relative min-w-0 flex-1 truncate">{item.label}</span>
                    {item.key === 'porudzbine' ? <NovaBadge count={nova} reduceMotion={reduceMotion} /> : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="relative space-y-1 border-t border-cream-100/[0.07] px-3 py-3">
          <ExtraLinks />
        </div>
        <div className="relative border-t border-cream-100/[0.07] px-4 py-4">
          <UserBlock staff={staff} />
        </div>
      </div>

      <div className="lg:pl-[264px]">
        {/* Telefon: gornja traka */}
        <header className="sticky top-0 z-30 border-b border-cream-100/[0.07] bg-forest-950/85 backdrop-blur-xl lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4 sm:px-6">
            <Link href="/admin" aria-label="UNA Kontrolna tabla — Pregled" className={`min-w-0 rounded-xl ${ADMIN.focus}`}>
              <AdminWordmark compact />
            </Link>
            <div className="flex shrink-0 items-center gap-1">
              {nova ? (
                <Link
                  href="/admin/porudzbine?status=nova"
                  className={`inline-flex h-11 items-center gap-2 rounded-full bg-honey-400/15 px-3.5 text-sm font-bold text-honey-100 ring-1 ring-inset ring-honey-400/35 ${ADMIN.focus}`}
                >
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-honey-400 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-honey-400" />
                  </span>
                  <span aria-hidden="true">
                    {nova > 99 ? '99+' : nova} {plural(nova, 'nova', 'nove', 'novih')}
                  </span>
                  <span className="sr-only">{novaText(nova)} — otvori listu</span>
                </Link>
              ) : null}
              <Link
                href="/pult"
                aria-label="Otvori Pult"
                title="Otvori Pult"
                className={`grid h-11 w-11 place-items-center rounded-xl text-cream-200/75 transition-colors hover:bg-cream-100/[0.06] hover:text-cream-50 ${ADMIN.focus}`}
              >
                <PackageCheck className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </header>

        <main id="sadrzaj" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
        <div aria-hidden="true" className="h-[calc(5.5rem_+_env(safe-area-inset-bottom))] lg:hidden" />
      </div>

      {/* Telefon: donja navigacija */}
      <nav
        aria-label="Glavna navigacija"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-cream-100/[0.08] bg-forest-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-6">
          {MOBILE_ITEMS.map((item) => {
            const active = isNavActive(pathname, item.href)
            const Icon = item.icon
            return (
              <li key={item.key} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  data-testid={isDesktop ? undefined : `admin-nav-${item.key}`}
                  className={`relative flex h-16 flex-col items-center justify-center gap-1 px-0.5 text-xs font-semibold tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-300 ${
                    active ? 'text-leaf-200' : 'text-cream-200/60 hover:text-cream-50'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId={reduceMotion ? undefined : 'admin-mnav-active'}
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                      className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-leaf-300"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative">
                    <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                    {item.key === 'porudzbine' && nova ? (
                      <span
                        aria-hidden="true"
                        className="absolute -right-2.5 -top-1.5 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-honey-400 px-1 text-xs font-bold leading-[1.125rem] text-forest-950 ring-2 ring-forest-950"
                      >
                        {nova > 9 ? '9+' : nova}
                      </span>
                    ) : null}
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                  {item.key === 'porudzbine' && nova ? <span className="sr-only">, {novaText(nova)}</span> : null}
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
              className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 px-0.5 text-xs font-semibold tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-300 ${
                moreActive ? 'text-leaf-200' : 'text-cream-200/60 hover:text-cream-50'
              }`}
            >
              {moreActive ? <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-leaf-300" aria-hidden="true" /> : null}
              <MoreHorizontal className="h-[22px] w-[22px]" aria-hidden="true" />
              <span className="max-w-full truncate">Više</span>
            </button>
          </li>
        </ul>
      </nav>

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Više"
        description="Ostali delovi Kontrolne table"
        theme="dark"
        size="sm"
      >
        <nav aria-label="Ostali delovi Kontrolne table">
          <ul className="space-y-1">
            {MORE_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href)
              const Icon = item.icon
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    data-testid={isDesktop ? undefined : `admin-nav-${item.key}`}
                    onClick={() => setMoreOpen(false)}
                    className={`flex min-h-[56px] items-center gap-3.5 rounded-2xl px-3.5 py-2.5 transition-colors ${ADMIN.focus} ${
                      active ? 'bg-leaf-400/[0.12] ring-1 ring-inset ring-leaf-300/20' : 'hover:bg-cream-100/[0.05]'
                    }`}
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                        active ? 'bg-leaf-400/20 text-leaf-200' : 'bg-cream-100/[0.06] text-cream-200/70'
                      }`}
                      aria-hidden="true"
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-cream-50">{item.label}</span>
                      <span className="block truncate text-xs text-cream-200/55">{item.hint}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-cream-200/35" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="mt-3 space-y-1 border-t border-cream-100/10 pt-3">
          <ExtraLinks onNavigate={() => setMoreOpen(false)} />
        </div>
        <div className="mt-3 border-t border-cream-100/10 pt-4">
          <UserBlock staff={staff} withLabel />
        </div>
      </Modal>
    </div>
  )
}
