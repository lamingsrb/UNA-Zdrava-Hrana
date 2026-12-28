'use client'

// Otkupnina: šta je isporučeno a nije leglo na račun. Uplate se obeležavaju grupno, kako stižu na izvodu.
import { Banknote, Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ADMIN, Button, EmptyState, useToast } from '@/components/admin/ui'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { belgradeDay, formatDate, formatNumber, formatRsd, orderCodeLabel, plural } from '@/lib/shop/format'
import type { CodOverview, CodRow } from '@/lib/shop/shipping'
import { BOARD_API } from './shared'

export function CodPanel({
  cod,
  dueDays,
  orderHref,
  onChanged,
}: {
  cod: CodOverview
  dueDays: number
  orderHref: (code: number) => string
  onChanged: () => void
}) {
  const toast = useToast()
  const [picked, setPicked] = useState<Record<string, true>>({})
  const [paidAt, setPaidAt] = useState(() => belgradeDay())
  const [busy, setBusy] = useState(false)

  const chosen = cod.open.filter((row) => picked[row.id])
  const total = chosen.reduce((sum, row) => sum + row.amount, 0)
  const all = chosen.length === cod.open.length

  function toggle(id: string) {
    setPicked((current) => {
      const next = { ...current }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }

  function toggleAll() {
    const next: Record<string, true> = {}
    if (!all) cod.open.forEach((row) => (next[row.id] = true))
    setPicked(next)
  }

  async function save() {
    if (busy || !chosen.length) return
    setBusy(true)
    try {
      const result = await apiPost<{ count: number; total: number }>(`${BOARD_API}/otkupnina`, { orderIds: chosen.map((row) => row.id), paidAt })
      toast.success(`Uplaćeno ${formatRsd(result.total)}`, `${result.count} ${plural(result.count, 'porudžbina', 'porudžbine', 'porudžbina')}`)
      setPicked({})
    } catch (err) {
      toast.error('Uplata nije upisana', errorMessage(err))
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  const tiles = [
    { label: 'Čeka uplatu', value: cod.openTotal, alarm: false },
    { label: `Kasni preko ${dueDays} dana`, value: cod.overdueTotal, alarm: cod.overdueTotal > 0 },
    { label: 'Još putuje', value: cod.onTheWayTotal, alarm: false },
    { label: 'Leglo ovog meseca', value: cod.paidThisMonth, alarm: false },
  ]

  return (
    <div className={chosen.length ? 'space-y-4 pb-28 lg:pb-0' : 'space-y-4'}>
      <dl className={`${ADMIN.card} grid grid-cols-2 overflow-hidden lg:grid-cols-4`}>
        {tiles.map((tile, i) => (
          <div key={tile.label} className={`flex flex-col-reverse border-forest-900/[0.06] px-4 py-3.5 sm:px-5 ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
            <dt className="mt-0.5 text-[13px] font-semibold text-forest-900/60">{tile.label}</dt>
            <dd className={`text-[20px] font-extrabold leading-tight tracking-tight tabular-nums sm:text-[24px] ${tile.alarm ? 'text-rose-700' : tile.value ? 'text-forest-900' : 'text-forest-900/30'}`}>
              {formatRsd(tile.value)}
            </dd>
          </div>
        ))}
      </dl>

      {cod.open.length ? (
        <section aria-labelledby="ceka-uplatu">
          <div className="mb-2 flex items-center justify-between gap-3 px-1">
            <h2 id="ceka-uplatu" className="text-lg font-extrabold tracking-tight text-forest-900">
              Čeka uplatu
            </h2>
            <button type="button" onClick={toggleAll} className={`min-h-[44px] rounded-xl px-2 text-sm font-bold text-leaf-700 hover:text-leaf-800 ${ADMIN.focus}`}>
              {all ? 'Poništi izbor' : 'Izaberi sve'}
            </button>
          </div>
          <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06] overflow-hidden`}>
            {cod.open.map((row) => (
              <OpenRow key={row.id} row={row} selected={Boolean(picked[row.id])} onToggle={() => toggle(row.id)} href={orderHref(row.code)} />
            ))}
          </ul>
        </section>
      ) : (
        <div className={ADMIN.card}>
          <EmptyState icon={<Banknote aria-hidden="true" />} title="Sva otkupnina je legla na račun" description="Isporučene porudžbine čekaju ovde dok ne potvrdite uplatu sa izvoda." />
        </div>
      )}

      {chosen.length ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem_+_env(safe-area-inset-bottom))] z-30 border-t border-forest-900/[0.08] bg-white px-4 py-3 lg:sticky lg:bottom-4 lg:rounded-[24px] lg:border-0 lg:px-5 lg:shadow-lift lg:ring-1 lg:ring-forest-900/[0.07]">
          <div className="mx-auto flex max-w-xl items-center gap-2 lg:max-w-none">
            <p className="hidden flex-1 text-[15px] font-semibold text-forest-900/75 lg:block">
              Izabrano {chosen.length} {plural(chosen.length, 'porudžbina', 'porudžbine', 'porudžbina')}
            </p>
            <label className="sr-only" htmlFor="datum-uplate">
              Datum uplate sa izvoda
            </label>
            <input id="datum-uplate" type="date" value={paidAt} max={belgradeDay()} onChange={(e) => setPaidAt(e.target.value)} className={`${ADMIN.input} h-12 w-[9.5rem] shrink-0`} />
            <Button size="lg" loading={busy} disabled={!paidAt} onClick={() => void save()} className="min-w-0 flex-1 px-3 lg:flex-none lg:px-6">
              Leglo {formatRsd(total)}
            </Button>
          </div>
        </div>
      ) : null}

      {cod.recentlyPaid.length ? (
        <details className={`${ADMIN.card} px-4 sm:px-5`}>
          <summary className={`flex min-h-[52px] cursor-pointer items-center rounded-xl text-[15px] font-bold text-forest-900 ${ADMIN.focus}`}>Poslednje uplate</summary>
          <ul className="divide-y divide-forest-900/[0.06] pb-2">
            {cod.recentlyPaid.map((row) => (
              <li key={row.id}>
                <Link href={orderHref(row.code)} className={`flex min-h-[48px] items-center gap-3 rounded-xl ${ADMIN.focus}`}>
                  <span className="min-w-0 flex-1 truncate text-[15px] text-forest-900">
                    <span className="font-bold tabular-nums">{orderCodeLabel(row.code)}</span> {row.name}
                  </span>
                  <span className="shrink-0 text-sm text-forest-900/60">{formatDate(`${row.paidAt}T12:00:00`)}</span>
                  <span className={`shrink-0 text-[15px] font-bold tabular-nums ${row.paidAmount !== null && row.paidAmount < row.amount ? 'text-rose-700' : 'text-forest-900'}`}>
                    {formatRsd(row.paidAmount === null ? row.amount : row.paidAmount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

function OpenRow({ row, selected, onToggle, href }: { row: CodRow; selected: boolean; onToggle: () => void; href: string }) {
  return (
    <li className={`flex items-center transition-colors ${selected ? 'bg-leaf-50' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`${orderCodeLabel(row.code)}, ${row.name}, ${formatRsd(row.amount)}`}
        onClick={onToggle}
        className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 sm:px-5"
      >
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ring-2 ring-inset transition-colors ${selected ? 'bg-leaf-700 text-white ring-leaf-700' : 'bg-white text-transparent ring-forest-900/20'}`}>
          <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block truncate text-[15px] font-bold text-forest-900">{row.name}</span>
          <span className={`block truncate text-sm ${row.overdue ? 'font-semibold text-rose-700' : 'text-forest-900/65'}`}>
            {row.city ? `${row.city}, ` : ''}isporučeno {row.days === 0 ? 'danas' : row.days === 1 ? 'juče' : `pre ${formatNumber(row.days)} ${plural(row.days, 'dan', 'dana', 'dana')}`}
          </span>
        </span>
      </button>
      <Link href={href} className={`group mr-2 flex min-h-[52px] shrink-0 flex-col items-end justify-center rounded-xl px-2.5 leading-snug tabular-nums ${ADMIN.focus}`}>
        <span className="text-[15px] font-extrabold text-forest-900">{formatRsd(row.amount)}</span>
        <span className="text-sm font-bold text-leaf-700 group-hover:text-leaf-800">{orderCodeLabel(row.code)}</span>
      </Link>
    </li>
  )
}
