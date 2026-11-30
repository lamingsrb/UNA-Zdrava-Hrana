'use client'

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Spinner } from '@/components/shop/ui/Spinner'
import { buttonClasses, iconButtonClasses, type ButtonSize, type ButtonVariant } from './button-classes'
import { useUiTheme, type UiTheme } from './theme'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** prikazuje spinner i blokira klik */
  loading?: boolean
  icon?: ReactNode
  iconRight?: ReactNode
  /** podrazumevano iz UiProvider-a */
  theme?: UiTheme
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon, iconRight, theme, className = '', children, disabled, type = 'button', ...rest },
  ref,
) {
  const ctxTheme = useUiTheme()
  const t = theme || ctxTheme
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className, t)}
      {...rest}
    >
      {loading ? <Spinner className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} label="Sačekajte" /> : icon}
      {children}
      {iconRight}
    </button>
  )
})

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'iconRight' | 'children'> {
  /** obavezan opis za čitače ekrana i tooltip */
  label: string
  icon: ReactNode
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', loading = false, theme, className = '', disabled, type = 'button', title, ...rest },
  ref,
) {
  const ctxTheme = useUiTheme()
  const t = theme || ctxTheme
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title || label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={iconButtonClasses(variant, size, className, t)}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" label="Sačekajte" /> : icon}
    </button>
  )
})
