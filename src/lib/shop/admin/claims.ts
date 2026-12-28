// Reklamacije, odustanci i povrati (samo server). Rokovi: odgovor 8 dana, rešenje 15 dana od prijema.
import { getSql, iso, isoRequired, withTransaction, type ShopDb } from '../db'
import { ShopError } from '../errors'
import type { StaffUser } from '../types'

export type ClaimKind = 'reklamacija' | 'odustanak' | 'povrat'
export type ClaimStatus = 'otvorena' | 'odgovoreno' | 'resena' | 'odbijena'

export const ANSWER_DAYS = 8
export const RESOLVE_DAYS = 15

export interface ClaimView {
  id: number
  orderId: string | null
  orderCode: number | null
  customer: string | null
  phone: string | null
  kind: ClaimKind
  status: ClaimStatus
  description: string
  resolution: string | null
  refundAmount: number | null
  receivedAt: string
  answeredAt: string | null
  resolvedAt: string | null
  createdByName: string | null
  /** dana do roka za sledeći korak (negativno = rok je prošao); null kad je završena */
  daysLeft: number | null
}

interface ClaimRow {
  id: number
  order_id: string | null
  code: number | null
  first_name: string | null
  last_name: string | null
  phone: string | null
  kind: ClaimKind
  status: ClaimStatus
  description: string
  resolution: string | null
  refund_amount: number | null
  received_at: Date
  answered_at: Date | null
  resolved_at: Date | null
  created_by_name: string | null
}

function toClaim(row: ClaimRow): ClaimView {
  const limit = row.status === 'otvorena' ? ANSWER_DAYS : row.status === 'odgovoreno' ? RESOLVE_DAYS : null
  const age = (Date.now() - new Date(row.received_at).getTime()) / 86400000
  return {
    id: row.id,
    orderId: row.order_id,
    orderCode: row.code,
    customer: row.first_name ? `${row.first_name} ${row.last_name || ''}`.trim() : null,
    phone: row.phone,
    kind: row.kind,
    status: row.status,
    description: row.description,
    resolution: row.resolution,
    refundAmount: row.refund_amount === null ? null : Number(row.refund_amount),
    receivedAt: isoRequired(row.received_at),
    answeredAt: iso(row.answered_at),
    resolvedAt: iso(row.resolved_at),
    createdByName: row.created_by_name,
    daysLeft: limit === null ? null : Math.floor(limit - age),
  }
}

export async function listClaims(filter: { orderId?: string | null; open?: boolean } = {}, db: ShopDb = getSql()): Promise<ClaimView[]> {
  const rows = await db<ClaimRow[]>`
    select c.id, c.order_id, o.code, o.first_name, o.last_name, o.phone, c.kind, c.status, c.description, c.resolution,
           c.refund_amount, c.received_at, c.answered_at, c.resolved_at, c.created_by_name
    from shop.claims c left join shop.orders o on o.id = c.order_id
    where ${filter.orderId ? db`c.order_id = ${filter.orderId}` : db`true`}
      and ${filter.open ? db`c.status in ('otvorena', 'odgovoreno')` : db`true`}
    order by (c.status in ('otvorena', 'odgovoreno')) desc, c.received_at desc
    limit 200
  `
  return rows.map(toClaim)
}

export async function createClaim(
  input: { orderId: string | null; kind: ClaimKind; description: string },
  staff: StaffUser,
): Promise<ClaimView> {
  return withTransaction(async (tx) => {
    if (input.orderId) {
      const order = await tx<{ id: string }[]>`select id from shop.orders where id = ${input.orderId}`
      if (!order[0]) throw new ShopError('NOT_FOUND', 404, 'Porudžbina nije pronađena.')
    }
    const rows = await tx<{ id: number }[]>`
      insert into shop.claims (order_id, kind, description, created_by, created_by_name)
      values (${input.orderId}, ${input.kind}, ${input.description}, ${staff.id}, ${staff.displayName}) returning id
    `
    if (input.orderId) {
      await tx`
        insert into shop.order_events (order_id, kind, message, actor_type, actor_id, actor_name)
        values (${input.orderId}, 'claim', ${`Upisana ${input.kind} broj ${rows[0].id}`}, 'staff', ${staff.id}, ${staff.displayName})
      `
    }
    const all = await tx<ClaimRow[]>`
      select c.id, c.order_id, o.code, o.first_name, o.last_name, o.phone, c.kind, c.status, c.description, c.resolution,
             c.refund_amount, c.received_at, c.answered_at, c.resolved_at, c.created_by_name
      from shop.claims c left join shop.orders o on o.id = c.order_id where c.id = ${rows[0].id}
    `
    return toClaim(all[0])
  })
}

export async function updateClaim(
  id: number,
  input: { status: ClaimStatus; resolution: string | null; refundAmount: number | null },
): Promise<void> {
  const finished = input.status === 'resena' || input.status === 'odbijena'
  if (finished && !input.resolution) throw new ShopError('INVALID_INPUT', 400, 'Upišite šta je kupcu odgovoreno.', { field: 'resolution' })
  const sql = getSql()
  const rows = await sql<{ id: number }[]>`
    update shop.claims
    set status = ${input.status}, resolution = ${input.resolution}, refund_amount = ${input.refundAmount},
        answered_at = ${input.status === 'otvorena' ? null : sql`coalesce(answered_at, now())`},
        resolved_at = ${finished ? sql`coalesce(resolved_at, now())` : null}
    where id = ${id} returning id
  `
  if (!rows[0]) throw new ShopError('NOT_FOUND', 404, 'Reklamacija nije pronađena.')
}
