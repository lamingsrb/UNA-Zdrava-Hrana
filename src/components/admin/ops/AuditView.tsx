'use client'

// Kontrolna tabla — dnevnik izmena: ko je šta menjao i kada. Filter po vrsti (porudžbine, proizvodi, …),
// 30 zapisa po strani, grupisano po danima, osvežava se na minut. API: GET /api/admin/dnevnik?entity=&strana=.
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Clock, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  EmptyState,
  IconButton,
  Pagination,
  SegmentedControl,
  SkeletonRows,
  useApiData,
  type ChipTone,
  type SegmentOption,
} from '@/components/admin/ui'
import { errorMessage, withQuery } from '@/lib/shop/api-client'
import type { AuditEntity, AuditLogItem, AuditLogPage } from '@/lib/shop/audit'
import { formatDate, formatDateTime, formatNumber, formatTime, plural, timeAgo } from '@/lib/shop/format'
import {
  AUDIT_ENTITIES,
  ENTITY_LABELS,
  auditActionLabel,
  auditEntityHref,
  describeAuditDetails,
  initials,
  isAuditEntity,
} from './labels'
import { itemMotion } from './motion'

type EntityFilter = AuditEntity | 'all'

const PAGE_PATH = '/admin/dnevnik'
const DAY_MS = 24 * 60 * 60 * 1000

const ENTITY_TONE: Record<AuditEntity, ChipTone> = {
  order: 'sky',
  product: 'leaf',
  category: 'violet',
  customer: 'honey',
  staff: 'rose',
  settings: 'gray',
  import: 'violet',
}

const FILTER_OPTIONS: SegmentOption<EntityFilter>[] = [{ value: 'all', label: 'Sve' }].concat(
  AUDIT_ENTITIES.map((entity) => ({ value: entity, label: ENTITY_LABELS[entity] })),
) as SegmentOption<EntityFilter>[]

interface DayGroup {
  key: string
  items: AuditLogItem[]
}

function groupByDay(items: AuditLogItem[]): DayGroup[] {
  const groups: DayGroup[] = []
  items.forEach((item) => {
    const key = formatDate(item.createdAt)
    const last = groups.length ? groups[groups.length - 1] : null
    if (last && last.key === key) last.items.push(item)
    else groups.push({ key, items: [item] })
  })
  return groups
}

function syncUrl(entity: EntityFilter, page: number) {
  try {
    const url = withQuery(PAGE_PATH, { entity: entity === 'all' ? null : entity, strana: page > 1 ? page : null })
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // adresa je samo udobnost — prikaz radi i bez nje
  }
}

