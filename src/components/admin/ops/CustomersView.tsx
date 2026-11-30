'use client'

// Kontrolna tabla — kupci sa nalogom: pretraga (ime, e-pošta, telefon), broj porudžbina, ukupna
// potrošnja i poslednja porudžbina; bočni panel sa profilom i porudžbinama. Radnje: privremena
// lozinka (prikazuje se jednom) i isključivanje/uključivanje naloga (uz potvrdu).
// API: GET /api/admin/kupci?q=&strana=, GET/POST /api/admin/kupci/{id}.
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  ChevronRight,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShoppingBag,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  Drawer,
  EmptyState,
  Pagination,
  SearchInput,
  Skeleton,
  SkeletonRows,
  useApiData,
  useConfirm,
  useDebouncedValue,
  useToast,
} from '@/components/admin/ui'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiPost, errorMessage, withQuery } from '@/lib/shop/api-client'
import type {
  AdminCustomerDetail,
  AdminCustomerListItem,
  AdminCustomerPage,
  CustomerActionResult,
} from '@/lib/shop/admin/ops-admin'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPhoneDisplay,
  formatRsd,
  orderCodeLabel,
  plural,
  timeAgo,
} from '@/lib/shop/format'
import { initials } from './labels'
import { CountUp, itemMotion } from './motion'
import { OneTimeSecret } from './OneTimeSecret'

type CustomerActionKind = 'reset_password' | 'deactivate' | 'activate'

const PAGE_PATH = '/admin/kupci'
const PAGE_SIZE = 25

function fullName(customer: { firstName: string; lastName: string }): string {
  return `${customer.firstName} ${customer.lastName}`.replace(/\s+/g, ' ').trim() || 'Kupac bez imena'
}

