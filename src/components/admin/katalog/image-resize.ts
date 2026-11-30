// Smanjivanje fotografije u pregledaču pre slanja (telefon pravi slike od 4–12 MB).
// Samo za klijentski kod: koristi canvas. Server posle pravi WebP 800 px i sličicu 360 px.

export const UPLOAD_MAX_SIDE = 1600
export const UPLOAD_QUALITY = 0.85

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image-decode'))
    }
    img.src = url
  })
}

/**
 * JPEG najviše 1600 px po dužoj strani. Ako pregledač ne ume da dekodira sliku (npr. HEIC na
 * starijem pregledaču), vraća originalni fajl — server ga proverava i odbija ako nije slika.
 */
export async function downscaleImage(file: File, maxSide = UPLOAD_MAX_SIDE, quality = UPLOAD_QUALITY): Promise<Blob> {
  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    return file
  }
  const width = img.naturalWidth || img.width
  const height = img.naturalHeight || img.height
  if (!width || !height) return file
  const scale = Math.min(1, maxSide / Math.max(width, height))
  // već mala JPEG slika — šaljemo je kakva jeste
  if (scale === 1 && file.type === 'image/jpeg' && file.size < 1.5 * 1024 * 1024) return file

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    } catch {
      resolve(null)
    }
  })
  return blob || file
}

/** FormData sa poljem "file" za POST /api/admin/proizvodi/[id]/slika. */
export async function photoFormData(file: File): Promise<FormData> {
  const blob = await downscaleImage(file)
  const form = new FormData()
  const name = blob === file ? file.name || 'fotografija.jpg' : 'fotografija.jpg'
  form.append('file', blob, name)
  return form
}
