import { level } from './run'
import { RAGGED } from './sky'

/*
 * Cloth, stone and light as pixel art: pictures in a few colours that run into each other in a pattern of dots. They are
 * painted small and shown enlarged. From design/feel/warot-storm.js.
 */

export type Rgb = [red: number, green: number, blue: number]
export const rgbOf = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Rgb
/** A colour on its way to another: 0 is the first, 1 the second. */
export const toneOf = (from: string, to: string, share: number) => `#${rgbOf(from).map((part, i) => Math.round(part + (rgbOf(to)[i] - part) * share).toString(16).padStart(2, '0')).join('')}`

const SIZE = 256
let marks: Float32Array | null = null
/** Soft marks of four sizes, in a square that fits onto itself on every side. */
function makeMarks() {
  const made = new Float32Array(SIZE * SIZE)
  let seed = 7
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [count, share] of [[6, 0.42], [13, 0.28], [29, 0.18], [64, 0.12]]) {
    const spots = Array.from({ length: count * count }, luck)
    const spot = (x: number, y: number) => spots[(y % count) * count + (x % count)]
    const smooth = (k: number) => k * k * (3 - 2 * k)
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const [u, v] = [(x * count) / SIZE, (y * count) / SIZE]
        const [i, j] = [Math.floor(u), Math.floor(v)]
        const [s, t] = [smooth(u - i), smooth(v - j)]
        made[y * SIZE + x] += share * ((spot(i, j) * (1 - s) + spot(i + 1, j) * s) * (1 - t) + (spot(i, j + 1) * (1 - s) + spot(i + 1, j + 1) * s) * t)
      }
    }
  }
  return made
}
/** From 0 to 1, always the same for the same place. */
export const mottle = (x: number, y: number) => (marks ??= makeMarks())[(x & 255) + (y & 255) * SIZE]

/** Which of the colours a pixel gets, for a brightness from 0 to 1. */
export const toneAt = <T>(tones: readonly T[], bright: number, x: number, y: number): T =>
  tones[Math.max(0, Math.min(tones.length - 1, Math.floor(bright * tones.length - 0.5 + RAGGED[(y & 3) * 4 + (x & 3)])))]

/** Paints a picture pixel by pixel. `at` gives each one its colour, or null to leave it empty. */
export function pixels(width: number, height: number, at: (x: number, y: number) => Rgb | null): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  const cx = canvas.getContext('2d')!
  const picture = cx.createImageData(width, height)
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const color = at(x, y)
      if (!color) continue
      picture.data[i] = color[0]
      picture.data[i + 1] = color[1]
      picture.data[i + 2] = color[2]
      picture.data[i + 3] = 255
    }
  }
  cx.putImageData(picture, 0, 0)
  return canvas
}

/** The same for a picture that changes all the time: it uses its memory again, and its edges are a little sharper. */
export function painterFor(cx: CanvasRenderingContext2D, width: number, height: number, tones: readonly Rgb[]) {
  const picture = cx.createImageData(width, height)
  const { data } = picture
  const last = tones.length - 1
  return (bright: (x: number, y: number, i: number) => number) => {
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const value = bright(x, y, i) * tones.length - 0.5
        const low = Math.floor(value)
        const step = value - low > RAGGED[(y & 3) * 4 + (x & 3)] * 0.55 + 0.22 ? low + 1 : low
        const color = tones[step < 0 ? 0 : step > last ? last : step]
        data[i * 4] = color[0]
        data[i * 4 + 1] = color[1]
        data[i * 4 + 2] = color[2]
        data[i * 4 + 3] = 255
      }
    }
    cx.putImageData(picture, 0, 0)
  }
}

/** Draws so many pictures a second until it is told to stop. Without effects only the first. */
export function living(rate: number, draw: () => void): () => void {
  let frame = 0
  let last = -Infinity
  const step = (now: number) => {
    if (level() || last < 0) frame = requestAnimationFrame(step)
    if (now - last < 1000 / rate - 4) return
    last = now
    draw()
  }
  frame = requestAnimationFrame(step)
  return () => cancelAnimationFrame(frame)
}
