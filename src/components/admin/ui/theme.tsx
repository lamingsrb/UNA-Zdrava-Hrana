'use client'

// Tema za preklopne elemente kita (Modal, Drawer, potvrda, obaveštenja, dugmad):
// 'dark' = UNA Kontrolna tabla (podrazumevano), 'light' = UNA Pult.
import { createContext, useContext } from 'react'

export type UiTheme = 'dark' | 'light'

const UiThemeContext = createContext<UiTheme>('dark')

export const UiThemeProvider = UiThemeContext.Provider

export function useUiTheme(): UiTheme {
  return useContext(UiThemeContext)
}
