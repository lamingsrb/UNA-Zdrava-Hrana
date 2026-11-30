// IP adresa klijenta za ograničenja po IP-u (prijava, porudžbine) i heš u dnevniku.
// Bez importa, da bi se proveravala i van Next-a (tests/e2e/08-client-ip.spec.ts).
//
// - Na Vercelu adresu postavlja platforma: x-vercel-forwarded-for, x-forwarded-for, x-real-ip.
// - Iza Cloudflare tunela postavi SHOP_CLIENT_IP_HEADER=cf-connecting-ip: tada se čita SAMO to
//   zaglavlje. Cloudflare prosleđuje i zaglavlja koja pošalje sam klijent, pa bi lažni
//   X-Forwarded-For zaobišao ograničenja. Port aplikacije tada ne sme biti dostupan mimo tunela.

const IP_RE = /^[0-9A-Fa-f:.]{2,45}$/
const HEADER_RE = /^[a-z0-9-]{1,64}$/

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
