import { mix, soft } from '../run'
import { RAGGED } from '../sky'

/*
 * What the moving skies are drawn with. Everything is small squares on a small canvas that is shown enlarged. The same
 * drawing works at any size: over the whole screen, set into the table, and on a card.
 */

export type Pen = CanvasRenderingContext2D
/** Draws one moment. `time` is in seconds and only ever goes up, `strength` runs from 0 to 1. */
export type Drawing = (pen: Pen, wide: number, high: number, time: number, strength: number) => void

export const clamp = (value: number, from: number, to: number) => Math.max(from, Math.min(to, value))
/** How far `k` has come between two moments, from 0 to 1. */
export const part = (k: number, from: number, to: number) => clamp((k - from) / (to - from), 0, 1)
export const easeOut = (k: number) => 1 - (1 - k) ** 3

/** A number from 0 to 1 that always belongs to the same thing: star 7 keeps its place from frame to frame. */
export function chance(i: number, which = 0) {
  const value = Math.sin(i * 127.1 + which * 311.7 + 1.3) * 43758.5453
  return value - Math.floor(value)
}
/** Which of two neighbouring colours a square gets, from 0 to 1, so that steps between them look ragged. */
export const ragged = (x: number, y: number) => RAGGED[(y & 3) * 4 + (x & 3)]

const [NOISE_WIDE, NOISE_HIGH] = [256, 64]
let cloudy: Float32Array | null = null
/** Soft noise from 0 to 1, which begins again after 256 across and 64 down. */
export function noise(x: number, y: number): number {
  if (!cloudy) {
    const grains = Float32Array.from({ length: 64 * 32 }, () => Math.random())
    const grain = (i: number, j: number) => grains[(j & 15) * 64 + (i & 31)]
    cloudy = new Float32Array(NOISE_WIDE * NOISE_HIGH)
    for (let b = 0; b < NOISE_HIGH; b++) {
      for (let a = 0; a < NOISE_WIDE; a++) {
        const [i, j] = [Math.trunc(a / 8), Math.trunc(b / 4)]
        const [u, v] = [soft(a / 8 - i), soft(b / 4 - j)]
        cloudy[b * NOISE_WIDE + a] = mix(mix(grain(i, j), grain(i + 1, j), u), mix(grain(i, j + 1), grain(i + 1, j + 1), u), v)
      }
    }
  }
  return cloudy[(Math.trunc(x) & 255) + (Math.trunc(y) & 63) * NOISE_WIDE]
}

/** One square, or a small block of them. */
export const dot = (pen: Pen, x: number, y: number, wide = 1, high = 1) => pen.fillRect(Math.round(x), Math.round(y), wide, high)
/** How many of something fit on a canvas this size, within limits. */
export const howMany = (wide: number, high: number, perThousand: number, least: number, most: number) => Math.round(clamp((wide * high * perThousand) / 1000, least, most))

export function newCanvas(wide: number, high: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, wide)
  canvas.height = Math.max(1, high)
  return canvas
}

/** More than this is thrown away and drawn again when it is needed. */
const MOST_KEPT = 60
const drawn = new Map<string, HTMLCanvasElement>()
/** Something that never changes is drawn once and kept. */
export function kept(name: string, wide: number, high: number, draw: (pen: Pen, wide: number, high: number) => void): HTMLCanvasElement {
  const key = `${name} ${wide}x${high}`
  let canvas = drawn.get(key)
  if (!canvas) {
    if (drawn.size >= MOST_KEPT) drawn.clear()
    canvas = newCanvas(wide, high)
    draw(canvas.getContext('2d')!, wide, high)
    drawn.set(key, canvas)
  }
  return canvas
}

/** A cross of light. */
export function twinkle(pen: Pen, x: number, y: number, reach: number, color = '#fff') {
  pen.fillStyle = color
  dot(pen, x - reach, y, reach * 2 + 1, 1)
  dot(pen, x, y - reach, 1, reach * 2 + 1)
  if (reach > 1) dot(pen, x - 1, y - 1, 3, 3)
}

