import type { Profile } from '../types'

function palette(pixels: Uint8ClampedArray, size: number, start: number, end: number) {
  const colors = new Map<number, { count: number; r: number; g: number; b: number }>()
  for (let y = Math.floor(size * start); y < size * end; y++) {
    for (let x = Math.floor(size * 0.32); x < size * 0.68; x++) {
      const i = 4 * (size * y + x)
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
      const group = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
      const entry = colors.get(group) ?? { count: 0, r: 0, g: 0, b: 0 }
      entry.count++
      entry.r += r
      entry.g += g
      entry.b += b
      colors.set(group, entry)
    }
  }
  const [winner] = [...colors.values()].sort((a, b) => b.count - a.count)
  return '#' + [winner.r, winner.g, winner.b].map(c => Math.round(c / winner.count).toString(16).padStart(2, '0')).join('')
}

function posterize(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114
    const level = Math.round(luma / 17) * 17
    for (let channel = 0; channel < 3; channel++) {
      pixels[i + channel] = level + (pixels[i + channel] - luma) * 1.09
    }
  }
}

export async function photoToProfile(file: File): Promise<Partial<Profile>> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP portrait.')
  }
  if (!file.size || file.size > 8 * 1024 * 1024) throw new Error('Choose a portrait under 8 MB.')

  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to prepare the portrait. Try a different browser.')
  const image = await createImageBitmap(file).catch(() => null)
  if (!image) throw new Error('Unable to read this portrait. Try a different image.')
  const crop = Math.min(image.width, image.height)
  context.fillStyle = '#f7d9bf'
  context.fillRect(0, 0, size, size)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, (image.width - crop) / 2, (image.height - crop) * 0.32, crop, crop, 0, 0, size, size)
  image.close()

  const portrait = context.getImageData(0, 0, size, size)
  const pixels = portrait.data
  posterize(pixels)
  context.putImageData(portrait, 0, 0)
  return {
    photo: canvas.toDataURL('image/jpeg', 0.82),
    skin: palette(pixels, size, 0.49, 0.65),
    hair: palette(pixels, size, 0.08, 0.24),
    color: palette(pixels, size, 0.86, 1),
  }
}