export function CustomersView({
  initialQuery,
  initialPage,
  initialCustomerId,
}: {
  initialQuery: string
  initialPage: number
  initialCustomerId: string | null
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()

  const [qInput, setQInput] = useState(initialQuery)
  const q = useDebouncedValue(qInput.replace(/\s+/g, ' ').trim().slice(0, 100), 300)
  const [page, setPage] = useState(Math.max(1, initialPage))
  const [selectedId, setSelectedId] = useState<string | null>(initialCustomerId)
  const [secret, setSecret] = useState<{ customerId: string; password: string } | null>(null)
  const [acting, setActing] = useState<CustomerActionKind | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // nova pretraga vraća na prvu stranu
  const lastQ = useRef(q)
  useEffect(() => {
    if (lastQ.current !== q) {
      lastQ.current = q
      setPage(1)
    }
  }, [q])

  const list = useApiData<AdminCustomerPage>(
    withQuery('/api/admin/kupci', { q: q || null, strana: page > 1 ? page : null }),
  )
  const detail = useApiData<{ customer: AdminCustomerDetail }>(
    selectedId ? `/api/admin/kupci/${selectedId}` : null,
  )

  useEffect(() => {
    // pretraga (ime, e-mail, telefon) ne ide u adresu — ostala bi u istoriji pregledača
    const params = new URLSearchParams()
    if (page > 1) params.set('strana', String(page))
    if (selectedId) params.set('kupac', selectedId)
    const search = params.toString()
    const target = PAGE_PATH + (search ? `?${search}` : '')
    if (window.location.pathname + window.location.search !== target) {
      window.history.replaceState(null, '', target)
    }
  }, [q, page, selectedId])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (list.updatedAt) setNow(Date.now())
  }, [list.updatedAt])

  const data = list.data
  const items = data ? data.items : []
  const customer =
    detail.data && selectedId && detail.data.customer.id === selectedId ? detail.data.customer : null
  const selectedRow = selectedId ? items.filter((row) => row.id === selectedId)[0] || null : null
  const header: AdminCustomerListItem | null = customer || selectedRow
  const visibleSecret = secret && customer && secret.customerId === customer.id ? secret.password : null

  const openCustomer = (id: string) => {
    if (id !== selectedId) setSecret(null)
    setSelectedId(id)
  }

  const closeDrawer = () => {
    if (acting) return
    setSelectedId(null)
    setSecret(null)
  }

  const runAction = async (action: CustomerActionKind) => {
    if (!customer || acting) return
    const name = fullName(customer)
    let proceed = false
    if (action === 'reset_password') {
      proceed = await confirm({
        title: `Nova privremena lozinka za kupca ${name}?`,
        description:
          'Stara lozinka odmah prestaje da važi i kupac se odjavljuje sa svih uređaja. Novu lozinku ćete videti samo jednom.',
        confirmLabel: 'Napravi lozinku',
        tone: 'honey',
      })
    } else if (action === 'deactivate') {
      proceed = await confirm({
        title: `Isključiti nalog kupca ${name}?`,
        description:
          'Kupac se odmah odjavljuje i ne može da se prijavi dok ponovo ne uključite nalog. Porudžbine i istorija ostaju sačuvane.',
        confirmLabel: 'Isključi nalog',
        tone: 'danger',
      })
    } else {
      proceed = await confirm({
        title: `Uključiti nalog kupca ${name}?`,
        description: 'Kupac će ponovo moći da se prijavi svojom e-poštom i lozinkom.',
        confirmLabel: 'Uključi nalog',
        tone: 'primary',
      })
    }
    if (!proceed) return

    setActing(action)
    try {
      const result = await apiPost<CustomerActionResult>(`/api/admin/kupci/${customer.id}`, { action })
      detail.setData({ customer: result.customer })
      if (result.temporaryPassword) {
        setSecret({ customerId: result.customer.id, password: result.temporaryPassword })
      }
      if (action === 'reset_password') toast.success('Privremena lozinka je napravljena', 'Javite je kupcu telefonom.')
      else if (action === 'deactivate') toast.success('Nalog je isključen', name)
      else toast.success('Nalog je uključen', name)
      void list.reload()
    } catch (err) {
      toast.error('Radnja nije izvršena', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
    } finally {
      setActing(null)
    }
  }

  const totalLabel = data
    ? `${formatNumber(data.total)} ${plural(data.total, 'kupac', 'kupca', 'kupaca')}${q ? ' za ovu pretragu' : ' sa nalogom'}`
    : null

  return (
    <>
      <AdminPageHeader
        eyebrow="Prodaja"
        title="Kupci"
        description="Kupci koji su napravili nalog u prodavnici. Porudžbine bez naloga su u listi porudžbina."
      />

      <div className={`${ADMIN.card} p-3 sm:p-4`}>
        <SearchInput
          value={qInput}
          onChange={setQInput}
          placeholder="Ime, e-pošta ili telefon"
          ariaLabel="Pretraga kupaca"
        />
        <p className={`mt-2 min-h-[1rem] px-1 text-xs ${ADMIN.subtle}`} aria-live="polite">
          {totalLabel}
        </p>
      </div>

      <section aria-label="Lista kupaca" className="mt-5">
        {!data && list.loading ? (
          <div className={`${ADMIN.card} p-5`} aria-busy="true">
            <span className="sr-only">Učitavam kupce…</span>
            <SkeletonRows rows={6} />
          </div>
        ) : null}

        {!data && !list.loading && list.error ? (
          <div role="alert" className={`${ADMIN.card} flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center`}>
            <AlertCircle className="h-6 w-6 shrink-0 text-rose-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-cream-50">Kupci nisu učitani</p>
              <p className={`mt-1 text-sm ${ADMIN.muted}`}>
                {errorMessage(list.error, 'Pokušajte ponovo za trenutak.')}
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => void list.reload()}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Pokušaj ponovo
            </Button>
          </div>
        ) : null}

        {data && items.length === 0 ? (
          <div className={ADMIN.card}>
            <EmptyState
              icon={<Users className="h-6 w-6" aria-hidden="true" />}
              title={q ? 'Nema kupaca za ovu pretragu' : 'Još nema kupaca sa nalogom'}
              description={
                q
                  ? 'Proverite ime, e-poštu ili broj telefona.'
                  : 'Kupci se pojavljuju ovde kada naprave nalog u prodavnici.'
              }
              action={
                q ? (
                  <Button variant="secondary" onClick={() => setQInput('')}>
                    Obriši pretragu
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}

        {data && items.length > 0 ? (
          <div
            className={`${ADMIN.card} overflow-hidden transition-opacity duration-300 ${list.loading ? 'opacity-60' : ''}`}
            aria-busy={list.loading}
          >
            <div
              aria-hidden="true"
              className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_8.5rem_8rem_1rem] gap-4 border-b border-cream-100/[0.06] px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-cream-200/45 lg:grid"
            >
              <span>Kupac</span>
              <span>Kontakt</span>
              <span className="text-right">Porudžbine</span>
              <span className="text-right">Potrošeno</span>
              <span className="text-right">Poslednja</span>
              <span />
            </div>
            <ul data-testid="admin-customers-table" className="divide-y divide-cream-100/[0.06]">
              {items.map((row, index) => (
                <motion.li key={row.id} {...itemMotion(reduce, index)}>
                  <CustomerRow row={row} now={now} selected={row.id === selectedId} onOpen={openCustomer} />
                </motion.li>
              ))}
            </ul>
          </div>
        ) : null}

        {data ? (
          <Pagination
            page={data.page}
            pageSize={data.pageSize || PAGE_SIZE}
            total={data.total}
            onChange={(next) => setPage(next)}
            className="mt-4"
          />
        ) : null}
      </section>

      <Drawer
        open={selectedId !== null}
        onClose={closeDrawer}
        title={header ? fullName(header) : 'Kupac'}
        description={header ? header.email : undefined}
        size="md"
        footer={
          customer ? (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
              {customer.active ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => void runAction('reset_password')}
                    loading={acting === 'reset_password'}
                    disabled={acting !== null && acting !== 'reset_password'}
                    icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                    data-testid="admin-customer-reset-password"
                  >
                    Resetuj lozinku
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => void runAction('deactivate')}
                    loading={acting === 'deactivate'}
                    disabled={acting !== null && acting !== 'deactivate'}
                    icon={<UserX className="h-4 w-4" aria-hidden="true" />}
                    data-testid="admin-customer-deactivate"
                  >
                    Isključi nalog
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => void runAction('activate')}
                  loading={acting === 'activate'}
                  disabled={acting !== null && acting !== 'activate'}
                  icon={<UserCheck className="h-4 w-4" aria-hidden="true" />}
                  data-testid="admin-customer-activate"
                >
                  Uključi nalog
                </Button>
              )}
            </div>
          ) : undefined
        }
      >
        {customer ? (
          <CustomerDetailBody customer={customer} now={now} secret={visibleSecret} />
        ) : detail.error && !detail.loading ? (
          <div role="alert" className="flex flex-col items-start gap-3 py-6">
            <AlertCircle className="h-6 w-6 text-rose-300" aria-hidden="true" />
            <p className="font-semibold text-cream-50">Profil kupca nije učitan</p>
            <p className={`text-sm ${ADMIN.muted}`}>{errorMessage(detail.error, 'Pokušajte ponovo za trenutak.')}</p>
            <Button
              variant="secondary"
              onClick={() => void detail.reload()}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Pokušaj ponovo
            </Button>
          </div>
        ) : (
          <div className="space-y-4" aria-busy="true">
            <span className="sr-only">Učitavam profil kupca…</span>
            <div className="grid grid-cols-3 gap-2">
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
              <Skeleton className="h-20 rounded-2xl" />
            </div>
            <SkeletonRows rows={4} />
          </div>
        )}
      </Drawer>
    </>
  )
}

