import type { Metadata, Viewport } from 'next'
import { UiProvider } from '@/components/admin/ui/UiProvider'

// UNA Kontrolna tabla, deo za vlasnika. Nikad u pretrazi.
export const metadata: Metadata = {
  title: { default: 'UNA Kontrolna tabla', template: '%s · UNA Kontrolna tabla' },
  manifest: '/osoblje/admin.webmanifest',
  appleWebApp: { capable: true, title: 'UNA Tabla', statusBarStyle: 'default' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FCFAF5' }

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-forest-900 antialiased">
      <UiProvider>{children}</UiProvider>
    </div>
  )
}
