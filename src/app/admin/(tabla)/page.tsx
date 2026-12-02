// Kontrolna tabla — Pregled (?period=7d|30d|90d|12m). Prvi podaci se sastavljaju na serveru, pa
// stranica stiže popunjena; dalje osvežavanje (na 60 s i pri promeni perioda) radi klijent.
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { PregledScreen } from '@/components/admin/pregled/PregledScreen'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'
import { DEFAULT_STATS_PERIOD, getAdminStats, parseStatsPeriod, type AdminStats } from '@/lib/shop/admin/stats'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Founder centar',
}

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Pregled" />

  const period = parseStatsPeriod(searchParams.period) || DEFAULT_STATS_PERIOD
  let initial: AdminStats | null = null
  try {
    initial = await getAdminStats(period)
  } catch (err) {
    // bez podataka o kupcima u logu; klijent zatim sam pokušava (i nudi "Pokušaj ponovo")
    console.error(`[pregled] statistika nije sastavljena: ${err instanceof Error ? err.message : 'nepoznata greška'}`)
  }
  return <PregledScreen initialPeriod={period} initialData={initial} />
}
