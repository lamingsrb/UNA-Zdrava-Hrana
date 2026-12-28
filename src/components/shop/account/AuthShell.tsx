// Okvir za prijavu i registraciju: jedna kartica koja na telefonu staje bez skrolovanja.
// Bez 'use client', forme unutra su klijentske komponente.
import type { ReactNode } from 'react'

export function AuthShell({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <div className="container-shop pb-8 pt-4 sm:py-12 lg:py-16">
      <div className="mx-auto max-w-[480px] sm:rounded-[28px] sm:bg-white sm:p-8 sm:ring-1 sm:ring-forest-900/[0.06]">
        <h1 className="font-display text-[28px] font-semibold leading-tight text-forest-900 sm:text-4xl">{title}</h1>
        <div className="mt-1.5 font-sans text-[15px] leading-relaxed text-forest-900/70">{description}</div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
