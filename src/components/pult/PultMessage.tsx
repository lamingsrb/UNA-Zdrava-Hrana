// Poruka preko celog ekrana: nema porudžbine, nema veze i slično. Radi i na serveru.
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function PultMessage({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[62vh] w-full max-w-md flex-col items-center justify-center px-2 py-10 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-[28px] bg-honey-100 text-honey-800">
        <Icon className="h-10 w-10" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold leading-tight text-forest-900">{title}</h1>
      {children ? <p className="mt-2 text-[15px] leading-relaxed text-forest-900/70">{children}</p> : null}
      <div className="mt-6 flex w-full flex-col gap-2">{action}</div>
    </div>
  )
}
