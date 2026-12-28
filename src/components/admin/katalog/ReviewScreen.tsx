'use client'

// Šta čeka odluku vlasnika: cene iz kase koje ne smeju same na sajt i artikli koje kupci traže, a nema ih.
import { ArrowRight, BellRing, Check, Tag } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ADMIN, AdminPageHeader, Button, Chip, EmptyState, SegmentedControl, SkeletonRows, useApiData, useConfirm, useToast } from '@/components/admin/ui'
import type { OwnerInbox, PriceReview, ProductRequest } from '@/lib/shop/admin/inbox'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { formatDateTime, formatPhoneDisplay, formatRsd, plural, timeAgo } from '@/lib/shop/format'

const API = '/api/admin/odluke'
export type ReviewTab = 'cene' | 'trazeno'

export function ReviewScreen({ initialTab }: { initialTab: ReviewTab }) {
  const [tab, setTab] = useState<ReviewTab>(initialTab)
  const { data, error, reload, setData } = useApiData<OwnerInbox>(API)
  const toast = useToast()
  const [busy, setBusy] = useState<number | null>(null)

  useEffect(() => setTab(initialTab), [initialTab])

  async function decide(productId: number, body: unknown, done: string) {
    if (busy !== null) return
    setBusy(productId)
    try {
      setData(await apiPost<OwnerInbox>(API, body))
      toast.success(done)
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
      void reload()
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <AdminPageHeader title="Čeka vašu odluku" backHref="/admin/proizvodi" backLabel="Proizvodi" />
      <SegmentedControl<ReviewTab>
        value={tab}
        onChange={(next) => {
          setTab(next)
          window.history.replaceState(window.history.state, '', next === 'cene' ? window.location.pathname : `${window.location.pathname}?deo=${next}`)
        }}
        ariaLabel="Šta čeka odluku"
        wide
        className="mb-4"
        options={[
          { value: 'cene', label: 'Cene iz kase', count: data && data.prices.length ? data.prices.length : null },
          { value: 'trazeno', label: 'Kupci traže', count: data && data.requests.length ? data.requests.length : null },
        ]}
      />
      {!data ? (
        error ? (
          <div role="alert" className={`${ADMIN.card} p-6 text-center`}>
            <p className="font-bold text-forest-900">{errorMessage(error, 'Spisak trenutno ne može da se učita.')}</p>
            <Button className="mt-4" onClick={() => void reload()}>
              Pokušaj ponovo
            </Button>
          </div>
        ) : (
          <div role="status" className={`${ADMIN.card} p-5`}>
            <span className="sr-only">Učitavam…</span>
            <SkeletonRows rows={5} />
          </div>
        )
      ) : tab === 'cene' ? (
        data.prices.length ? (
          <ul className="grid gap-3 xl:grid-cols-2">
            {data.prices.map((row) => (
              <PriceCard key={row.productId} row={row} busy={busy === row.productId} onDecide={decide} />
            ))}
          </ul>
        ) : (
          <div className={ADMIN.card}>
            <EmptyState icon={<Tag aria-hidden="true" />} title="Cene su usklađene" description="Ovde stiže cena iz kase koja se previše razlikuje, ima drugu jedinicu mere ili ste je na sajtu zaključali." />
          </div>
        )
      ) : data.requests.length ? (
        <ul className="grid gap-3 xl:grid-cols-2">
          {data.requests.map((row) => (
            <RequestCard key={row.productId} row={row} busy={busy === row.productId} onDecide={decide} />
          ))}
        </ul>
      ) : (
        <div className={ADMIN.card}>
          <EmptyState icon={<BellRing aria-hidden="true" />} title="Niko ne čeka artikal" description="Kad kupac na rasprodatom artiklu ostavi broj ili e-adresu, pojavi se ovde." />
        </div>
      )}
    </>
  )
}

type Decide = (productId: number, body: unknown, done: string) => Promise<void>

function why(row: PriceReview): string {
  if (row.reason === 'jedinica') return row.posUnit ? `U kasi se prodaje na ${row.posUnit}, na sajtu na ${row.unit}.` : 'Jedinica mere u kasi je drugačija.'
  if (row.reason === 'zakljucana') return 'Cenu na sajtu ste zaključali.'
  return 'Razlika je prevelika da bi cena prešla sama.'
}

function PriceCard({ row, busy, onDecide }: { row: PriceReview; busy: boolean; onDecide: Decide }) {
  const confirm = useConfirm()
  const per = row.unit === 'kg' ? ' / kg' : ''

  async function take() {
    // cena na pogrešnu jedinicu je najskuplja greška, zato samo tu pitamo još jednom
    if (row.reason === 'jedinica') {
      const yes = await confirm({
        title: `Staviti ${formatRsd(row.posPrice)}${per}?`,
        description: `Na sajtu se ${row.name} prodaje na ${row.unit}, a u kasi na ${row.posUnit || 'drugu jedinicu'}. Proverite da li cena važi za istu količinu.`,
        confirmLabel: 'Stavi cenu',
        cancelLabel: 'Odustani',
        tone: 'honey',
      })
      if (!yes) return
    }
    await onDecide(row.productId, { action: 'cena', productId: row.productId, choice: 'kasa', posPrice: row.posPrice }, 'Cena iz kase je na sajtu')
  }

  return (
    <li className={`${ADMIN.card} flex flex-col p-4 sm:p-5`}>
      <Link href={`/admin/proizvodi/${row.productId}`} className={`rounded-lg text-[15px] font-bold leading-snug text-forest-900 hover:underline ${ADMIN.focus}`}>
        {row.name}
      </Link>
      <p className="mt-0.5 text-sm text-forest-900/65">{why(row)}</p>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-forest-900/[0.035] px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-forest-900/60">Na sajtu</p>
          <p className="truncate text-lg font-extrabold tabular-nums text-forest-900">
            {formatRsd(row.shopPrice)}
            <span className="text-sm font-semibold text-forest-900/60">{per}</span>
          </p>
        </div>
        <ArrowRight className="h-5 w-5 shrink-0 text-forest-900/35" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-right">
          <p className="text-[13px] font-semibold text-forest-900/60">U kasi</p>
          <p className="truncate text-lg font-extrabold tabular-nums text-forest-900">{formatRsd(row.posPrice)}</p>
        </div>
      </div>
      <p className="mt-2 text-[13px] text-forest-900/55">Očitano {formatDateTime(row.capturedAt)}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void onDecide(row.productId, { action: 'cena', productId: row.productId, choice: 'sajt', posPrice: row.posPrice }, 'Cena na sajtu ostaje')}
        >
          Ostavi sajt
        </Button>
        <Button loading={busy} onClick={() => void take()}>
          Uzmi iz kase
        </Button>
      </div>
    </li>
  )
}

