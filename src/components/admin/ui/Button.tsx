'use client'

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Spinner } from '@/components/shop/ui/Spinner'
import { buttonClasses, iconButtonClasses, type ButtonSize, type ButtonVariant } from './button-classes'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** prikazuje spinner i blokira klik */
  loading?: boolean
  icon?: ReactNode
  iconRight?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon, iconRight, className = '', children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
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
  { label, icon, variant = 'ghost', size = 'md', loading = false, className = '', disabled, type = 'button', title, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title || label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={iconButtonClasses(variant, size, className)}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" label="Sačekajte" /> : icon}
    </button>
  )
})
