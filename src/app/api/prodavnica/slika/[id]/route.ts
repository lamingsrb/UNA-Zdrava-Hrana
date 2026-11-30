// GET /api/prodavnica/slika/[id]?v=t|m — slika proizvoda iz baze (t = sličica, inače velika).
// Svaka zamena slike dobija novi id, pa se odgovor kešira trajno (immutable).
import { getSql } from '@/lib/shop/db'
import { notFound, withErrors } from '@/lib/shop/http'
import { uuidSchema } from '@/lib/shop/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IMAGE_NOT_FOUND = 'Slika nije pronađena.'

// Šaljemo samo poznate rasterske formate; sve ostalo ide kao binarni sadržaj koji pregledač ne izvršava.
const ALLOWED_MIME: Record<string, true> = {
  'image/webp': true,
  'image/jpeg': true,
  'image/png': true,
  'image/avif': true,
  'image/gif': true,
}

function safeMime(mime: string | null | undefined): string {
  const value = (mime || '').trim().toLowerCase()
  return ALLOWED_MIME[value] ? value : 'application/octet-stream'
}

interface ImageRow {
  data: Uint8Array | null
  mime: string | null
}

export const GET = withErrors(async (req: Request, ctx: { params: { id: string } }) => {
  const id = ctx.params.id
  if (!uuidSchema.safeParse(id).success) throw notFound(IMAGE_NOT_FOUND)

  const thumb = new URL(req.url).searchParams.get('v') === 't'
  const sql = getSql()
  const rows = thumb
    ? await sql<ImageRow[]>`select thumb as data, mime from shop.images where id = ${id}`
    : await sql<ImageRow[]>`select main as data, mime from shop.images where id = ${id}`
  const row = rows[0]
  if (!row || !row.data || row.data.byteLength === 0) throw notFound(IMAGE_NOT_FOUND)

  const body = new Uint8Array(row.data)
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': safeMime(row.mime),
      'Content-Length': String(body.byteLength),
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
})
