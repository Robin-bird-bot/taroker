import { HIGH, pen, WIDE } from './pen'
import { jitter } from './shapes'

/* Flames, smoke, frost and clouds: soft blobs of heat are added up, and then cut into a few flat colours. */

/** From how much heat on, which colour, and how much of it covers what lies below. */
type Band = [from: number, red: number, green: number, blue: number, cover: number]
const bands = (list: [number, string, number?][]): Band[] =>
  list.map(([from, color, cover = 255]) => [from, parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16), cover])
const COLORS = {
  fire: bands([[2.5, '#fffbe6'], [1.85, '#ffeb94'], [1.3, '#ffc53a'], [0.86, '#ff9128'], [0.5, '#f4541a'], [0.26, '#b8240e'], [0.13, '#5e1010']]),
  smoke: bands([[0.55, '#4a3f48', 235], [0.3, '#322a34', 225], [0.14, '#1e1822', 200]]),
  frost: bands([[1.5, '#ffffff'], [0.95, '#dcf6ff', 235], [0.55, '#9adcfa', 215], [0.28, '#4a9ae4', 185], [0.13, '#2458b4', 150]]),
  chaos: bands([[1.7, '#ffffff'], [1.15, '#c8fffa'], [0.74, '#5cf0e8'], [0.44, '#ff4fb8'], [0.24, '#a01878'], [0.12, '#3c0830']]),
  magic: bands([[1.7, '#ffffff'], [1.1, '#ffd6ff'], [0.66, '#e08cff'], [0.34, '#a44ae0'], [0.15, '#4a1a86']]),
  puff: bands([[1.5, '#ffffff'], [0.85, '#ffe6ff'], [0.45, '#d9a4f4'], [0.2, '#8a4ac4'], [0.1, '#3f1672']]),
  dirt: bands([[0.95, '#b8a88e'], [0.55, '#8a7a66', 245], [0.3, '#5e5044', 235], [0.14, '#352c26', 215]]),
  smog: bands([[4.2, '#9a8a88'], [3.1, '#7c6c70'], [2.1, '#61535b'], [1.25, '#4a3e48'], [0.6, '#352b35'], [0.2, '#221a22', 240]]),
  storm: bands([[1.05, '#8a8ea6', 245], [0.62, '#565a74', 245], [0.3, '#33364a', 240], [0.13, '#1c1d2c', 225]]),
  cloud: bands([[0.9, '#6a8a96', 235], [0.5, '#40606c', 230], [0.22, '#22383f', 215]]),
}
export type Kind = keyof typeof COLORS
const KINDS = Object.keys(COLORS) as Kind[]

/** A blob: `r` is its size, `v` how hot it is, `m` how long it lasts, `g` how it rises or falls, `k` how soon it slows down. */
interface Blob {
  kind: Kind
  x: number
  y: number
  vx: number
  vy: number
  r: number
  v: number
  l: number
  m: number
  g: number
  k: number
  grow: number
}
/** One that stays where it is, for this picture only. */
export type Still = Pick<Blob, 'kind' | 'x' | 'y' | 'r' | 'v'>
type More = Partial<Omit<Blob, 'kind' | 'x' | 'y' | 'l'>>

export let hot: Blob[] = []
export const coolDown = () => void (hot = [])
export const heat = (kind: Kind, x: number, y: number, o: More = {}) =>
  void hot.push({ kind, x, y, vx: 0, vy: 0, r: 6, v: 0.8, l: 0, m: 0.4, g: -60, k: 2, grow: 0, ...o })
/** A little of something that hangs in the air. `w` is how far around. */
export const mist = (kind: Kind, x: number, y: number, { w = 6, ...o }: More & { w?: number } = {}) =>
  heat(kind, x + jitter(w), y + jitter(w), { vx: jitter(20), vy: -14 + jitter(12), r: 6 + Math.random() * 5, v: 0.6, m: 0.35 + Math.random() * 0.3, g: -20, ...o })
