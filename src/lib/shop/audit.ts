// Dnevnik izmena (shop.audit_log): ko je, kada i šta promenio u Kontrolnoj tabli. Samo server.
// Pravilo: upiši stavku u ISTOJ transakciji kao i izmenu (prosledi tx), da dnevnik i podaci ne razilaze.
// U details NE upisuj lozinke, tokene, niti lične podatke kupaca (ime/telefon/adresa) — samo šta je promenjeno.
import { getSql, isoRequired, type ShopDb } from './db'
import type { StaffUser } from './types'

export type AuditEntity = 'product' | 'category' | 'order' | 'staff' | 'customer' | 'settings' | 'import'

export interface AuditInput {
  /** kratka oznaka radnje, npr. 'product.update', 'product.image', 'order.status', 'staff.password_reset' */
  action: string
  entity: AuditEntity
  entityId?: string | number | null
  /** sažetak izmene, npr. { fields: ['price'], price: { from: 450, to: 490 } } */
  details?: Record<string, unknown>
}

export type AuditActor = Pick<StaffUser, 'id' | 'displayName'>

export async function logAudit(actor: AuditActor | null, input: AuditInput, db: ShopDb = getSql()): Promise<void> {
  const entityId =
    input.entityId === undefined || input.entityId === null ? null : String(input.entityId).slice(0, 120)
  await db`
    insert into shop.audit_log (actor_id, actor_name, action, entity, entity_id, details)
    values (
      ${actor ? actor.id : null},
      ${actor ? actor.displayName : null},
      ${input.action.slice(0, 80)},
      ${input.entity},
      ${entityId},
      ${JSON.stringify(input.details || {})}::jsonb
    )
  `
}

export interface AuditLogItem {
  id: number
  actorName: string | null
  action: string
  entity: string
  entityId: string | null
  details: Record<string, unknown>
  createdAt: string
}

export interface AuditLogPage {
  items: AuditLogItem[]
  total: number
  page: number
  pageSize: number
}

interface AuditRow {
  id: number
  actor_name: string | null
  action: string
  entity: string
  entity_id: string | null
  details: Record<string, unknown> | null
  created_at: Date
}

export async function listAuditLog(
  opts: { page?: number | null; pageSize?: number | null; entity?: string | null; entityId?: string | null } = {},
): Promise<AuditLogPage> {
  const sql = getSql()
  const pageSize = Math.max(1, Math.min(100, Math.floor(opts.pageSize || 50)))
  const page = Math.max(1, Math.min(1000, Math.floor(opts.page || 1)))
  const entity = opts.entity ? String(opts.entity).slice(0, 40) : null
  const entityId = opts.entityId ? String(opts.entityId).slice(0, 120) : null

  // fragment se gradi iznova za svaki upit
  const where = () => {
    let w = sql`true`
    if (entity) w = sql`${w} and entity = ${entity}`
    if (entityId) w = sql`${w} and entity_id = ${entityId}`
    return w
  }

  // istorija porudžbina stoji uz porudžbinu; ovde se čita zajedno, da „Porudžbine“ ne izgledaju netaknuto
  const log = () => sql`(
    select id, actor_name, action, entity, entity_id, details, created_at from shop.audit_log
    union all
    select -e.id, case e.actor_type when 'customer' then 'Kupac' when 'staff' then e.actor_name end,
      'order.' || e.kind, 'order', o.code::text,
      jsonb_strip_nulls(jsonb_build_object('status', case when e.to_status is not null then jsonb_build_object('from', e.from_status, 'to', e.to_status) end, 'message', e.message)),
      e.created_at
    from shop.order_events e join shop.orders o on o.id = e.order_id
  ) log`

  const [rows, counts] = await Promise.all([
    sql<AuditRow[]>`
      select id, actor_name, action, entity, entity_id, details, created_at
      from ${log()}
      where ${where()}
      order by created_at desc, id desc
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `,
    sql<{ n: number }[]>`select count(*)::int as n from ${log()} where ${where()}`,
  ])

  return {
    items: rows.map((row) => ({
      id: Number(row.id),
      actorName: row.actor_name,
      action: row.action,
      entity: row.entity,
      entityId: row.entity_id,
      details: row.details || {},
      createdAt: isoRequired(row.created_at),
    })),
    total: counts[0] ? counts[0].n : 0,
    page,
    pageSize,
  }
}
