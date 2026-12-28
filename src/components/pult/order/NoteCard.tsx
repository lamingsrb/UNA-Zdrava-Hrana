'use client'

// Interna napomena i istorija porudžbine; kupac ih ne vidi.
import { ChevronDown, History, Loader2, StickyNote } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/admin/ui'
import { errorMessage } from '@/lib/shop/api-client'
import { formatDateTime } from '@/lib/shop/format'
import { statusLabel } from '@/lib/shop/order-status'
import type { StaffOrderDetail } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { PULT_CARD, PULT_FOCUS, pultButton } from '../shared'

function eventText(event: StaffOrderDetail['events'][number], order: StaffOrderDetail): string {
  if (event.kind === 'created') return event.message || 'Porudžbina je stigla'
  if (event.kind === 'status' && event.toStatus) {
    const label = statusLabel(event.toStatus, order.deliveryMethod)
    return event.message ? `${label}: ${event.message}` : label
  }
  return event.message || 'Izmena porudžbine'
}

export function NoteCard({ order, run }: { order: StaffOrderDetail; run: (action: StaffOrderActionInput) => Promise<StaffOrderDetail | null> }) {
  const toast = useToast()
  const [note, setNote] = useState(order.internalNote || '')
  const [busy, setBusy] = useState(false)
  const dirty = useRef(false)

  // napomena druge radnice stiže dok se ovde ne piše
  useEffect(() => {
    if (!dirty.current) setNote(order.internalNote || '')
  }, [order.internalNote])

  const changed = (note.trim() || null) !== (order.internalNote || null)

  async function save() {
    if (busy) return
    setBusy(true)
    try {
      const fresh = await run({ action: 'note', internalNote: note.trim() || null })
      if (fresh) {
        dirty.current = false
        toast.success('Napomena je sačuvana')
      }
    } catch (err) {
      toast.error('Napomena nije sačuvana', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Napomena i istorija" className={`${PULT_CARD} px-4 py-1.5`}>
      <div className="flex items-start gap-2.5 py-2.5">
        <StickyNote className="mt-0.5 h-5 w-5 shrink-0 text-forest-900/45" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <label htmlFor="interna-napomena" className="sr-only">
            Interna napomena
          </label>
          <textarea
            id="interna-napomena"
            rows={note.length > 60 ? 3 : 1}
            maxLength={1000}
            value={note}
            placeholder="Interna napomena, kupac je ne vidi"
            onChange={(event) => {
              dirty.current = true
              setNote(event.target.value)
            }}
            className="block w-full resize-none bg-transparent text-[15px] font-semibold leading-snug text-forest-900 placeholder:font-medium placeholder:text-forest-900/50 focus:outline-none"
          />
          {changed ? (
            <button type="button" onClick={() => void save()} disabled={busy} className={pultButton('soft', 'mt-2 min-h-[44px] px-4 text-sm')}>
              {busy ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Sačuvaj napomenu
            </button>
          ) : null}
        </div>
      </div>

      {order.events.length > 0 ? (
        <details className="group border-t border-forest-900/[0.07]">
          <summary className={`flex min-h-[48px] cursor-pointer list-none items-center gap-2.5 rounded-xl text-[15px] font-bold text-forest-900/75 [&::-webkit-details-marker]:hidden ${PULT_FOCUS}`}>
            <History className="h-5 w-5 text-forest-900/45" aria-hidden="true" />
            Istorija
            <ChevronDown className="ml-auto h-5 w-5 text-forest-900/40 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ol className="space-y-3 pb-3 pl-[30px]">
            {order.events
              .slice()
              .reverse()
              .map((event) => (
                <li key={event.id} className="text-sm">
                  <span className="block font-semibold leading-snug text-forest-900/85">{eventText(event, order)}</span>
                  <span className="block text-forest-900/55">
                    {formatDateTime(event.createdAt)}
                    {event.actorName ? `, ${event.actorName}` : event.actorType === 'customer' ? ', kupac' : ''}
                  </span>
                </li>
              ))}
          </ol>
        </details>
      ) : null}
    </section>
  )
}
