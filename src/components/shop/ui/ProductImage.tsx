'use client'

// Slika artikla iz /api/prodavnica/slika/{id}; bez slike (ili ako ne učita) — crtež pakovanja na
// pastelnoj podlozi kategorije, da katalog bez fotografija izgleda kao prodavnica, a ne kao spisak.
import { useState } from 'react'
import type { CategoryTone, Unit } from '@/lib/shop/types'
import { productImageUrl } from '@/lib/shop/urls'
import { ProductArt } from './ProductArt'
import { toneClasses } from './tones'

export interface ProductImageProps {
  imageId: string | null | undefined
  name: string
  tone?: CategoryTone | null
  icon?: string | null
  unit?: Unit | null
  brand?: string | null
  /** t = 360px sličica, m = 800px */
  variant?: 't' | 'm'
  /** klase okvira (određuje veličinu, npr. "aspect-square w-full rounded-2xl") */
  className?: string
  imgClassName?: string
  eager?: boolean
  /** sličica (lista, korpa) — crtež bez slova na etiketi */
  compact?: boolean
}

export function ProductImage({
  imageId,
  name,
  tone,
  icon,
  unit,
  brand,
  variant = 'm',
  className = '',
  imgClassName = 'object-cover',
  eager = false,
  compact = false,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false)

  if (imageId && !failed) {
    return (
      <div className={`relative overflow-hidden bg-white ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={productImageUrl(imageId, variant)}
          alt={name}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full ${imgClassName}`}
        />
      </div>
    )
  }

  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${toneClasses(tone).tile} ${className}`} role="img" aria-label={name}>
      <ProductArt
        name={name}
        unit={unit}
        brand={brand}
        tone={tone}
        icon={icon}
        plain={compact}
        className={compact ? 'h-[92%] w-[92%]' : 'h-[88%] w-[88%] transition-transform duration-500 group-hover:scale-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100'}
      />
    </div>
  )
}
