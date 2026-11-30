'use client'
// Sličica proizvoda u Kontrolnoj tabli (tamna tema). Bez fotografije: isprekidana pločica sa kamerom.
import { Camera, ImageOff } from 'lucide-react'
import { useState } from 'react'
import { productImageUrl } from '@/lib/shop/urls'

const SIZES = {
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
} as const

const ICONS = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
} as const

export type ProductThumbSize = keyof typeof SIZES

export interface ProductThumbProps {
  imageId: string | null
  size?: ProductThumbSize
  className?: string
}

export function ProductThumb({ imageId, size = 'md', className = '' }: ProductThumbProps) {
  if (!imageId) return <ThumbPlaceholder size={size} className={className} />
  // ključ po fotografiji: nova fotografija resetuje stanje greške
  return <LoadedThumb key={imageId} imageId={imageId} size={size} className={className} />
}

function LoadedThumb({ imageId, size, className }: { imageId: string; size: ProductThumbSize; className: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <ThumbPlaceholder size={size} className={className} broken />
  return (
    <span className={`relative block shrink-0 overflow-hidden bg-cream-100/[0.06] ring-1 ring-inset ring-cream-100/10 ${SIZES[size]} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={productImageUrl(imageId, 't')}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  )
}

function ThumbPlaceholder({ size, className, broken = false }: { size: ProductThumbSize; className: string; broken?: boolean }) {
  const Icon = broken ? ImageOff : Camera
  return (
    <span
      className={`grid shrink-0 place-items-center border border-dashed border-cream-100/20 bg-forest-950/40 text-cream-200/40 ${SIZES[size]} ${className}`}
      title={broken ? 'Fotografija trenutno ne može da se prikaže' : 'Bez fotografije'}
    >
      <Icon className={ICONS[size]} strokeWidth={1.8} aria-hidden="true" />
      <span className="sr-only">{broken ? 'Fotografija nije dostupna' : 'Bez fotografije'}</span>
    </span>
  )
}