function RequestCard({ row, busy, onDecide }: { row: ProductRequest; busy: boolean; onDecide: Decide }) {
  const n = row.contacts.length
  return (
    <li className={`${ADMIN.card} flex flex-col p-4 sm:p-5`}>
      <div className="flex items-start justify-between gap-3">
        <Link href={`/admin/proizvodi/${row.productId}`} className={`rounded-lg text-[15px] font-bold leading-snug text-forest-900 hover:underline ${ADMIN.focus}`}>
          {row.name}
        </Link>
        {row.available ? <Chip tone="leaf">Stigao je</Chip> : <Chip tone="gray">Još ga nema</Chip>}
      </div>
      <ul className="mt-2 divide-y divide-forest-900/[0.06]">
        {row.contacts.map((c, i) => {
          const mail = c.contact.indexOf('@') > 0
          return (
            <li key={i} className="flex items-center justify-between gap-3">
              <a href={mail ? `mailto:${c.contact}` : `tel:${c.contact}`} className={`flex min-h-[44px] min-w-0 items-center truncate rounded-lg text-[15px] font-semibold text-leaf-700 hover:text-leaf-800 ${ADMIN.focus}`}>
                {mail ? c.contact : formatPhoneDisplay(c.contact)}
              </a>
              <span className="shrink-0 text-[13px] text-forest-900/55">{timeAgo(c.at)}</span>
            </li>
          )
        })}
      </ul>
      <Button
        variant="secondary"
        className="mt-3"
        loading={busy}
        icon={<Check className="h-4 w-4" aria-hidden="true" />}
        onClick={() => void onDecide(row.productId, { action: 'javljeno', productId: row.productId }, 'Skinuto sa spiska')}
      >
        {plural(n, 'Kupcu je javljeno', 'Kupcima je javljeno', 'Kupcima je javljeno')}
      </Button>
    </li>
  )
}