export function AuditView({ initialEntity, initialPage }: { initialEntity: AuditEntity | null; initialPage: number }) {
  const reduce = useReducedMotion()
  const [entity, setEntity] = useState<EntityFilter>(initialEntity || 'all')
  const [page, setPage] = useState(Math.max(1, initialPage))
  const [now, setNow] = useState(() => Date.now())
  const listRef = useRef<HTMLDivElement>(null)

  const path = withQuery('/api/admin/dnevnik', {
    entity: entity === 'all' ? null : entity,
    strana: page > 1 ? page : null,
  })
  const { data, error, loading, refreshing, reload } = useApiData<AuditLogPage>(path, { refreshMs: 60000 })

  useEffect(() => {
    syncUrl(entity, page)
  }, [entity, page])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  // strana van opsega (npr. posle filtera) → poslednja postojeća
  useEffect(() => {
    if (!data || data.items.length > 0 || data.total === 0 || page <= 1) return
    setPage(Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize))))
  }, [data, page])

  const groups = useMemo(() => (data ? groupByDay(data.items) : []), [data])
  const todayKey = formatDate(new Date(now))
  const yesterdayKey = formatDate(new Date(now - DAY_MS))

  const changeEntity = (next: EntityFilter) => {
    setEntity(next)
    setPage(1)
  }

  const changePage = (next: number) => {
    setPage(next)
    const list = listRef.current
    if (list) list.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
  }

  const busy = loading || refreshing
  const total = data ? data.total : 0

  return (
    <>
      <AdminPageHeader
        eyebrow="Pregled rada"
        title="Dnevnik izmena"
        description="Ko je šta menjao: porudžbine, proizvodi, kategorije, kupci, tim i podešavanja."
        actions={
          <IconButton
            label="Osveži dnevnik"
            variant="secondary"
            onClick={() => void reload()}
            disabled={busy}
            icon={<RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />}
          />
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl<EntityFilter>
          value={entity}
          onChange={changeEntity}
          options={FILTER_OPTIONS}
          ariaLabel="Vrsta izmene"
          size="sm"
          className="max-w-full"
        />
        {data ? (
          <p className={`text-xs ${ADMIN.subtle}`} aria-live="polite">
            {total === 0
              ? 'Nema zapisa'
              : `Ukupno ${formatNumber(total)} ${plural(total, 'zapis', 'zapisa', 'zapisa')}`}
          </p>
        ) : null}
      </div>

      <div
        ref={listRef}
        data-testid="admin-audit-table"
        aria-busy={loading}
        className={`scroll-mt-24 ${ADMIN.card} overflow-hidden transition-opacity duration-200 ${
          loading && data ? 'opacity-60' : ''
        }`}
      >
        {!data && loading ? (
          <div className="p-5 sm:p-6">
            <SkeletonRows rows={6} />
          </div>
        ) : !data && error ? (
          <EmptyState
            icon={<Clock className="h-6 w-6" aria-hidden="true" />}
            title="Dnevnik nije učitan"
            description={errorMessage(error, 'Pokušajte ponovo za trenutak.')}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Pokušaj ponovo
              </Button>
            }
          />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-6 w-6" aria-hidden="true" />}
            title={entity === 'all' ? 'Još nema zabeleženih izmena' : 'Nema izmena ove vrste'}
            description={
              entity === 'all'
                ? 'Svaka izmena proizvoda, porudžbina, tima i podešavanja upisuje se ovde.'
                : `U delu „${ENTITY_LABELS[entity]}“ još nema zabeleženih izmena.`
            }
            action={
              entity === 'all' ? null : (
                <Button variant="secondary" onClick={() => changeEntity('all')}>
                  Prikaži sve
                </Button>
              )
            }
          />
        ) : (
          groups.map((group, groupIndex) => (
            <section key={group.key} aria-label={group.key}>
              <h2
                className={`sticky top-0 z-[1] border-b border-cream-100/[0.06] bg-forest-950/90 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] backdrop-blur sm:px-5 ${ADMIN.subtle} ${
                  groupIndex > 0 ? 'border-t' : ''
                }`}
                suppressHydrationWarning
              >
                {group.key === todayKey ? 'Danas' : group.key === yesterdayKey ? 'Juče' : group.key}
              </h2>
              <ol className="divide-y divide-cream-100/[0.06]">
                {group.items.map((item, index) => (
                  <AuditRow key={item.id} item={item} now={now} motionProps={itemMotion(reduce, index)} />
                ))}
              </ol>
            </section>
          ))
        )}
      </div>

      {data && data.total > data.pageSize ? (
        <Pagination
          page={page}
          pageSize={data.pageSize}
          total={data.total}
          onChange={changePage}
          className="mt-4"
        />
      ) : null}
    </>
  )
}

function AuditRow({
  item,
  now,
  motionProps,
}: {
  item: AuditLogItem
  now: number
  motionProps: ReturnType<typeof itemMotion>
}) {
  const entity = isAuditEntity(item.entity) ? item.entity : null
  const href = auditEntityHref(item.entity, item.entityId)
  const details = describeAuditDetails(item.details)
  const actor = item.actorName || 'Sistem'

  return (
    <motion.li
      {...motionProps}
      data-testid="admin-audit-row"
      data-entity={item.entity}
      className="flex gap-3 px-4 py-3.5 sm:px-5"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ring-1 ${
          item.actorName
            ? 'bg-leaf-400/15 text-leaf-200 ring-leaf-300/20'
            : 'bg-cream-100/[0.06] text-cream-200/70 ring-cream-100/10'
        }`}
      >
        {item.actorName ? initials(item.actorName) : 'S'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-cream-50">
          <span className="font-semibold">{actor}</span>
          <span className={ADMIN.subtle}> · </span>
          {auditActionLabel(item.action, item.entity)}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Chip tone={entity ? ENTITY_TONE[entity] : 'gray'}>{entity ? ENTITY_LABELS[entity] : item.entity}</Chip>
          {href ? (
            <Link
              href={href}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-1.5 text-xs font-semibold ${ADMIN.link} ${ADMIN.focus}`}
            >
              Otvori
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        {details.length > 0 ? (
          <ul className="mt-1.5 space-y-0.5">
            {details.map((line, index) => (
              <li key={`${index}:${line}`} className={`break-words text-xs leading-relaxed ${ADMIN.muted}`}>
                {line}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <time
        dateTime={item.createdAt}
        title={formatDateTime(item.createdAt)}
        className="shrink-0 text-right text-xs tabular-nums"
        suppressHydrationWarning
      >
        <span className="block font-semibold text-cream-100">{formatTime(item.createdAt)}</span>
        <span className={`block ${ADMIN.subtle}`}>{timeAgo(item.createdAt, now)}</span>
      </time>
    </motion.li>
  )
}
