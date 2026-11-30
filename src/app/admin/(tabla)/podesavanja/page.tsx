// Kontrolna tabla — podešavanja prodavnice (otvorena/zatvorena, dostava, podaci prodavca).
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { SettingsForm } from '@/components/admin/ops/SettingsForm'
import { gateAdminPage, getAdminSettings, type AdminSettings } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Podešavanja',
}

export default async function AdminSettingsPage() {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Podešavanja" />

  let settings: AdminSettings
  try {
    settings = await getAdminSettings()
  } catch {
    return <OpsUnavailable title="Podešavanja" />
  }
  return <SettingsForm initial={settings} />
}
