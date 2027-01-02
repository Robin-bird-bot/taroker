import { soft, mix } from './run'
import './sky.css'

/* Constellations and the sky around the table, drawn small and enlarged, so that every star stays square. */

/** A Constellation's stars, as across, down and size on a canvas of 137 x 187, and which of them are joined. */
export interface Stars {
  stars: number[][]
  lines: number[][]
}
const NIGHT = { line: '#cfc4f4', star: '#f4efff' }

/** Draws the stars, then the lines. `along` runs from 0 to 1 for the stars and on to 2 for the lines. With `now` they twinkle. */
export function drawStars(canvas: HTMLCanvasElement, { stars, lines }: Stars, along: number, { line, star } = NIGHT, now = 0) {
  const cx = canvas.getContext('2d')
  if (!cx) return
  canvas.width = 137
  canvas.height = 187
  const joined = Math.max(0, along - 1) * (lines.length + 3)
  cx.fillStyle = line
  lines.forEach(([from, to], i) => {
    const k = Math.min(1, Math.max(0, joined - i) / 3)
    if (!k) return
    const [[x0, y0], [x1, y1]] = [stars[from], stars[to]]
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let j = 0; j <= steps * k; j++) cx.fillRect(Math.round(x0 + ((x1 - x0) * j) / steps), Math.round(y0 + ((y1 - y0) * j) / steps), 1, 1)
  })
  stars.forEach(([x, y, size], i) => {
    const k = Math.min(1, along) * (stars.length + 2) - i
    if (k <= 0) return
    // A new star is large and white for a moment.
    const isNew = k < 1.6
    const twinkle = now && Math.sin(now / 260 + i * 2.3) > 0.55 ? 1 : 0
    const reach = Math.round(isNew ? size + 4 : size + twinkle + (size > 1 ? 1 : 0))
    const [a, b] = [Math.round(x), Math.round(y)]
    cx.fillStyle = isNew ? '#ffffff' : star
    cx.fillRect(a - reach, b, reach * 2 + 1, 1)
    cx.fillRect(a, b - reach, 1, reach * 2 + 1)
    if (size > 1 || isNew) cx.fillRect(a - 1, b - 1, 3, 3)
  })
}

/** A small drawing of a Constellation, `high` pixels tall and as wide as it needs to be. Every third star is a large one. */
export function drawOutline(canvas: HTMLCanvasElement, { stars, lines }: Stars, high: number) {
  const cx = canvas.getContext('2d')
  if (!cx) return
  const [across, down] = [stars.map(([x]) => x), stars.map(([, y]) => y)]
  const [left, top] = [Math.min(...across), Math.min(...down)]
  const scale = (high - 6) / (Math.max(...down) - top)
  canvas.width = Math.round((Math.max(...across) - left) * scale) + 8
  canvas.height = high
  const spots = stars.map(([x, y]) => [Math.round((x - left) * scale) + 4, Math.round((y - top) * scale) + 3])
  cx.fillStyle = '#8a86c8'
  for (const [from, to] of lines) {
    const [[x0, y0], [x1, y1]] = [spots[from], spots[to]]
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    for (let i = 0; i <= steps; i++) cx.fillRect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), 1, 1)
  }
  cx.fillStyle = '#ffffff'
  spots.forEach(([x, y], i) => {
    const reach = i % 3 === 0 ? 2 : 1
    cx.fillRect(x - reach, y, reach * 2 + 1, 1)
    cx.fillRect(x, y - reach, 1, reach * 2 + 1)
  })
}

/** Which of two neighbouring colours a pixel gets, so that steps between them look ragged. 4 x 4 pixels, repeated. */
export const RAGGED = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((step) => step / 16)
/** A number from 0 to 1 that always belongs to the same place. */
export const grain = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return value - Math.floor(value)
}
export function cloudAt(x: number, y: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [a, b] = [soft(x - i), soft(y - j)]
  return mix(mix(grain(i, j), grain(i + 1, j), a), mix(grain(i, j + 1), grain(i + 1, j + 1), a), b)
}
/** Clouds with some detail in them. */
export const clouds = (x: number, y: number) => 0.55 * cloudAt(x, y) + 0.3 * cloudAt(x * 2.1 + 7, y * 2.1) + 0.15 * cloudAt(x * 4.3, y * 4.3 + 3)
/** Saturation and lightness of each step, darkest first. */
const STEPS = [[48, 7], [56, 11], [60, 16], [62, 22], [64, 29]]

/** How much of the usual colour the sky around the table keeps: a grey Constellation such as Mercury makes it grey. */
export const vividness = (saturation = 80) => Math.min(1, saturation / 70)

/** Soft clouds of one colour in five flat steps, brightest along the table's edge. */
export function drawGlow(width: number, height: number, { hue, saturation: full }: { hue: number; saturation?: number }, table: { left: number; top: number; right: number; bottom: number }): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const cx = canvas.getContext('2d')!
  const reach = Math.max(18, Math.min(width, height) * 0.2)
  // Each step is drawn in one go, which is quicker than changing the colour for every pixel.
  const steps: number[][] = STEPS.map(() => [])
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const far = Math.hypot(Math.max(table.left - x, 0, x - table.right), Math.max(table.top - y, 0, y - table.bottom)) / reach
      const bright = Math.max(0, 1 - far) * 2.7 + (cloudAt(x / 26, y / 20) * 0.65 + cloudAt(x / 11, y / 9) * 0.35) * 2.2 - 0.75
      const step = Math.floor(bright + (RAGGED[(y & 3) * 4 + (x & 3)] - 0.47) * 0.9)
      steps[Math.max(0, Math.min(STEPS.length - 1, step))].push(x, y)
    }
  }
  steps.forEach((spots, i) => {
    const [saturation, light] = STEPS[i]
    cx.fillStyle = `hsl(${hue + (i - 2) * 5} ${saturation * vividness(full)}% ${light}%)`
    for (let j = 0; j < spots.length; j += 2) cx.fillRect(spots[j], spots[j + 1], 1, 1)
  })
  return canvas
}

/** The glow with small stars over it, as they are at this moment. Without a time they stand still. */
export function drawTwinkles(canvas: HTMLCanvasElement, glow: HTMLCanvasElement | null, hue: number, now: number | null) {
  const cx = canvas.getContext('2d')
  if (!cx) return
  const { width, height } = canvas
  cx.clearRect(0, 0, width, height)
  if (glow) cx.drawImage(glow, 0, 0)
  for (let i = 0; i < Math.round((width * height) / 520); i++) {
    const x = (i * 7919 + i * i * 31) % width
    const y = (i * 104729 + i * i * 17) % height
    const bright = now === null ? 0.6 : 0.5 + 0.5 * Math.sin(now / (700 + (i % 7) * 190) + i * 1.7)
    if (bright < 0.18) continue
    cx.globalAlpha = 0.18 + bright * 0.6
    cx.fillStyle = i % 4 ? `hsl(${hue} 45% 80%)` : '#ffffff'
    cx.fillRect(x, y, 1, 1)
    if (i % 11 === 0 && bright > 0.86) {
      cx.globalAlpha = 0.55
      cx.fillRect(x - 1, y, 3, 1)
      cx.fillRect(x, y - 1, 1, 3)
    }
  }
  cx.globalAlpha = 1
}
