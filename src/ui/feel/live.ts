import { RAGGED } from './sky'
import { level, mix } from './run'
import { noise } from './shapes'

/*
 * Small pictures that never stand still: the film over a card with a perk, the fire round a Glowing card, and the
 * lane the Tower struck. Every picture of one kind shows the same frame, so each frame is only drawn once, however
 * many cards need it.
 */

export type LiveKind = 'swords' | 'pentagrams' | 'cups' | 'wands' | 'tint' | 'sun' | 'tower'
export interface Film {
  size: [width: number, height: number]
  /** Draws one frame. `t` is how far round the film is, from 0 to 1, `now` the time in milliseconds. */
  draw: (drawing: Drawing, t: number, now: number) => void
}

/** One frame lasts this long, in milliseconds, and one round of a film this long. */
const FRAME = 80
const ROUND = 5800
/** What a film shows when it stands still. */
const STILL = 0.3

type Rgb = [number, number, number]
/** The film's colour, and the colour of the shine that crosses it. */
const SHEETS: Record<'swords' | 'pentagrams' | 'cups' | 'wands', [Rgb, Rgb]> = {
  swords: [[58, 52, 78], [232, 228, 250]],
  pentagrams: [[236, 84, 62], [255, 128, 104]],
  cups: [[84, 150, 244], [128, 192, 255]],
  wands: [[166, 112, 238], [212, 160, 255]],
}

export interface Drawing {
  canvas: HTMLCanvasElement
  cx: CanvasRenderingContext2D
  image: ImageData
}
const drawings = new Map<Film, Drawing>()
function drawingOf(film: Film): Drawing {
  const known = drawings.get(film)
  if (known) return known
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = film.size
  const cx = canvas.getContext('2d')!
  const drawing = { canvas, cx, image: cx.createImageData(canvas.width, canvas.height) }
  drawings.set(film, drawing)
  return drawing
}
const ragged = (x: number, y: number) => RAGGED[((y & 3) << 2) + (x & 3)]

/** A waving sheet with a slow shine. It is multiplied with the card below it, so the numbers stay clear. */
function sheet(suit: keyof typeof SHEETS, { data }: ImageData, t: number) {
  const [base, shine] = SHEETS[suit]
  const turn = Math.PI * 2 * t
  const [thin, thick] = suit === 'swords' ? [0.24, 0.4] : [0.34, 0.44]
  for (let y = 0, o = 0; y < 140; y++) {
    for (let x = 0; x < 100; x++, o += 4) {
      const edge = ragged(x, y)
      const wide = Math.sin(y * 0.13 + x * 0.085 + 0.45 * Math.sin(x * 0.05 + turn) - turn) * 0.5 + 0.5
      const slow = Math.sin(y * 0.07 + x * 0.03 + 0.4 * Math.sin(y * 0.05 - turn) - turn) * 0.5 + 0.5
      const cover = thin + (thick * Math.floor((wide * 0.68 + slow * 0.32) * 4 + edge)) / 4
      const along = x * 0.72 + y + 3.2 * Math.sin((y - x * 0.6) * 0.055 + turn) - t * 152
      const at = ((along % 76) + 76) % 76
      const bright = Math.max(1 - Math.abs(at - 20) / 7, 0.8 * (1 - Math.abs(at - 34) / 3), 0.9 * (1 - Math.abs(at - 58) / 4.4))
      const light = bright > 0.5 ? 0.8 : bright > edge * 0.55 + 0.02 ? 0.45 : 0
      for (let i = 0; i < 3; i++) {
        const value = 255 + (base[i] - 255) * cover
        data[o + i] = value + (shine[i] - value) * light
      }
      data[o + 3] = 255
    }
  }
}

/** Warm light moving over a Glowing card. */
function tint({ data }: ImageData, t: number) {
  const turn = Math.PI * 2 * t
  for (let y = 0, o = 0; y < 140; y++) {
    for (let x = 0; x < 100; x++, o += 4) {
      const angle = Math.atan2(y + 14, x - 112)
      const far = Math.hypot(x - 112, y + 14)
      const bright = 0.5 + 0.3 * Math.sin(angle * 26 + turn) + 0.2 * Math.sin(far * 0.07 - turn * 2)
      const warm = Math.min(1, Math.floor(bright * 4 + ragged(x, y)) / 4)
      data[o] = 255
      data[o + 1] = 255 - (66 - 46 * warm)
      data[o + 2] = 255 - (196 - 112 * warm)
      data[o + 3] = 255
    }
  }
}

