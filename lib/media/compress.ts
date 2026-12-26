/**
 * Compresses and resizes user-selected images in the browser to WebP before uploading to R2.
 * Reduces storage footprint and makes restaurant menus load fast on mobile 4G.
 */
export async function compressImageForUpload(
  file: File,
  opts: { maxWidth: number; maxHeight: number; quality?: number },
): Promise<File> {
  if (!file.type.startsWith('image/') || typeof window === 'undefined') return file
  const quality = opts.quality ?? 0.84

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read selected image.'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('Could not decode selected image.'))
    element.src = dataUrl
  })

  let { width, height } = img
  const scale = Math.min(1, opts.maxWidth / width, opts.maxHeight / height)
  width = Math.max(1, Math.round(width * scale))
  height = Math.max(1, Math.round(height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(img, 0, 0, width, height)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality),
  )
  if (!blob) return file

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload'
  return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
}
