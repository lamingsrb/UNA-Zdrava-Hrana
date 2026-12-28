'use client'

// Sve ređe radnje nad porudžbinom na jednom mestu; prikazuju se samo one koje sada imaju smisla.
import {
  AlertCircle,
  Ban,
  ClipboardList,
  EyeOff,
  FileText,
  Link2,
  MessageSquare,
  PackageX,
  RotateCcw,
  Undo2,
  Unlink,
  type LucideIcon,
} from 'lucide-react'
import { Modal, useToast } from '@/components/admin/ui'
import { orderCodeLabel } from '@/lib/shop/format'
import { allowedTransitions, previousStatus, statusLabel } from '@/lib/shop/order-status'
import type { StaffOrderDetail } from '@/lib/shop/types'
import { PULT_FOCUS, pultSlipPath, pultWorksheetPath } from '../shared'

export type MenuAction = 'back' | 'cancel' | 'returned' | 'return' | 'claim' | 'restore' | 'new_link' | 'anonymize'

const ROW = `flex min-h-[54px] w-full items-center gap-3.5 rounded-2xl px-2 text-left text-base font-bold transition hover:bg-forest-900/[0.03] active:bg-forest-900/[0.06] ${PULT_FOCUS}`

/** Poruka kupcu odgovara koraku u kom je porudžbina. */
function smsText(order: StaffOrderDetail, link: string): string {
  const code = orderCodeLabel(order.code)
  const text =
    order.status === 'poslata'
      ? `porudžbina ${code} je predata kuriru.`
      : order.status === 'spakovana' && order.deliveryMethod === 'preuzimanje'
        ? `porudžbina ${code} je spremna, možete da je preuzmete u radnji.`
        : `primili smo porudžbinu ${code}.`
  return `UNA Zdrava Hrana: ${text} Detalji: ${link}`
}

export function OrderMenu({
  open,
  order,
  owner,
  onClose,
  onAction,
}: {
  open: boolean
  order: StaffOrderDetail
  owner: boolean
  onClose: () => void
  onAction: (action: MenuAction) => void
}) {
  const toast = useToast()
  const transitions = allowedTransitions(order.status, order.deliveryMethod)
  const prev = previousStatus(order.status, order.deliveryMethod)
  const done = order.status === 'isporucena' || order.status === 'vracena' || order.status === 'otkazana'

  const item = (icon: LucideIcon, label: string, action: MenuAction, danger = false) => {
    const Icon = icon
    return (
      <button type="button" onClick={() => onAction(action)} className={`${ROW} ${danger ? 'text-rose-700' : 'text-forest-900'}`}>
        <Icon className={`h-5 w-5 shrink-0 ${danger ? '' : 'text-forest-900/50'}`} aria-hidden="true" />
        {label}
      </button>
    )
  }

  function link(): string {
    return `${window.location.origin}${order.customerLink}`
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link())
      toast.success('Link za kupca je kopiran')
      onClose()
    } catch {
      toast.info('Link za kupca', link())
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={orderCodeLabel(order.code)} size="sm">
      <div className="-mx-1 space-y-0.5">
        <a href={pultWorksheetPath(order.code, true)} target="_blank" rel="noopener" className={`${ROW} text-forest-900`}>
          <ClipboardList className="h-5 w-5 shrink-0 text-forest-900/50" aria-hidden="true" />
          Štampaj radni list
        </a>
        <a href={pultSlipPath(order.code, true)} target="_blank" rel="noopener" className={`${ROW} text-forest-900`}>
          <FileText className="h-5 w-5 shrink-0 text-forest-900/50" aria-hidden="true" />
          Štampaj otpremnicu za kupca
        </a>
        {order.anonymized ? null : (
          <>
            <button
              type="button"
              onClick={() => {
                window.location.href = `sms:${order.phone}?&body=${encodeURIComponent(smsText(order, link()))}`
              }}
              className={`${ROW} text-forest-900`}
            >
              <MessageSquare className="h-5 w-5 shrink-0 text-forest-900/50" aria-hidden="true" />
              Pošalji SMS kupcu
            </button>
            <button type="button" onClick={() => void copyLink()} className={`${ROW} text-forest-900`}>
              <Link2 className="h-5 w-5 shrink-0 text-forest-900/50" aria-hidden="true" />
              Kopiraj link za praćenje
            </button>
          </>
        )}
        {prev && transitions.indexOf(prev) >= 0 ? item(Undo2, `Vrati u „${statusLabel(prev, order.deliveryMethod)}"`, 'back') : null}
        {order.status === 'poslata' ? item(PackageX, 'Paket se vratio, kupac ga nije preuzeo', 'returned', true) : null}
        {order.status === 'poslata' || order.status === 'isporucena' ? item(RotateCcw, 'Kupac je vratio robu', 'return') : null}
        {order.status === 'poslata' || order.status === 'isporucena' || order.status === 'vracena' ? item(AlertCircle, 'Upiši reklamaciju', 'claim') : null}
        {transitions.indexOf('otkazana') >= 0 ? item(Ban, 'Otkaži porudžbinu', 'cancel', true) : null}
        {owner && (order.status === 'otkazana' || order.status === 'vracena') ? item(Undo2, 'Vrati porudžbinu u rad', 'restore') : null}
        {owner && !order.anonymized ? item(Unlink, 'Poništi stari link kupca', 'new_link') : null}
        {owner && done && !order.anonymized ? item(EyeOff, 'Obriši lične podatke kupca', 'anonymize', true) : null}
      </div>
    </Modal>
  )
}
