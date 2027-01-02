import { useSyncExternalStore } from 'react'

/** The first look a card can wear. */
export const GOLDEN = 'golden'

/*
 * Golden Tarots: the same drawing in shades of gold. Each picture is worked out once and then kept, since a filter over cards
 * that move would be slow. Which gray becomes which gold comes from design/feel/shop.js.
 */

const GRAY = [0.36, 0.5, 0.14]
const GOLDS = [[0.1, 0.3, 0.62, 0.9, 1, 1], [0.03, 0.14, 0.36, 0.66, 0.86, 0.98], [0.01, 0.03, 0.05, 0.14, 0.42, 0.86]]
/** Red, green and blue for each of 256 grays. */
const SHADES = GOLDS.map((steps) => Uint8ClampedArray.from({ length: 256 }, (_, gray) => {
  const at = (gray / 255) * (steps.length - 1)
  const low = Math.min(steps.length - 2, Math.floor(at))
  return 255 * (steps[low] + (steps[low + 1] - steps[low]) * (at - low))
}))
/** Turns red, green, blue and opacity, one after the other, into gold. */
export function gild(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.round(GRAY[0] * pixels[i] + GRAY[1] * pixels[i + 1] + GRAY[2] * pixels[i + 2])
    for (let color = 0; color < 3; color++) pixels[i + color] = SHADES[color][gray]
  }
}

/** A colour such as `#fe7c18`, in gold. */
export function goldColor(color: string): string {
  const parts = new Uint8ClampedArray([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)).concat(255))
  gild(parts)
  return `rgb(${parts.slice(0, 3).join(' ')})`
}

/** The address of each golden picture. While it is being worked out, and if that fails, it is the picture itself. */
const golden = new Map<string, string>()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
async function work(src: string) {
  const picture = new Image()
  picture.src = src
  await picture.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight })
  const pen = canvas.getContext('2d')!
  pen.drawImage(picture, 0, 0)
  const drawn = pen.getImageData(0, 0, canvas.width, canvas.height)
  gild(drawn.data)
  pen.putImageData(drawn, 0, 0)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done))
  if (!blob) return
  golden.set(src, URL.createObjectURL(blob))
  listeners.forEach((listener) => listener())
}
function goldOf(src: string): string {
  const there = golden.get(src)
  if (there) return there
  golden.set(src, src)
  work(src).catch(() => {})
  return src
}
/** The address of a picture, in gold if it is to be golden. */
export const useGold = (src: string, isGolden: boolean) => useSyncExternalStore(subscribe, () => (isGolden ? goldOf(src) : src), () => src)
