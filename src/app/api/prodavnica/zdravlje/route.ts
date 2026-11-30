// GET /api/prodavnica/zdravlje — provera da baza odgovara (select 1). Koriste je e2e skripta i
// dnevni Vercel cron koji drži besplatnu bazu budnom. Odgovor se nikad ne kešira.
import { getSql } from '@/lib/shop/db'
import { ERROR_MESSAGES } from '@/lib/shop/errors'
import { json, ok, withErrors } from '@/lib/shop/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

export const GET = withErrors(async () => {
  try {
    await getSql()`select 1`
  } catch (err) {
    console.error('[prodavnica] provera baze nije uspela:', err instanceof Error ? err.message : 'nepoznata greška')
    return json(
      { ok: false, error: { code: 'SHOP_UNAVAILABLE', message: ERROR_MESSAGES.SHOP_UNAVAILABLE } },
      { status: 503, headers: NO_STORE },
    )
  }
  return ok({ db: true }, 200, NO_STORE)
})
