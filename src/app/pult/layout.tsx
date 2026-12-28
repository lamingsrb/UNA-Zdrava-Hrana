import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { UiProvider } from '@/components/admin/ui/UiProvider'

// UNA Pult: porudžbine, pakovanje i kurir. Može da se doda na početni ekran telefona. Nikad u pretrazi.
export const metadata: Metadata = {
  title: { default: 'UNA Pult', template: '%s · UNA Pult' },
  manifest: '/osoblje/pult.webmanifest',
  appleWebApp: { capable: true, title: 'UNA Pult', statusBarStyle: 'default' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FCFAF5' }

export default function PultRootLayout({ children }: { children: ReactNode }) {
  return (
    <div data-una-pult="" className="min-h-screen bg-canvas font-sans text-forest-900 antialiased print:bg-white">
      <UiProvider>{children}</UiProvider>
    </div>
  )
}
