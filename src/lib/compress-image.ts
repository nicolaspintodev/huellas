export async function compressImageFile(
  file: File,
  options: { maxWidth?: number; quality?: number; maxSizeKB?: number } = {}
): Promise<File> {
  const {
    maxWidth = 1800,
    quality = 0.82,
    maxSizeKB = 350,
  } = options

  if (file.size <= maxSizeKB * 1024) {
    // Si ya es pequeño, devolver tal cual (sin procesar)
    return file
  }

  const img = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  let width = img.width
  let height = img.height

  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width)
    width = maxWidth
  }
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo crear contexto de canvas')
  ctx.drawImage(img, 0, 0, width, height)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('canvas.toBlob falló'))),
      'image/webp',
      quality
    )
  })

  return new File([blob], file.name, { type: 'image/webp', lastModified: Date.now() })
}
