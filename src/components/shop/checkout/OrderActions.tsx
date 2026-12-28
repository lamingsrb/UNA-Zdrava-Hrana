'use client'

// Radnje kupca nad porudžbinom: ponovi, otkaži (dok je niko nije preuzeo), kopiraj ili podeli link.
// Link sadrži token, zato se prikazuje samo vlasniku porudžbine.
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Copy, RotateCcw, Share2, X } from 'lucide-react'
import { useConfirm, useToast } from '@/components/admin/ui'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { addToCart, getCartQuantity, openCart } from '@/lib/shop/cart-store'
import { orderTrackingPath } from '@/lib/shop/urls'

export interface ReorderLine {
  productId: number
  quantity: number
}

const BUTTON =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-4 font-sans text-[15px] font-bold transition-colors disabled:cursor-wait disabled:opacity-60'

/** Stavlja iste artikle u korpu; ono što više nije u ponudi korpa sama označi. */
export function ReorderButton({ lines, className = '' }: { lines: ReorderLine[]; className?: string }) {
  if (!lines.length) return null
  return (
    <button
      type="button"
      data-testid="order-reorder"
      onClick={() => {
        lines.forEach((line) => {
          const missing = line.quantity - getCartQuantity(line.productId)
          if (missing > 0) addToCart(line.productId, missing)
        })
        openCart()
      }}
      className={`${BUTTON} bg-leaf-700 text-white hover:bg-leaf-800 ${className}`}
    >
      <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" />
      Poruči ponovo
    </button>
  )
}

export function OrderActions({
  code,
  codeLabel,
  url,
  canCancel,
  lines,
}: {
  code: number
  codeLabel: string
  url: string
  canCancel: boolean
  lines: ReorderLine[]
}) {
  const router = useRouter()
  const confirm = useConfirm()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && 'share' in navigator && window.matchMedia('(pointer: coarse)').matches)
  }, [])

  async function share() {
    if (canShare) {
      try {
        await navigator.share({ title: `Porudžbina ${codeLabel}`, text: `Praćenje porudžbine ${codeLabel}`, url })
      } catch {
        // kupac je zatvorio prozor za deljenje
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link je kopiran', 'Sačuvajte ga, preko njega pratite porudžbinu.')
    } catch {
      toast.warning('Link nije kopiran', 'Kopirajte adresu ove strane iz pregledača.')
    }
  }

  async function cancel() {
    const sure = await confirm({
      title: 'Otkazujete porudžbinu?',
      description: 'Nismo još počeli da je pakujemo, pa je možete otkazati bez ikakvih troškova.',
      confirmLabel: 'Otkaži porudžbinu',
      cancelLabel: 'Ne otkazujem',
      tone: 'danger',
    })
    if (!sure) return
    setBusy(true)
    try {
      await apiPost(`${orderTrackingPath(code)}/otkazi`, {})
      toast.success('Porudžbina je otkazana')
    } catch (err) {
      toast.error('Porudžbina nije otkazana', errorMessage(err, 'Pokušajte ponovo ili nas pozovite.'))
    } finally {
      setBusy(false)
      router.refresh()
    }
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
      <ReorderButton lines={lines} />
      <button type="button" onClick={share} data-testid="order-share" className={`${BUTTON} bg-leaf-100 text-leaf-900 hover:bg-leaf-200`}>
        {canShare ? <Share2 className="h-[18px] w-[18px]" aria-hidden="true" /> : <Copy className="h-[18px] w-[18px]" aria-hidden="true" />}
        {canShare ? 'Pošalji link za praćenje' : 'Kopiraj link za praćenje'}
      </button>
      {canCancel ? (
        <button
          type="button"
          onClick={cancel}
          disabled={busy}
          data-testid="order-cancel"
          className={`${BUTTON} text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 sm:col-span-2 lg:col-span-1`}
        >
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
          Otkaži porudžbinu
        </button>
      ) : null}
    </div>
  )
}
