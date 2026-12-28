// Okvir ekrana prijave osoblja: znak, naslov i jedna kartica na sredini.
import { LayoutDashboard, PackageCheck } from 'lucide-react'
import type { ReactNode } from 'react'

export type StaffArea = 'admin' | 'pult'

const BRAND: Record<StaffArea, { name: string; icon: typeof PackageCheck }> = {
  pult: { name: 'UNA Pult', icon: PackageCheck },
  admin: { name: 'UNA Kontrolna tabla', icon: LayoutDashboard },
}

export function StaffFrame({ area, title, children }: { area: StaffArea; title: string; children: ReactNode }) {
  const { name, icon: Icon } = BRAND[area]
  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center bg-canvas px-4 py-8 font-sans text-forest-900">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-leaf-700 text-white">
            <Icon className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm font-bold text-forest-900/60">{name}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight">{title}</h1>
        </div>
        {children}
      </div>
    </div>
  )
}
