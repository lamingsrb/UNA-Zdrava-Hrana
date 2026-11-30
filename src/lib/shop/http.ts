// HTTP pomoćnici za API rute prodavnice (samo server).
// Svaka ruta: export const POST = withErrors(async (req) => { ... return ok(data) })
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { ERROR_MESSAGES, ShopError, isShopError } from './errors'
import { hashIp } from './crypto'

const NO_STORE = 'no-store, max-age=0'

export function json(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}): NextResponse {
  const headers: Record<string, string> = { 'Cache-Control': NO_STORE, ...(init.headers || {}) }
  return NextResponse.json(body, { status: init.status ?? 200, headers })
}

/** { ok: true, data } */
export function ok<T>(data: T, status = 200, headers?: Record<string, string>): NextResponse {
  return json({ ok: true, data }, { status, headers })
}

export function errorResponse(err: unknown): NextResponse {
  if (isShopError(err)) {
    const headers: Record<string, string> = {}
    if (err.code === 'RATE_LIMITED') headers['Retry-After'] = '900'
    return json(
      { ok: false, error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status, headers },
    )
  }
  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
    const first = issues[0]
    return json(
      {
        ok: false,
        error: {
          code: 'INVALID_INPUT',
          message: first && first.message ? first.message : ERROR_MESSAGES.INVALID_INPUT,
          details: { issues },
        },
      },
      { status: 400 },
    )
  }
  console.error('[shop] neočekivana greška', err)
  return json({ ok: false, error: { code: 'INTERNAL', message: ERROR_MESSAGES.INTERNAL } }, { status: 500 })
}

/** Omotač rute: hvata ShopError/ZodError/ostalo i vraća standardni JSON odgovor. */
export function withErrors<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      return await handler(...args)
    } catch (err) {
      return errorResponse(err)
    }
  }
}

// ---------- zaštita od CSRF i preuzimanje tela ----------

function requestHost(req: Request): string | null {
  const forwarded = req.headers.get('x-forwarded-host')
  const raw = forwarded || req.headers.get('host')
  if (!raw) return null
  return raw.split(',')[0].trim().toLowerCase()
}

/** Odbija zahteve sa drugog sajta. Obavezno za svaku izmenu (POST/PATCH/PUT/DELETE). */
export function assertSameOrigin(req: Request): void {
  const site = req.headers.get('sec-fetch-site')
  if (site === 'cross-site') {
    throw new ShopError('BAD_ORIGIN', 403, ERROR_MESSAGES.BAD_ORIGIN)
  }
  const origin = req.headers.get('origin')
  const host = requestHost(req)
  if (origin) {
    let originHost = ''
    try {
      originHost = new URL(origin).host.toLowerCase()
    } catch {
      throw new ShopError('BAD_ORIGIN', 403, ERROR_MESSAGES.BAD_ORIGIN)
    }
    if (!host || originHost !== host) {
      throw new ShopError('BAD_ORIGIN', 403, ERROR_MESSAGES.BAD_ORIGIN)
    }
    return
  }
  if (site !== 'same-origin') {
    throw new ShopError('BAD_ORIGIN', 403, ERROR_MESSAGES.BAD_ORIGIN)
  }
}

/** Provera porekla + Content-Type: application/json + ograničenje veličine (podrazumevano 24 KB). */
export async function readJson(req: Request, maxBytes = 24 * 1024): Promise<unknown> {
  assertSameOrigin(req)
  const type = (req.headers.get('content-type') || '').toLowerCase()
  if (type.indexOf('application/json') !== 0) {
    throw new ShopError('UNSUPPORTED_MEDIA_TYPE', 415, ERROR_MESSAGES.UNSUPPORTED_MEDIA_TYPE)
  }
  const declared = Number(req.headers.get('content-length') || '0')
  if (declared > maxBytes) {
    throw new ShopError('PAYLOAD_TOO_LARGE', 413, ERROR_MESSAGES.PAYLOAD_TOO_LARGE)
  }
  const text = await req.text()
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new ShopError('PAYLOAD_TOO_LARGE', 413, ERROR_MESSAGES.PAYLOAD_TOO_LARGE)
  }
  if (!text) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    throw new ShopError('INVALID_INPUT', 400, ERROR_MESSAGES.INVALID_INPUT)
  }
  // Postgres ne prima znak \u0000 u tekstu (greška 22021 bi postala 500)
  if (containsNul(parsed, 0)) throw new ShopError('INVALID_INPUT', 400, ERROR_MESSAGES.INVALID_INPUT)
  return parsed
}

function containsNul(value: unknown, depth: number): boolean {
  if (typeof value === 'string') return value.indexOf('\u0000') !== -1
  if (value === null || typeof value !== 'object' || depth > 20) return false
  if (Array.isArray(value)) return value.some((v) => containsNul(v, depth + 1))
  const record = value as Record<string, unknown>
  return Object.keys(record).some((key) => key.indexOf('\u0000') !== -1 || containsNul(record[key], depth + 1))
}

// ---------- klijent ----------

// Na Vercelu x-vercel-forwarded-for i x-forwarded-for postavlja platforma. Na drugom hostingu proxy
// mora da PREPISUJE X-Forwarded-For (ne da dopisuje na vrednost klijenta), inače bi lažna adresa
// zaobišla ograničenja po IP-u (prijava, porudžbine).
export function clientIp(req: Request): string {
  const candidates = [
    req.headers.get('x-vercel-forwarded-for'),
    req.headers.get('x-forwarded-for'),
    req.headers.get('x-real-ip'),
  ]
  for (let i = 0; i < candidates.length; i++) {
    const value = candidates[i]
    if (value) {
      const first = value.split(',')[0].trim()
      if (first) return first
    }
  }
  return 'unknown'
}

export interface ClientMeta {
  ip: string
  ipHash: string
  userAgent: string | null
}

export function clientMeta(req: Request): ClientMeta {
  const ip = clientIp(req)
  const ua = req.headers.get('user-agent')
  return { ip, ipHash: hashIp(ip), userAgent: ua ? ua.slice(0, 300) : null }
}

/** Parsiranje celobrojnog parametra iz URL-a; null ako nije ispravan. */
export function intParam(value: string | null | undefined, min: number, max: number): number | null {
  if (value === null || value === undefined || value === '') return null
  if (!/^-?\d+$/.test(value)) return null
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < min || n > max) return null
  return n
}

export function notFound(message: string = ERROR_MESSAGES.NOT_FOUND): ShopError {
  return new ShopError('NOT_FOUND', 404, message)
}