/** The core of a ball of fire. */
export const core = (x: number, y: number, r: number, t: number): Still[] => [
  { kind: 'fire', x, y, r: r * 1.15, v: 1.5 },
  { kind: 'fire', x, y, r: r * 0.7, v: 1 },
  ...Array.from({ length: 6 }, (_, i): Still => {
    const a = t / 90 + i * 1.05
    const d = r * (0.5 + 0.24 * Math.sin(t / 60 + i * 2))
    return { kind: 'fire', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: r * 0.66, v: 0.62 }
  }),
]

/** How hot every pixel is. Kept, so that not every picture needs a new one. */
let sums = new Float32Array(0)
let canvas: HTMLCanvasElement | null = null

/** Draws these kinds, one over the other, and moves them on. */
export function flames(dt: number, only: readonly Kind[] = KINDS, still: Still[] = []) {
  for (const kind of only) {
    const blobs: Omit<Still, 'kind'>[] = still.filter((blob) => blob.kind === kind)
    for (const blob of hot) {
      if (blob.kind !== kind) continue
      blob.l += dt
      if (blob.l >= blob.m) continue
      blob.vy += blob.g * dt
      const slower = Math.exp(-blob.k * dt)
      blob.vx *= slower
      blob.vy *= slower
      blob.x += blob.vx * dt
      blob.y += blob.vy * dt
      const q = blob.l / blob.m
      blobs.push({ x: blob.x, y: blob.y, r: blob.r * (blob.grow ? 1 + blob.grow * q : 1 - 0.55 * q), v: blob.v * (1 - q * q) })
    }
    if (blobs.length > 0) drawHeat(COLORS[kind], blobs)
  }
  hot = hot.filter((blob) => !only.includes(blob.kind) || blob.l < blob.m)
}
function drawHeat(colors: Band[], blobs: Omit<Still, 'kind'>[]) {
  const x0 = Math.max(0, Math.floor(Math.min(...blobs.map(({ x, r }) => x - r))))
  const y0 = Math.max(0, Math.floor(Math.min(...blobs.map(({ y, r }) => y - r))))
  const x1 = Math.min(WIDE, Math.ceil(Math.max(...blobs.map(({ x, r }) => x + r))) + 1)
  const y1 = Math.min(HIGH, Math.ceil(Math.max(...blobs.map(({ y, r }) => y + r))) + 1)
  const [w, h] = [x1 - x0, y1 - y0]
  if (w < 1 || h < 1) return
  if (sums.length < w * h) sums = new Float32Array(w * h)
  sums.fill(0, 0, w * h)
  for (const { x, y, r, v } of blobs) {
    const [left, right] = [Math.max(x0, Math.floor(x - r)), Math.min(x1, Math.ceil(x + r))]
    const [top, low] = [Math.max(y0, Math.floor(y - r)), Math.min(y1, Math.ceil(y + r))]
    for (let j = top; j < low; j++) {
      const dy = j + 0.5 - y
      const row = (j - y0) * w - x0
      for (let i = left; i < right; i++) {
        const dx = i + 0.5 - x
        const near = 1 - (dx * dx + dy * dy) / (r * r)
        if (near > 0) sums[row + i] += v * near * near
      }
    }
  }
  canvas ??= document.createElement('canvas')
  if (canvas.width < w || canvas.height < h) [canvas.width, canvas.height] = [Math.max(w, canvas.width), Math.max(h, canvas.height)]
  const own = canvas.getContext('2d')!
  const image = own.createImageData(w, h)
  const { data } = image
  const coldest = colors.at(-1)![0]
  for (let i = 0; i < w * h; i++) {
    const sum = sums[i]
    if (sum < coldest) continue
    for (const color of colors) {
      if (sum < color[0]) continue
      const at = i * 4
      data[at] = color[1]
      data[at + 1] = color[2]
      data[at + 2] = color[3]
      data[at + 3] = color[4]
      break
    }
  }
  own.putImageData(image, 0, 0)
  pen.drawImage(canvas, 0, 0, w, h, x0, y0, w, h)
}
