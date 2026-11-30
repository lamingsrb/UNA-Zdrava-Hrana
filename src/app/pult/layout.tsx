import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { UiProvider } from '@/components/admin/ui/UiProvider'

// UNA Pult — svetla tema za radnice (porudžbine, pakovanje, otpremnica). Nikad u pretrazi.
export const metadata: Metadata = {
  title: { default: 'UNA Pult', template: '%s · UNA Pult' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

export default function PultRootLayout({ children }: { children: ReactNode }) {
  return (
    <div data-una-pult="" className="min-h-screen bg-cream-50 font-sans text-ink antialiased print:bg-white">
      <UiProvider theme="light">{children}</UiProvider>
    </div>
  )
}