/** Smoothly changing numbers from 0 to 1, that come round again after `every` steps. */
function smoke(x: number, y: number, every: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [a, b] = [x - i, y - j].map((k) => k * k * (3 - 2 * k))
  const at = (p: number, q: number) => noise((((p % every) + every) % every) + q * 57.3)
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}

const FIRE: Rgb[] = [[190, 24, 8], [232, 62, 10], [252, 99, 19], [255, 146, 26], [255, 186, 44], [255, 216, 92], [255, 244, 196]]
/** Every pixel of the ring round a card: where it is, how far from the card, and how far along its edge. */
interface Cell {
  x: number
  y: number
  far: number
  along: number
  tall: number
}
let ringCells: Cell[] | null = null
function cells(): Cell[] {
  if (ringCells) return ringCells
  const [w, h] = SUN
  const gap = 18
  const [right, bottom] = [w - 1 - gap, h - 1 - gap]
  ringCells = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = Math.max(gap, Math.min(right, x))
      const cy = Math.max(gap, Math.min(bottom, y))
      const far = Math.hypot(x - cx, y - cy)
      if (far <= 0 || far > 17) continue
      const along = cy === gap && y <= gap ? cx - gap : cx === right && x >= cx ? 100 + cy - gap : cy === bottom && y >= cy ? 240 + right - cx : 340 + bottom - cy
      ringCells.push({ x, y, far, along, tall: y < gap ? 1 : y > bottom ? 0.72 : 0.86 })
    }
  }
  return ringCells
}
/** Fire all round the edge of a Glowing card. */
function sun({ data, width }: ImageData, now: number) {
  const seconds = now / 1000
  data.fill(0)
  for (const { x, y, far, along, tall } of cells()) {
    const ray = Math.abs((((along / 24 - seconds * 0.35) % 1) + 1) % 1 - 0.5) * 2
    const reach = (5.5 + 7.5 * ray + 2 * Math.sin(seconds * 2.6 + along * 0.026)) * tall
    const grain = smoke(along / 8, far / 7 - seconds * 3.1, 60) * 0.65 + smoke(along / 4, far / 4 - seconds * 5, 120) * 0.35
    const heat = 1 - far / reach + (grain - 0.5) * 0.95
    if (heat < 0.08) continue
    const color = FIRE[Math.min(6, Math.max(0, Math.floor(heat * 6.2 + (ragged(x, y) - 0.5) * 0.7)))]
    const o = (y * width + x) * 4
    ;[data[o], data[o + 1], data[o + 2]] = color
    data[o + 3] = 255
  }
}

/** The lane the Tower struck: red heat, embers, and lightning that keeps jumping round its edge. */
function tower({ cx, image }: Drawing, now: number) {
  const [w, h] = TOWER
  const seconds = Math.floor(now / 90)
  const { data } = image
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const inside = Math.min(x, y, w - 1 - x, h - 1 - y)
      const heat = 0.62 - inside / 20 + 0.13 * Math.sin(now / 520 + y * 0.11) + 0.1 * Math.sin(now / 310 - x * 0.17)
      const color = heat > ragged(x, y) ? (heat > 0.55 ? [168, 15, 51] : [104, 0, 26]) : [58, 10, 28]
      ;[data[o], data[o + 1], data[o + 2]] = color
      data[o + 3] = 255
    }
  }
  cx.putImageData(image, 0, 0)
  const square = (x: number, y: number, wide: number, color: string) => {
    cx.fillStyle = color
    cx.fillRect(Math.round(x), Math.round(y), wide, wide)
  }
  for (let i = 0; i < 9; i++) {
    const up = (now / 1700 + noise(i * 7.7)) % 1
    square(4 + noise(i * 3.3) * (w - 8) + Math.sin(up * 9 + i) * 3, h - up * h, up > 0.6 ? 1 : 2, i % 2 ? '#fdca01' : '#ff7a1a')
  }
  const round = 2 * (w + h) - 16
  /** A spot on the edge, this far round it. */
  const onEdge = (far: number): [number, number] => {
    const at = ((far % round) + round) % round
    const [a, b] = [w - 4, h - 4]
    if (at < a) return [2 + at, 2]
    if (at < a + b) return [w - 2, 2 + at - a]
    return at < 2 * a + b ? [w - 2 - (at - a - b), h - 2] : [2, h - 2 - (at - 2 * a - b)]
  }
  for (let arc = 0; arc < 3; arc++) {
    const seed = Math.floor(seconds / 3) + arc * 31
    if (noise(seed * 1.7) < 0.18) continue
    const start = noise(seed * 5.1) * round
    const long = 46 + noise(seed * 9.3) * 60
    let last: [number, number] | null = null
    for (let far = 0; far <= long; far += 5) {
      const [ex, ey] = onEdge(start + far)
      const next: [number, number] = [ex + (noise(seconds * 3 + far + arc) - 0.5) * 7, ey + (noise(seconds * 7 + far * 1.3 + arc) - 0.5) * 7]
      if (last) {
        const steps = Math.ceil(Math.hypot(next[0] - last[0], next[1] - last[1])) || 1
        for (const [wide, color] of [[3, '#fdca01'], [1, '#fff6d8']] as const) {
          for (let i = 0; i <= steps; i++) square(mix(last[0], next[0], i / steps) - wide / 2, mix(last[1], next[1], i / steps) - wide / 2, wide, color)
        }
      }
      last = next
    }
  }
}

