// Postgres konekcija prodavnice (samo server). Supabase Supavisor transaction pooler (port 6543):
// prepare:false je obavezan. Jedna globalna instanca po serverless instanci.
import postgres from 'postgres'
import { ERROR_MESSAGES, ShopError } from './errors'

/** numeric i bigint stižu kao JS number (cene su numeric(12,2), količine numeric(10,3)). */
// type (ne interface): postgres.js traži Record<string, unknown>, a interface nema implicitni index signature.
export type ShopTypes = {
  numeric: number
  int8: number
}

export type ShopSql = postgres.Sql<ShopTypes>
export type ShopTx = postgres.TransactionSql<ShopTypes>
/**
 * Bilo koji izvršilac upita — glavni pool ili transakcija. Sql i TransactionSql nisu međusobno
 * dodeljivi (pool nema savepoint, tx nema end/listen…), ali oba nasleđuju ISql (upit + helperi).
 */
export type ShopDb = postgres.ISql<ShopTypes>

/**
 * TLS do baze. 'require' (podrazumevano) šifruje vezu, ali postgres.js tada ne proverava sertifikat
 * servera; DATABASE_SSL=verify-full uključuje i proveru (sistemski CA i ime hosta) — uključiti tek
 * kad se proveri da sertifikat poolera prolazi. 'disable' samo za lokalnu bazu bez TLS-a.
 */
function sslOption(): false | 'require' | 'verify-full' {
  const mode = process.env.DATABASE_SSL
  if (mode === 'disable') return false
  if (mode === 'verify-full') return 'verify-full'
  return 'require'
}

function createSql(url: string): ShopSql {
  return postgres(url, {
    prepare: false,
    max: Number(process.env.DATABASE_POOL_MAX || 3),
    idle_timeout: 20,
    connect_timeout: 10,
    max_lifetime: 1800,
    // jedan zaglavljen upit ne sme da zauzme sve veze i zaustavi prodavnicu
    connection: { statement_timeout: 15000, idle_in_transaction_session_timeout: 30000 },
    ssl: sslOption(),
    onnotice: () => {},
    types: {
      numeric: {
        to: 1700,
        from: [1700],
        serialize: (value: number) => String(value),
        parse: (raw: string) => Number(raw),
      },
      int8: {
        to: 20,
        from: [20],
        serialize: (value: number) => String(value),
        parse: (raw: string) => Number(raw),
      },
    },
    transform: { undefined: null },
  }) as unknown as ShopSql
}

declare global {
  // eslint-disable-next-line no-var
  var __unaShopSql: ShopSql | undefined
}

export function isShopConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL)
}

/** Vraća deljeni pool; bez DATABASE_URL baca SHOP_UNAVAILABLE (503). */
export function getSql(): ShopSql {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new ShopError('SHOP_UNAVAILABLE', 503, ERROR_MESSAGES.SHOP_UNAVAILABLE)
  }
  if (!globalThis.__unaShopSql) {
    globalThis.__unaShopSql = createSql(url)
  }
  return globalThis.__unaShopSql
}

/** Transakcija sa tipiziranim tx; greška u callback-u radi ROLLBACK. */
export async function withTransaction<T>(fn: (tx: ShopTx) => Promise<T>): Promise<T> {
  const sql = getSql()
  const result = await sql.begin((tx) => fn(tx as unknown as ShopTx))
  return result as unknown as T
}

/** Serijalizuje paralelne transakcije nad istim ključem (npr. ista porudžbina). */
export async function advisoryLock(tx: ShopTx, key: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`
}

/** Datum iz baze -> ISO string (postgres.js vraća Date za timestamptz). */
export function iso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  return new Date(value).toISOString()
}

export function isoRequired(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

/** Postgres unique_violation (23505) — za lepe poruke o duplikatima. */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as { code?: string; constraint_name?: string } | null
  if (!e || e.code !== '23505') return false
  return constraint ? e.constraint_name === constraint : true
}

export function isForeignKeyViolation(err: unknown): boolean {
  const e = err as { code?: string } | null
  return Boolean(e && e.code === '23503')
}
