'use client'
// Sličica artikla u Kontrolnoj tabli, ista kao u prodavnici: fotografija, a bez nje crtež pakovanja.
import { ProductImage } from '@/components/shop/ui/ProductImage'
import type { CategoryTone, Unit } from '@/lib/shop/types'

const SIZES = {
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
} as const

export interface ProductThumbProps {
  imageId: string | null
  name: string
  unit?: Unit | null
  tone?: CategoryTone | null
  icon?: string | null
  size?: keyof typeof SIZES
  className?: string
}

export function ProductThumb({ imageId, name, unit, tone, icon, size = 'md', className = '' }: ProductThumbProps) {
  return (
    <ProductImage
      key={imageId || 'crtez'}
      imageId={imageId}
      name={name}
      unit={unit}
      tone={tone}
      icon={icon}
      variant="t"
      compact
      className={`shrink-0 ${SIZES[size]} ${className}`}
    />
  )
}
