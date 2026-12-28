'use client'

// Obaveštenja i potvrde za prodavnicu, Pult i Kontrolnu tablu.
import type { ReactNode } from 'react'
import { ConfirmProvider } from './ConfirmDialog'
import { ToastProvider } from './Toast'

export function UiProvider({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  )
}