const SUN: Film['size'] = [136, 176]
const TOWER: Film['size'] = [80, 106]
/** One that is painted pixel by pixel. */
const painted = (size: Film['size'], paint: (image: ImageData, t: number, now: number) => void): Film => ({
  size,
  draw({ cx, image }, t, now) {
    paint(image, t, now)
    cx.putImageData(image, 0, 0)
  },
})
const sheetOf = (suit: keyof typeof SHEETS) => painted([100, 140], (image, t) => sheet(suit, image, t))
const FILMS: Record<LiveKind, Film> = {
  swords: sheetOf('swords'), pentagrams: sheetOf('pentagrams'), cups: sheetOf('cups'), wands: sheetOf('wands'),
  tint: painted([100, 140], tint),
  sun: painted(SUN, (image, _, now) => sun(image, now)),
  tower: { size: TOWER, draw: (drawing, _, now) => tower(drawing, now) },
}
export const filmOf = (film: LiveKind | Film): Film => (typeof film === 'string' ? FILMS[film] : film)

// ---------- The clock ----------

const shown = new Map<HTMLCanvasElement, Film>()
/** Not drawn since they were put on screen, or since the films last stood still. */
const fresh = new Set<HTMLCanvasElement>()
/** Scrolled away: nothing is drawn there until they come back. */
const away = new Set<Element>()
let watcher: IntersectionObserver | null = null
const watch = () =>
  (watcher ??= new IntersectionObserver((changes) => {
    for (const { target, isIntersecting } of changes) {
      if (isIntersecting) away.delete(target)
      else away.add(target)
    }
  }))
let isRunning = false
let last = 0

function tick(now: number) {
  if (shown.size === 0) {
    isRunning = false
    return
  }
  const moves = level() === 2
  requestAnimationFrame(tick)
  const isDue = moves && now - last >= FRAME
  if (!isDue && fresh.size === 0) return
  if (isDue) last = now
  // New pictures join in with the frame the others are on.
  const at = moves ? last : 700
  const due = (isDue ? [...shown.keys()] : [...fresh]).filter((canvas) => fresh.has(canvas) || !away.has(canvas))
  const drawn = new Set<Film>()
  for (const canvas of due) {
    const film = shown.get(canvas)!
    const drawing = drawingOf(film)
    if (!drawn.has(film)) film.draw(drawing, moves ? (at / ROUND) % 1 : STILL, at)
    drawn.add(film)
    const cx = canvas.getContext('2d')!
    cx.clearRect(0, 0, canvas.width, canvas.height)
    cx.drawImage(drawing.canvas, 0, 0)
  }
  fresh.clear()
}

/** Keeps a picture moving for as long as it is on screen. Gives a way to end it. */
export function keepAlive(canvas: HTMLCanvasElement, film: Film): () => void {
  shown.set(canvas, film)
  fresh.add(canvas)
  if (typeof IntersectionObserver !== 'undefined') watch().observe(canvas)
  if (!isRunning) {
    isRunning = true
    requestAnimationFrame(tick)
  }
  return () => {
    watcher?.unobserve(canvas)
    away.delete(canvas)
    shown.delete(canvas)
    fresh.delete(canvas)
  }
}