function CustomerRow({
  row,
  now,
  selected,
  onOpen,
}: {
  row: AdminCustomerListItem
  now: number
  selected: boolean
  onOpen: (id: string) => void
}) {
  const name = fullName(row)
  return (
    <button
      type="button"
      data-testid="admin-customer-row"
      data-customer-id={row.id}
      onClick={() => onOpen(row.id)}
      aria-haspopup="dialog"
      className={`group grid w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-4 text-left transition-colors hover:bg-cream-100/[0.04] sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_8.5rem_8rem_1rem] lg:gap-4 ${
        selected ? 'bg-leaf-400/[0.06]' : ''
      } ${ADMIN.focus} focus-visible:ring-inset focus-visible:ring-offset-0`}
    >
      <span className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
        <span
          aria-hidden="true"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ring-1 ${
            row.active
              ? 'bg-leaf-400/15 text-leaf-200 ring-leaf-300/20'
              : 'bg-cream-100/[0.05] text-cream-200/50 ring-cream-100/10'
          }`}
        >
          {initials(name)}
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className={`truncate text-[15px] font-semibold ${row.active ? 'text-cream-50' : 'text-cream-200/60'}`}>
              {name}
            </span>
            {!row.active ? <Chip tone="rose">isključen</Chip> : null}
          </span>
          <span className={`block truncate text-xs ${ADMIN.muted}`}>{row.email}</span>
        </span>
      </span>

      <span className={`col-span-3 row-start-2 min-w-0 text-xs lg:col-span-1 lg:row-start-auto ${ADMIN.muted}`}>
        <span className="block truncate tabular-nums">
          {row.phone ? formatPhoneDisplay(row.phone) : 'Telefon nije upisan'}
        </span>
        {row.city ? <span className="block truncate">{row.city}</span> : null}
      </span>

      <span className="col-span-3 row-start-3 flex flex-wrap gap-1.5 lg:hidden">
        <Chip tone="gray" icon={<ShoppingBag aria-hidden="true" />}>
          {formatNumber(row.orderCount)} {plural(row.orderCount, 'porudžbina', 'porudžbine', 'porudžbina')}
        </Chip>
        {row.totalSpent > 0 ? <Chip tone="leaf">{formatRsd(row.totalSpent)}</Chip> : null}
        {row.lastOrderAt ? (
          <Chip tone="gray">
            poslednja <span suppressHydrationWarning>{timeAgo(row.lastOrderAt, now)}</span>
          </Chip>
        ) : null}
      </span>

      <span className="hidden text-right text-sm font-semibold tabular-nums text-cream-100 lg:block">
        {formatNumber(row.orderCount)}
      </span>
      <span className="hidden text-right text-sm font-semibold tabular-nums text-cream-100 lg:block">
        {formatRsd(row.totalSpent)}
      </span>
      <span className={`hidden text-right text-xs lg:block ${ADMIN.muted}`}>
        {row.lastOrderAt ? (
          <time dateTime={row.lastOrderAt} title={formatDateTime(row.lastOrderAt)} suppressHydrationWarning>
            {timeAgo(row.lastOrderAt, now)}
          </time>
        ) : (
          'bez porudžbina'
        )}
      </span>
      <ChevronRight
        className="col-start-3 row-start-1 h-4 w-4 justify-self-end text-cream-200/30 transition group-hover:translate-x-0.5 group-hover:text-cream-100/70 lg:col-start-auto lg:row-start-auto"
        aria-hidden="true"
      />
    </button>
  )
}

function CustomerDetailBody({
  customer,
  now,
  secret,
}: {
  customer: AdminCustomerDetail
  now: number
  secret: string | null
}) {
  const reduce = useReducedMotion()
  const address = [customer.address, [customer.postalCode, customer.city].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="space-y-6" data-testid="admin-customer-detail" data-customer-id={customer.id}>
      <div className="flex flex-wrap items-center gap-2">
        {customer.active ? (
          <Chip tone="leaf" icon={<UserCheck aria-hidden="true" />}>
            Nalog je aktivan
          </Chip>
        ) : (
          <Chip tone="rose" icon={<UserX aria-hidden="true" />}>
            Nalog je isključen
          </Chip>
        )}
        <Chip tone="gray">Nalog od {formatDate(customer.createdAt)}</Chip>
        <Chip tone="gray">
          {customer.lastLoginAt ? (
            <>
              Prijava <span suppressHydrationWarning>{timeAgo(customer.lastLoginAt, now)}</span>
            </>
          ) : (
            'Bez prijave'
          )}
        </Chip>
      </div>

      {secret ? (
        <OneTimeSecret
          secret={secret}
          testId="admin-customer-temp-password"
          instruction={
            <>
              Javite je kupcu telefonom{customer.phone ? ` (${formatPhoneDisplay(customer.phone)})` : ''}. Kupac se
              prijavljuje svojom e-poštom i ovom lozinkom, a zatim može da postavi novu lozinku na stranici svog naloga u
              prodavnici.
            </>
          }
        />
      ) : null}

      <dl className="grid grid-cols-3 gap-2">
        <div className={`${ADMIN.inset} p-3`}>
          <dt className={`text-[11px] font-semibold ${ADMIN.subtle}`}>Porudžbine</dt>
          <dd className="mt-1 font-display text-2xl text-cream-50">
            <CountUp value={customer.orderCount} />
          </dd>
        </div>
        <div className={`${ADMIN.inset} col-span-2 p-3`}>
          <dt className={`text-[11px] font-semibold ${ADMIN.subtle}`}>Potrošeno (bez otkazanih i vraćenih)</dt>
          <dd className="mt-1 font-display text-2xl text-cream-50">
            <CountUp value={customer.totalSpent} format="rsd" />
          </dd>
        </div>
      </dl>

      <section aria-labelledby="customer-contact-title">
        <h3 id="customer-contact-title" className={`text-[11px] font-bold uppercase tracking-wider ${ADMIN.subtle}`}>
          Kontakt
        </h3>
        <ul className="mt-2 space-y-1 text-sm">
          <li>
            <a
              href={`mailto:${customer.email}`}
              className={`-mx-2 flex min-h-[44px] items-center gap-3 rounded-xl px-2 text-cream-100 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
            >
              <Mail className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
              <span className="min-w-0 truncate">{customer.email}</span>
            </a>
          </li>
          {customer.phone ? (
            <li>
              <a
                href={`tel:${customer.phone}`}
                className={`-mx-2 flex min-h-[44px] items-center gap-3 rounded-xl px-2 text-cream-100 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
              >
                <Phone className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                <span className="tabular-nums">{formatPhoneDisplay(customer.phone)}</span>
              </a>
            </li>
          ) : null}
          <li className="flex min-h-[44px] items-center gap-3 text-cream-100">
            <MapPin className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
            <span className={address ? 'min-w-0' : ADMIN.muted}>{address || 'Adresa nije upisana'}</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="customer-orders-title">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="customer-orders-title" className={`text-[11px] font-bold uppercase tracking-wider ${ADMIN.subtle}`}>
            Porudžbine
          </h3>
          {customer.orders.length > 0 && customer.orderCount > customer.orders.length ? (
            <span className={`text-[11px] ${ADMIN.subtle}`}>poslednjih {customer.orders.length}</span>
          ) : null}
        </div>
        {customer.orders.length === 0 ? (
          <p className={`mt-2 text-sm ${ADMIN.muted}`}>Kupac još nema porudžbina preko naloga.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {customer.orders.map((order, index) => (
              <motion.li key={order.id} {...itemMotion(reduce, index)}>
                <Link
                  href={`/admin/porudzbine/${order.code}`}
                  className={`group flex min-h-[56px] items-center gap-3 rounded-2xl bg-cream-100/[0.03] px-3 py-2.5 ring-1 ring-cream-100/[0.06] transition hover:bg-cream-100/[0.06] ${ADMIN.focus}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-cream-50">{orderCodeLabel(order.code)}</span>
                      <StatusBadge status={order.status} method={order.deliveryMethod} theme="dark" size="sm" />
                    </span>
                    <span className={`mt-0.5 block text-xs ${ADMIN.muted}`}>
                      <span suppressHydrationWarning>{formatDateTime(order.createdAt)}</span> ·{' '}
                      {formatNumber(order.itemCount)} {plural(order.itemCount, 'artikal', 'artikla', 'artikala')}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-cream-100">{formatRsd(order.total)}</span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-cream-200/30 transition group-hover:translate-x-0.5 group-hover:text-cream-100/70"
                    aria-hidden="true"
                  />
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
