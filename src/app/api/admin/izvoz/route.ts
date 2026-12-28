// CSV porudžbina za knjigovođu: ?od=2026-12-01&do=2026-12-31 (oba dana uključena, po datumu porudžbine).
// Tačka-zarez i BOM, da ga Excel sa srpskim podešavanjem otvori bez uvoza.
import { requireStaff } from '@/lib/shop/auth'
import { getSql, iso } from '@/lib/shop/db'
import { ShopError } from '@/lib/shop/errors'
import { formatDateTime, orderCodeLabel } from '@/lib/shop/format'
import { withErrors } from '@/lib/shop/http'
import { statusLabel } from '@/lib/shop/order-status'
import type { DeliveryMethod, OrderStatus } from '@/lib/shop/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const HEAD = [
  'Broj', 'Datum', 'Status', 'Isporuka', 'Mesto', 'Roba RSD', 'Dostava RSD', 'Ukupno RSD', 'Plaćanje', 'Račun', 'Račun izdat',
  'Isporučeno', 'Otkupnina uplaćena', 'Uplaćeno RSD', 'Vraćeno kupcu RSD', 'Broj pošiljke',
]

function cell(value: string | number | null): string {
  if (value === null) return ''
  const text = typeof value === 'number' ? value.toFixed(2).replace('.', ',') : value
  // znak = + - @ na početku Excel čita kao formulu
  const safe = typeof value === 'string' && /^[=+\-@]/.test(text) ? `'${text}` : text
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export const GET = withErrors(async (req: Request) => {
  await requireStaff({ role: 'admin' })
  const params = new URL(req.url).searchParams
  const from = params.get('od') || ''
  const to = params.get('do') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    throw new ShopError('INVALID_INPUT', 400, 'Izaberite početni i krajnji datum.')
  }
  const rows = await getSql()<
    {
      code: number
      created_at: Date
      status: OrderStatus
      delivery_method: DeliveryMethod
      city: string | null
      subtotal: number
      delivery_fee: number | null
      total: number
      payment_method: string
      receipt_number: string | null
      receipt_at: Date | null
      delivered_at: Date | null
      cod_paid_at: Date | string | null
      cod_paid_amount: number | null
      refund_amount: number | null
      tracking_number: string | null
    }[]
  >`
    select code, created_at, status, delivery_method, city, subtotal, delivery_fee, total, payment_method, receipt_number,
           receipt_at, delivered_at, cod_paid_at, cod_paid_amount, refund_amount, tracking_number
    from shop.orders
    where (created_at at time zone 'Europe/Belgrade')::date between ${from}::date and ${to}::date
    order by code limit 20000
  `
  const lines = rows.map((r) =>
    [
      orderCodeLabel(r.code),
      formatDateTime(r.created_at),
      statusLabel(r.status, r.delivery_method),
      r.delivery_method === 'kurir' ? 'Kurir' : 'U radnji',
      r.city,
      Number(r.subtotal),
      r.delivery_fee === null ? 'plaća se kuriru' : Number(r.delivery_fee),
      Number(r.total),
      r.payment_method === 'pouzece' ? 'Pouzeće' : 'U radnji',
      r.receipt_number,
      r.receipt_at ? formatDateTime(r.receipt_at) : null,
      r.delivered_at ? formatDateTime(r.delivered_at) : null,
      r.cod_paid_at ? (iso(r.cod_paid_at) || '').slice(0, 10) : null,
      r.cod_paid_amount === null ? null : Number(r.cod_paid_amount),
      r.refund_amount === null ? null : Number(r.refund_amount),
      r.tracking_number,
    ]
      .map(cell)
      .join(';'),
  )
  return new Response(`﻿${[HEAD.join(';')].concat(lines).join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="una-porudzbine-${from}-${to}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
})
