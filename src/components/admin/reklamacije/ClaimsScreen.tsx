'use client'

// Reklamacije, odustanci i povrati. Zakonski rokovi: odgovor za 8 dana, rešenje za 15 dana od prijema.
import { ChevronRight, Phone, Plus, RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ADMIN, AdminPageHeader, Button, Chip, EmptyState, Field, Modal, Select, SkeletonRows, TextArea, TextInput, useApiData, useToast } from '@/components/admin/ui'
import { CLAIMS_API, CLAIM_KINDS, ClaimSheet } from '@/components/pult/order/ClaimSheet'
import type { ClaimStatus, ClaimView } from '@/lib/shop/admin/claims'
import { apiPatch, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import { formatDate, formatRsd, orderCodeLabel, plural } from '@/lib/shop/format'

const STATUS: Record<ClaimStatus, string> = {
  otvorena: 'Čeka odgovor',
  odgovoreno: 'Odgovoreno',
  resena: 'Rešena',
  odbijena: 'Odbijena',
}

function deadline(claim: ClaimView): { text: string; tone: 'rose' | 'honey' | 'gray' } | null {
  if (claim.daysLeft === null) return null
  const what = claim.status === 'otvorena' ? 'odgovor' : 'rešenje'
  if (claim.daysLeft < 0) return { text: `Rok za ${what} je prošao`, tone: 'rose' }
  if (claim.daysLeft === 0) return { text: `Danas je rok za ${what}`, tone: 'rose' }
  return { text: `Za ${what} još ${claim.daysLeft} ${plural(claim.daysLeft, 'dan', 'dana', 'dana')}`, tone: claim.daysLeft <= 2 ? 'honey' : 'gray' }
}

const kindLabel = (kind: ClaimView['kind']) => (CLAIM_KINDS.filter((k) => k.value === kind)[0] || CLAIM_KINDS[0]).label

export function ClaimsScreen() {
  const { data, error, loading, reload } = useApiData<ClaimView[]>(CLAIMS_API, { refreshMs: 60000 })
  const [active, setActive] = useState<ClaimView | null>(null)
  const [adding, setAdding] = useState(false)

  const claims = data || []
  const open = claims.filter((c) => c.status === 'otvorena' || c.status === 'odgovoreno')
  const done = claims.filter((c) => c.status === 'resena' || c.status === 'odbijena')

  return (
    <>
      <AdminPageHeader
        title="Reklamacije"
        actions={
          <Button onClick={() => setAdding(true)} icon={<Plus className="h-4 w-4" aria-hidden="true" />}>
            Nova
          </Button>
        }
      />
      {loading ? (
        <div className={`${ADMIN.card} p-5`} role="status">
          <span className="sr-only">Učitavam reklamacije…</span>
          <SkeletonRows rows={4} />
        </div>
      ) : error && !data ? (
        <div role="alert" className={`${ADMIN.card} p-6 text-center`}>
          <p className="font-bold text-forest-900">{errorMessage(error, 'Reklamacije trenutno ne mogu da se učitaju.')}</p>
          <Button className="mt-4" onClick={() => void reload()}>
            Pokušaj ponovo
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          {open.length ? (
            <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06] overflow-hidden`}>
              {open.map((claim) => (
                <ClaimRow key={claim.id} claim={claim} onOpen={() => setActive(claim)} />
              ))}
            </ul>
          ) : (
            <div className={ADMIN.card}>
              <EmptyState icon={<RotateCcw aria-hidden="true" />} title="Nema otvorenih reklamacija" description="Upisuju se iz menija porudžbine u Pultu ili ovde, kad se kupac javi." />
            </div>
          )}
          {done.length ? (
            <section aria-labelledby="zavrsene">
              <h2 id="zavrsene" className="mb-2 px-1 text-lg font-extrabold tracking-tight text-forest-900">
                Završene
              </h2>
              <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06] overflow-hidden`}>
                {done.map((claim) => (
                  <ClaimRow key={claim.id} claim={claim} onOpen={() => setActive(claim)} />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
      <ClaimSheet open={adding} order={null} onClose={() => setAdding(false)} onSaved={() => void reload()} />
      <ClaimDialog claim={active} onClose={() => setActive(null)} onSaved={() => void reload()} />
    </>
  )
}

function ClaimRow({ claim, onOpen }: { claim: ClaimView; onOpen: () => void }) {
  const due = deadline(claim)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-forest-900/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 sm:px-5"
      >
        <span className="min-w-0 flex-1 leading-snug">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[15px] font-bold text-forest-900">{claim.customer || kindLabel(claim.kind)}</span>
            {claim.orderCode ? <span className="text-sm font-semibold tabular-nums text-forest-900/60">{orderCodeLabel(claim.orderCode)}</span> : null}
            {due ? <Chip tone={due.tone}>{due.text}</Chip> : <Chip tone={claim.status === 'resena' ? 'leaf' : 'gray'}>{STATUS[claim.status]}</Chip>}
          </span>
          <span className="mt-1 line-clamp-2 block text-sm text-forest-900/70">{claim.description}</span>
          <span className="mt-0.5 block text-[13px] text-forest-900/55">
            {kindLabel(claim.kind)}, primljena {formatDate(claim.receivedAt)}
            {claim.refundAmount ? `, vraćeno ${formatRsd(claim.refundAmount)}` : ''}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-forest-900/30" aria-hidden="true" />
      </button>
    </li>
  )
}

function ClaimDialog({ claim, onClose, onSaved }: { claim: ClaimView | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [status, setStatus] = useState<ClaimStatus>('otvorena')
  const [answer, setAnswer] = useState('')
  const [refund, setRefund] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!claim) return
    // sledeći korak je unapred izabran
    setStatus(claim.status === 'otvorena' ? 'odgovoreno' : claim.status === 'odgovoreno' ? 'resena' : claim.status)
    setAnswer(claim.resolution || '')
    setRefund(claim.refundAmount === null ? '' : String(claim.refundAmount).replace('.', ','))
    setErrors({})
  }, [claim])

  async function save() {
    if (!claim || busy) return
    const amount = refund.trim() ? Number(refund.trim().replace(/\./g, '').replace(',', '.')) : null
    if (amount !== null && !(amount >= 0)) {
      setErrors({ refundAmount: 'Upišite iznos u dinarima.' })
      return
    }
    setBusy(true)
    try {
      await apiPatch(`${CLAIMS_API}/${claim.id}`, { status, resolution: answer.trim() || null, refundAmount: amount })
      toast.success('Sačuvano')
      onSaved()
      onClose()
    } catch (err) {
      const found = fieldErrors(err)
      setErrors(found)
      if (!Object.keys(found).length) toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const due = claim ? deadline(claim) : null
  return (
    <Modal
      open={claim !== null}
      onClose={() => (busy ? undefined : onClose())}
      title={claim ? claim.customer || kindLabel(claim.kind) : ''}
      description={claim ? `${kindLabel(claim.kind)} od ${formatDate(claim.receivedAt)}${claim.createdByName ? `, upisuje ${claim.createdByName}` : ''}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Zatvori
          </Button>
          <Button onClick={() => void save()} loading={busy}>
            Sačuvaj
          </Button>
        </>
      }
    >
      {claim ? (
        <div className="space-y-4">
          {due ? <Chip tone={due.tone}>{due.text}</Chip> : null}
          <p className="whitespace-pre-wrap rounded-2xl bg-forest-900/[0.035] p-4 text-[15px] leading-relaxed text-forest-900">{claim.description}</p>
          <div className="flex flex-wrap gap-2">
            {claim.phone ? (
              <a href={`tel:${claim.phone}`} className={`inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-sm font-bold text-forest-900 ring-1 ring-inset ring-forest-900/15 ${ADMIN.focus}`}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                Pozovi kupca
              </a>
            ) : null}
            {claim.orderCode ? (
              <Link href={`/admin/porudzbine/${claim.orderCode}`} className={`inline-flex h-11 items-center rounded-2xl px-4 text-sm font-bold text-leaf-700 hover:bg-leaf-50 ${ADMIN.focus}`}>
                Porudžbina {orderCodeLabel(claim.orderCode)}
              </Link>
            ) : null}
          </div>
          <Field label="Korak" htmlFor="reklamacija-korak">
            <Select id="reklamacija-korak" value={status} onChange={(e) => setStatus(e.target.value as ClaimStatus)}>
              {(Object.keys(STATUS) as ClaimStatus[]).map((key) => (
                <option key={key} value={key}>
                  {STATUS[key]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Šta je kupcu odgovoreno" htmlFor="reklamacija-odgovor" error={errors.resolution}>
            <TextArea id="reklamacija-odgovor" rows={3} maxLength={2000} value={answer} invalid={Boolean(errors.resolution)} onChange={(e) => setAnswer(e.target.value)} placeholder="npr. zamenjena roba, vraćen novac" />
          </Field>
          <Field label="Vraćeno kupcu" htmlFor="reklamacija-iznos" error={errors.refundAmount}>
            <TextInput id="reklamacija-iznos" inputMode="decimal" value={refund} trailing="RSD" invalid={Boolean(errors.refundAmount)} onChange={(e) => setRefund(e.target.value)} />
          </Field>
        </div>
      ) : null}
    </Modal>
  )
}
