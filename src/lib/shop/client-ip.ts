// IP adresa klijenta za ograničenja po IP-u (prijava, porudžbine) i heš u dnevniku.
// Bez importa, da bi se proveravala i van Next-a (tests/e2e/08-client-ip.spec.ts).
//
// - Na Vercelu adresu postavlja platforma: x-vercel-forwarded-for, x-forwarded-for, x-real-ip.
// - Iza Cloudflare tunela postavi SHOP_CLIENT_IP_HEADER=cf-connecting-ip: tada se čita SAMO to
//   zaglavlje. Cloudflare prosleđuje i zaglavlja koja pošalje sam klijent, pa bi lažni
//   X-Forwarded-For zaobišao ograničenja. Port aplikacije tada ne sme biti dostupan mimo tunela.

const IP_RE = /^[0-9A-Fa-f:.]{2,45}$/
const HEADER_RE = /^[a-z0-9-]{1,64}$/

/**
 * Adresa za brojače: IPv4 cela, IPv6 samo mreža /64. Jedan priključak dobija ceo /64, pa bi promena
 * poslednje polovine inače davala nov brojač.
 */
export function networkOf(ip: string): string {
  if (ip.indexOf(':') < 0) return ip
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return mapped[1]
  const halves = ip.toLowerCase().split('::')
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length > 1 && halves[1] ? halves[1].split(':') : []
  const missing = halves.length > 1 ? Math.max(0, 8 - head.length - tail.length) : 0
  const groups = head.concat(new Array(missing).fill('0'), tail)
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, '') || '0')
    .join(':')}::/64`
}

export function pickClientIp(get: (name: string) => string | null, trustedHeader?: string): string {
  const trusted = (trustedHeader || '').trim().toLowerCase()
  if (trusted) {
    if (!HEADER_RE.test(trusted)) return 'unknown'
    const value = (get(trusted) || '').trim()
    return IP_RE.test(value) ? value : 'unknown'
  }
  const candidates = [get('x-vercel-forwarded-for'), get('x-forwarded-for'), get('x-real-ip')]
  for (let i = 0; i < candidates.length; i++) {
    const value = candidates[i]
    if (value) {
      const first = value.split(',')[0].trim()
      if (first) return first
    }
  }
  return 'unknown'
}
