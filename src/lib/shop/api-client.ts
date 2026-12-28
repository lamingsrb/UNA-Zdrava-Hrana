// Fetch helper za klijentske komponente (prodavnica, Pult, Kontrolna tabla).
// Server uvek vraća { ok:true, data } ili { ok:false, error:{ code, message, details } }.
import { ERROR_MESSAGES, type ShopErrorCode } from './errors'

export class ShopApiError extends Error {
  code: ShopErrorCode
  status: number
  details?: unknown

  constructor(code: ShopErrorCode, status: number, message: string, details?: unknown) {
    super(message)
    this.name = 'ShopApiError'
    this.code = code
    this.status = status
    this.details = details
    Object.setPrototypeOf(this, ShopApiError.prototype)
  }
}

export function isShopApiError(value: unknown): value is ShopApiError {
  return value instanceof ShopApiError
}

export function isAbortError(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && (value as { name?: string }).name === 'AbortError')
}

/** Poruka za prikaz korisniku iz bilo koje greške. */
export function errorMessage(err: unknown, fallback: string = ERROR_MESSAGES.INTERNAL): string {
  if (err instanceof ShopApiError) return err.message || fallback
  return fallback
}

/** Polje -> poruka iz Zod grešaka (details.issues[].path). */
export function fieldErrors(err: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!(err instanceof ShopApiError)) return out
  const details = err.details as
    | { issues?: { path?: string | (string | number)[]; message?: string }[]; field?: string }
    | undefined
  if (details && Array.isArray(details.issues)) {
    details.issues.forEach((issue) => {
      // http.ts šalje path kao string ("items.0.quantity"); niz je podržan radi sigurnosti
      const raw = issue.path
      const path = Array.isArray(raw) ? raw.join('.') : typeof raw === 'string' ? raw : ''
      if (path && !out[path] && issue.message) out[path] = issue.message
    })
  }
  if (details && typeof details.field === 'string' && !out[details.field]) out[details.field] = err.message
  return out
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  formData?: FormData
  signal?: AbortSignal
}

/** Zaglavljen zahtev (promena mreže usred slanja) inače drži dugmad zaključana minutima. */
const TIMEOUT_MS = 20000
const UPLOAD_TIMEOUT_MS = 90000

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  let body: BodyInit | undefined
  if (options.formData) {
    body = options.formData
  } else if (options.body !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.formData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS)
  const outer = options.signal
  const relay = () => controller.abort()
  if (outer) {
    if (outer.aborted) controller.abort()
    else outer.addEventListener('abort', relay)
  }
  const release = () => {
    clearTimeout(timer)
    if (outer) outer.removeEventListener('abort', relay)
  }
  try {
    response = await fetch(path, {
      method: options.method || (body ? 'POST' : 'GET'),
      headers,
      body,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
  } catch (err) {
    release()
    if (timedOut) throw new ShopApiError('INTERNAL', 0, 'Server ne odgovara. Proverite vezu i pokušajte ponovo.')
    if (isAbortError(err)) throw err
    throw new ShopApiError('INTERNAL', 0, 'Nema veze sa internetom. Proverite konekciju i pokušajte ponovo.')
  }

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch (err) {
    if (isAbortError(err) && !timedOut) {
      release()
      throw err
    }
    payload = null
  }
  release()

  const parsed = payload as
    | { ok?: boolean; data?: T; error?: { code?: ShopErrorCode; message?: string; details?: unknown } }
    | null

  if (!response.ok || !parsed || parsed.ok !== true) {
    const code: ShopErrorCode =
      (parsed && parsed.error && parsed.error.code) ||
      (response.status === 401
        ? 'UNAUTHORIZED'
        : response.status === 403
          ? 'FORBIDDEN'
          : response.status === 404
            ? 'NOT_FOUND'
            : response.status === 429
              ? 'RATE_LIMITED'
              : response.status === 503
                ? 'SHOP_UNAVAILABLE'
                : 'INTERNAL')
    const message = (parsed && parsed.error && parsed.error.message) || ERROR_MESSAGES[code] || ERROR_MESSAGES.INTERNAL
    throw new ShopApiError(code, response.status, message, parsed && parsed.error ? parsed.error.details : undefined)
  }
  return parsed.data as T
}

export function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'GET', signal })
}

export function apiPost<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'POST', body: body === undefined ? {} : body, signal })
}

export function apiPatch<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'PATCH', body, signal })
}

export function apiPut<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'PUT', body, signal })
}

export function apiDelete<T>(path: string, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'DELETE', signal })
}

export function apiUpload<T>(path: string, formData: FormData, signal?: AbortSignal): Promise<T> {
  return api<T>(path, { method: 'POST', formData, signal })
}

/** Za query string: preskače prazne vrednosti. */
export function withQuery(path: string, params: Record<string, string | number | boolean | null | undefined>): string {
  const parts: string[] = []
  Object.keys(params).forEach((key) => {
    const value = params[key]
    if (value === null || value === undefined || value === '' || value === false) return
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  })
  return parts.length ? `${path}${path.indexOf('?') >= 0 ? '&' : '?'}${parts.join('&')}` : path
}