/** A small picture made of letters, one for each colour. A letter without a colour stays empty. */
export function stamp(pen: Pen, picture: string[], x: number, y: number, colors: Record<string, string>, size = 1, isFlipped = false) {
  const wide = picture[0].length
  picture.forEach((row, j) => {
    for (let i = 0; i < wide; i++) {
      const color = colors[row[isFlipped ? wide - 1 - i : i]]
      if (!color) continue
      pen.fillStyle = color
      dot(pen, x + (i - wide / 2) * size, y + (j - picture.length / 2) * size, size, size)
    }
  })
}

/** Tongues of fire along the bottom, in colours from the root to the tip. */
export function flames(pen: Pen, wide: number, high: number, time: number, strength: number, colors: string[], reach = 0.3) {
  for (let x = 0; x < wide; x += 2) {
    const slow = noise(x * 1.1 + time * 9, time * 7)
    const quick = noise(x * 3.2 - time * 26, 20 + time * 11)
    const tall = high * reach * (0.25 + 0.75 * slow) * (0.55 + 0.6 * quick)
    colors.forEach((_, i) => {
      const up = tall * (1 - i / colors.length) ** 1.25
      pen.globalAlpha = strength * (0.28 + (0.62 * i) / colors.length)
      pen.fillStyle = colors[colors.length - 1 - i]
      dot(pen, x, high - up, 2, Math.ceil(up))
    })
  }
  pen.globalAlpha = 1
}

/** Sparks that rise and go out. */
export function sparks(pen: Pen, wide: number, high: number, time: number, strength: number, colors: string[], count: number, speed = 1) {
  for (let i = 0; i < count; i++) {
    const along = (time * speed * (0.12 + chance(i) * 0.16) + chance(i, 1)) % 1
    const size = i % 4 ? 1 : 2
    pen.globalAlpha = strength * Math.min(1, along * 8) * (1 - along)
    pen.fillStyle = colors[i % colors.length]
    dot(pen, chance(i, 2) * wide + Math.sin(time * 1.7 + i) * 4 * (1 + along), high * (1.02 - along), size, size)
  }
  pen.globalAlpha = 1
}

/** Small stars all over that glimmer. */
export function dust(pen: Pen, wide: number, high: number, time: number, strength: number, color = '#cfd8ff', perThousand = 1.2) {
  for (let i = 0, count = howMany(wide, high, perThousand, 20, 170); i < count; i++) {
    const light = Math.sin(time * (0.6 + chance(i, 3)) + i * 2.1)
    if (light < -0.6) continue
    pen.globalAlpha = strength * (0.18 + 0.5 * chance(i, 4)) * (light > 0.93 ? 1.6 : 1)
    pen.fillStyle = color
    dot(pen, chance(i, 1) * wide, chance(i, 2) * high, i % 23 ? 1 : 2, 1)
  }
  pen.globalAlpha = 1
}

/** Light round a ball that thins out in dots. `reach` is how far it goes, in times the ball's radius. */
export function halo(pen: Pen, cx: number, cy: number, radius: number, color: string, strength: number, reach = 1.7) {
  const R = Math.max(3, Math.round(radius / 3) * 3)
  const far = Math.ceil(R * reach)
  const light = kept(`halo ${color} ${reach}`, far * 2 + 1, far * 2 + 1, (inner) => {
    inner.fillStyle = color
    for (let j = -far; j <= far; j++) {
      for (let i = -far; i <= far; i++) {
        const r = Math.hypot(i, j)
        if (r < R * 0.9 || r > far) continue
        const v = (1 - (r - R) / (far - R)) ** 1.7
        if (v * 1.05 <= ragged(i, j) + 0.06) continue
        inner.globalAlpha = 0.25 + 0.6 * Math.min(1, v)
        inner.fillRect(i + far, j + far, 1, 1)
      }
    }
  })
  pen.globalAlpha = strength
  pen.drawImage(light, Math.round(cx) - far, Math.round(cy) - far)
  pen.globalAlpha = 1
}
