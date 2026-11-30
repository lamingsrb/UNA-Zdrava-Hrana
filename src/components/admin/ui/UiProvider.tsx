'use client'

// Tema + obaveštenja + potvrde. Kontrolna tabla: <AdminUiProvider> (u src/app/admin/layout.tsx).
// UNA Pult: <UiProvider theme="light"> u svom layout-u.
import type { ReactNode } from 'react'
import { ConfirmProvider } from './ConfirmDialog'
import { ToastProvider } from './Toast'
import { UiThemeProvider, type UiTheme } from './theme'

export function UiProvider({ theme = 'dark', children }: { theme?: UiTheme; children: ReactNode }) {
  return (
    <UiThemeProvider value={theme}>
      <ToastProvider>
        <ConfirmProvider>{children}</ConfirmProvider>
      </ToastProvider>
    </UiThemeProvider>
  )
}

export function AdminUiProvider({ children }: { children: ReactNode }) {
  return <UiProvider theme="dark">{children}</UiProvider>
}
