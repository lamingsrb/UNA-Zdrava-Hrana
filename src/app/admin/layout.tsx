import type { Metadata } from 'next'
import { AdminUiProvider } from '@/components/admin/ui/UiProvider'

// UNA Kontrolna tabla — tamna tema za ceo /admin (i prijavu). Nikad u pretrazi.
export const metadata: Metadata = {
  title: { default: 'UNA Kontrolna tabla', template: '%s · UNA Kontrolna tabla' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

// body je globalno krem (globals.css); dok je /admin otvoren, pozadina i "offset" fokus-prstena su tamni.
const ADMIN_BODY_CSS = 'body{background-color:#061A10}[data-una-admin] :focus-visible{--tw-ring-offset-color:#061A10}'

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-una-admin="" className="min-h-screen bg-forest-950 text-cream-50 antialiased">
      <style dangerouslySetInnerHTML={{ __html: ADMIN_BODY_CSS }} />
      <AdminUiProvider>{children}</AdminUiProvider>
    </div>
  )
}
