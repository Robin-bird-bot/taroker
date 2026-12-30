import type { Suit } from '../../engine/cards'
import { asset } from '../assets'
import { canvasSize, fitCanvas, paint, pixel } from './canvas'
import { alive, isSkipping, lasting, level, onStop } from './run'
import type { Spot } from './stage'

/*
 * Loose pixels: sparks, rings, falling paper and stars. Places are in screen pixels, as measured on the page.
 * Speeds and sizes are in the canvas's own, larger pixels.
 */

export const WHITE = '#fbf1de'
export const SUIT_COLORS: Record<Suit, string> = { swords: '#cfc8dc', cups: '#4a90ff', pentagrams: '#ff4a3d', wands: '#b06cff' }

/** Small pictures five pixels wide, one string for each row. */
export const MARKS = {
  swords: ['..#..', '.###.', '#####', '.###.', '..#..'],
  cups: ['.###.', '#####', '#####', '#####', '.###.'],
  pentagrams: ['..#..', '#####', '.###.', '.###.', '#...#'],
  wands: ['..#..', '..#..', '#####', '..#..', '..#..'],
  crown: ['#.#.#', '#.#.#', '#####', '#####', '.....'],
}
const SUIT_MARKS = ['swords', 'cups', 'pentagrams', 'wands'] as const
export type Mark = keyof typeof MARKS | 'any'

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  /** How fast it falls. */
  g: number
  age: number
  life: number
  color: string
  size: number
  mark?: string[]
  /** Paper that turns over as it falls: how fast, and where in the turn it starts. */
  flutter?: { speed: number; from: number }
  /** A bigger piece of a destroyed card, waiting to be gathered. */
  piece?: number
  /** A character's little picture, which sways as it falls: whose, and where in the swing it starts. */
  emblem?: { character: number; from: number }
}
interface Ring {
  x: number
  y: number
  color: string
  radius: number
  wide: number
  t: number
}

/** The most loose pixels at once. A phone keeps up with this many. */
const MOST = 700
let bits: Bit[] = []
let rings: Ring[] = []
onStop(() => {
  bits = []
  rings = []
})

const random = (from: number, to: number) => from + Math.random() * (to - from)
const one = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]

export interface Burst {
  n?: number
  colors?: string[]
  speed?: number
  /** How much of its speed goes upward. */
  up?: number
  mark?: Mark | null
  g?: number
  life?: number
  size?: number
  /** How wide the area is that they come from, in screen pixels. */
  spread?: number
}

/** Pixels flying out from a spot. */
export function burst([x, y]: Spot, { n = 12, colors = [WHITE], speed = 2.4, up = 1, mark = null, g = 0.12, life = 34, size = 2, spread = 0 }: Burst = {}) {
  const detail = level()
  if (!detail || isSkipping()) return
  fitCanvas()
  const p = pixel()
  const count = Math.round(detail === 1 ? n * 0.35 : n)
  for (let i = 0; i < count && bits.length < MOST; i++) {
    const angle = random(0, Math.PI * 2)
    const fast = speed * random(0.35, 1.15)
    bits.push({
      x: x / p + ((Math.random() - 0.5) * spread) / p,
      y: y / p,
      vx: Math.cos(angle) * fast,
      vy: Math.sin(angle) * fast - up,
      g,
      age: 0,
      life: life * random(0.6, 1.2),
      color: colors[i % colors.length],
      size: 1 + Math.floor(Math.random() * size),
      mark: mark && Math.random() < 0.45 ? MARKS[mark === 'any' ? one(SUIT_MARKS) : mark] : undefined,
    })
  }
  paint(drawBits)
}

/** One loose pixel, placed on the canvas itself. For drawings that throw off sparks as they go. */
export function spark(x: number, y: number, vx: number, vy: number, { g = 0.05, life = 24, color = WHITE, size = 2 } = {}) {
  if (!level() || isSkipping() || bits.length >= MOST) return
  bits.push({ x, y, vx, vy, g, age: 0, life, color, size })
  paint(drawBits)
}

/** A ring of pixels that grows and thins out. */
export function ring([x, y]: Spot, color: string, radius = 60, wide = 2) {
  if (level() < 2 || isSkipping()) return
  fitCanvas()
  rings.push({ x: x / pixel(), y: y / pixel(), color, radius, wide, t: 0 })
  paint(drawBits)
}

/** Does something again and again for a while. */
function during(ms: number, every: number, act: () => void) {
  const going = alive()
  const end = performance.now() + ms
  const again = () => {
    if (!going() || isSkipping() || performance.now() > end) return
    act()
    setTimeout(again, every)
  }
  again()
}

/** Suit marks falling from the top of the screen. */
export function rain(ms: number, colors: string[]) {
  if (level() < 2) return
  during(ms, 45, () => burst([Math.random() * window.innerWidth, -8], { n: 3, colors, speed: 0.7, up: -1.4, mark: 'any', g: 0.05, life: 130, size: 3, spread: 120 }))
}

/** Paper thrown up from a side of the screen, that flutters down. */
export function confetti([x, y]: Spot, n: number, colors: string[], toward: number) {
  const detail = level()
  if (!detail) return
  fitCanvas()
  const high = canvasSize().height / 300
  const count = Math.round(detail === 1 ? n * 0.3 : n)
  for (let i = 0; i < count && bits.length < MOST; i++) {
    const fast = random(3, 8) * high
    bits.push({
      x: x / pixel(), y: y / pixel(),
      vx: toward * fast * random(0.25, 1), vy: -fast * random(0.9, 1.6),
      g: 0.075 * high, age: 0, life: random(130, 220),
      color: colors[i % colors.length], size: 3,
      flutter: { speed: random(0.12, 0.28), from: random(0, 6) },
    })
  }
  paint(drawBits)
}
/** Paper falling from above. */
export function paperRain(ms: number, colors: string[]) {
  if (!level()) return
  during(ms, 45, () => {
    fitCanvas()
    for (let i = 0; i < (level() === 1 ? 1 : 3) && bits.length < MOST; i++) {
      bits.push({
        x: Math.random() * canvasSize().width, y: -4,
        vx: random(-0.4, 0.4), vy: random(0.5, 1.1),
        g: 0.012, age: 0, life: random(200, 290),
        color: one(colors), size: 3,
        flutter: { speed: random(0.1, 0.24), from: random(0, 6) },
      })
    }
    paint(drawBits)
  })
}

/** The little picture of each character, side by side, and how large one is. */
let emblems: HTMLImageElement | null = null
const EMBLEM = 21
/**
 * The winners' little pictures come down until this is ended, mostly beside the words in the middle. Gives a way to end it.
 * Calm effects have a third of them.
 */
export function emblemRain(characters: number[], isUpright: boolean): () => void {
  if (!level() || characters.length === 0) return () => {}
  emblems ??= Object.assign(new Image(), { src: asset('art/portraits/emblem-sheet.png') })
  const going = alive()
  let ended = false
  const again = () => {
    if (ended || !going() || !level()) return
    const isCalm = level() === 1
    fitCanvas()
    const { width, height } = canvasSize()
    if (bits.filter((bit) => bit.emblem).length < (isCalm ? 6 : 26)) {
      const across = Math.random()
      const aside = isUpright || Math.random() >= 0.8 ? across : across < 0.5 ? across * 0.62 : 1 - (1 - across) * 0.62
      bits.push({
        x: aside * width, y: -14, vx: 0, vy: random(0.95, 1.7), g: 0.004, age: 0, life: height * 1.25, color: WHITE, size: 1,
        emblem: { character: one(characters), from: random(0, 6) },
      })
      paint(drawBits)
    }
    setTimeout(again, (isCalm ? 520 : 150) * random(0.6, 1.4))
  }
  again()
  return () => {
    ended = true
    bits = bits.filter((bit) => !bit.emblem)
  }
}

/** Draws something by hand on the canvas for a while. `k` runs from 0 to 1. */
export function shot(ms: number, draw: (cx: CanvasRenderingContext2D, k: number) => void) {
  fitCanvas()
  const going = alive()
  const start = performance.now()
  const length = lasting(ms)
  paint((cx, now) => {
    const k = (now - start) / length
    if (!going() || isSkipping() || k >= 1) return false
    draw(cx, Math.max(0, k))
    return true
  })
}

/** Light that circles in to a point: something is about to appear there. */
export function rise([x, y]: Spot, ms: number) {
  if (!level()) return
  const p = pixel()
  shot(ms, (cx, k) => {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + k * 2.4
      const far = (1 - k) * (26 + (i % 4) * 7)
      const size = i % 3 ? 2 : 1
      cx.fillStyle = i % 2 ? '#ffd23a' : '#fff6d8'
      cx.fillRect(Math.round(x / p + Math.cos(angle) * far), Math.round(y / p + Math.sin(angle) * far * 0.8), size, size)
    }
  })
}

function drawBits(cx: CanvasRenderingContext2D, _now: number, step: number): boolean {
  rings = rings.filter((each) => (each.t += step / 22) < 1)
  for (const { x, y, color, radius, wide, t } of rings) {
    const reach = (1 - (1 - t) ** 3) * radius
    const count = Math.ceil(reach * 5) + 8
    const size = Math.max(1, Math.round(wide * (1 - t) * 2))
    cx.fillStyle = color
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      cx.fillRect(Math.round(x + Math.cos(angle) * reach), Math.round(y + Math.sin(angle) * reach), size, size)
    }
  }
  bits = bits.filter((bit) => (bit.age += step) < bit.life)
  for (const bit of bits) {
    bit.x += bit.vx * step
    bit.y += bit.vy * step
    bit.vy += bit.g * step
    bit.vx *= 0.985 ** step
    if (bit.piece !== undefined) {
      bit.vx *= 0.955 ** step
      bit.vy *= 0.955 ** step
    }
    // It flickers out at the end of its life.
    if (!bit.emblem && bit.age > bit.life * 0.75 && Math.floor(bit.age) % 2) continue
    cx.fillStyle = bit.color
    const x = Math.round(bit.x)
    const y = Math.round(bit.y)
    if (bit.flutter) {
      const facing = Math.cos(bit.age * bit.flutter.speed + bit.flutter.from)
      const wide = Math.max(1, Math.round(Math.abs(facing) * bit.size))
      if (bit.vy > 1) bit.vy *= 0.95 ** step
      bit.vx += Math.sin(bit.age * 0.05 + bit.flutter.from) * 0.012 * step
      cx.globalAlpha = facing < 0 ? 0.72 : 1
      cx.fillRect(x - (wide >> 1), y, wide, 2)
      cx.globalAlpha = 1
    } else if (bit.emblem) {
      const sway = Math.round(Math.sin(bit.age * 0.045 + bit.emblem.from) * 7)
      if (emblems?.complete) cx.drawImage(emblems, bit.emblem.character * EMBLEM, 0, EMBLEM, EMBLEM, x + sway - 10, y - 10, EMBLEM, EMBLEM)
    } else if (bit.mark) {
      bit.mark.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] === '#') cx.fillRect(x + i - 2, y + j - 2, 1, 1)
      })
    } else cx.fillRect(x, y, bit.size, bit.size)
  }
  return bits.length > 0 || rings.length > 0
}

// ---------- A destroyed card, in pieces ----------

let lastPiece = 0
/** Throws out a few bigger pieces that hang in the air until `gather` takes them. Gives a number to gather them by. */
export function scatter([x, y]: Spot, wide: number, weight: number, ink: string): number {
  const detail = level()
  if (!detail || isSkipping()) return 0
  fitCanvas()
  const p = pixel()
  const piece = ++lastPiece
  const count = Math.round((7 + weight * 9) * (detail === 1 ? 0.6 : 1))
  for (let i = 0; i < count; i++) {
    const angle = ((i + Math.random() * 0.7) / count) * Math.PI * 2
    const fast = (1.5 + weight * 2.6) * random(0.65, 1.25)
    bits.push({
      x: x / p + (Math.cos(angle) * wide * 0.2) / p, y: y / p + (Math.sin(angle) * wide * 0.25) / p,
      vx: Math.cos(angle) * fast, vy: Math.sin(angle) * fast - 0.5,
      g: 0.015, age: 0, life: 9999, color: i % 3 ? WHITE : ink, size: 3, piece,
    })
  }
  paint(drawBits)
  return piece
}
/** The pieces fly to a place, each on its own bend, with a short tail. */
export function gather(piece: number, [x, y]: Spot, wide: number) {
  const p = pixel()
  const mine = bits.filter((bit) => bit.piece === piece)
  bits = bits.filter((bit) => bit.piece !== piece)
  mine.forEach((bit, i) => {
    const from = { x: bit.x, y: bit.y }
    const dx = (x + (Math.random() - 0.5) * wide * 0.5) / p - from.x
    const dy = (y + (Math.random() - 0.5) * wide * 0.5) / p - from.y
    const long = Math.hypot(dx, dy) || 1
    const aside = (i % 2 ? 1 : -1) * random(10, 26)
    const wait = ((i / mine.length) * 130) / 430
    const at = (k: number): Spot => {
      const e = k * k * (1.6 - 0.6 * k)
      const bow = Math.sin(Math.PI * e) * aside
      return [from.x + dx * e - (dy / long) * bow, from.y + dy * e + (dx / long) * bow]
    }
    shot(430, (cx, t) => {
      const k = Math.max(0, Math.min(1, (t - wait) / (1 - wait)))
      cx.fillStyle = bit.color
      for (let j = 0; j < 3; j++) {
        const [px, py] = at(Math.max(0, k - j * 0.045))
        cx.fillRect(Math.round(px), Math.round(py), 3 - j, 3 - j)
      }
    })
  })
}

/** Small stars twinkling in and out around some words, for as long as they are up. Gives a way to end them. */
export function twinkles(word: HTMLElement): () => void {
  const colors = ['#fff6d8', WHITE, '#f2b632', '#7fd6c2', '#6aa7ff', '#ff9ac8']
  const going = alive()
  const start = performance.now()
  const twinkle = () => {
    const p = pixel()
    const { left, top, width, height } = word.getBoundingClientRect()
    const screen = canvasSize()
    const [cx, cy] = [(left + width / 2) / p, (top + height / 2) / p]
    const [w, h] = [width / p, height / p]
    const rx = Math.min(screen.width * 0.48, w * 0.82)
    const ry = Math.min(screen.height * 0.4, h * (h > w * 0.4 ? 1.15 : 2))
    let x = 0
    let y = 0
    // Around the words, rarely on them.
    for (let i = 0; i < 9; i++) {
      const angle = random(0, Math.PI * 2)
      const far = Math.sqrt(Math.random())
      x = Math.round(cx + Math.cos(angle) * far * rx)
      y = Math.round(cy + Math.sin(angle) * far * ry)
      if (Math.abs(x - cx) >= w * 0.5 || Math.abs(y - cy) >= h * 0.42) break
    }
    const size = Math.random()
    const reach = size > 0.86 ? 8 : size > 0.5 ? 5 : 3
    const color = one(colors)
    const twice = Math.random() < 0.5
    shot(random(620, 1320), (pen, k) => {
      const bright = Math.sin(Math.PI * k) * (twice ? 0.72 + 0.28 * Math.cos(k * 25) : 1)
      if (bright < 0.12) return
      const arm = Math.round(reach * bright)
      pen.fillStyle = color
      pen.fillRect(x - arm, y, arm * 2 + 1, 1)
      pen.fillRect(x, y - arm, 1, arm * 2 + 1)
      if (arm <= 2) return
      const heart = arm > 5 ? 2 : 1
      pen.fillRect(x - heart, y - heart, heart * 2 + 1, heart * 2 + 1)
      pen.fillStyle = '#fff'
      pen.fillRect(x - (heart >> 1), y - (heart >> 1), (heart >> 1) * 2 + 1, (heart >> 1) * 2 + 1)
    })
  }
  let ended = false
  const again = () => {
    if (ended || !going() || !word.isConnected || !level()) return
    const early = performance.now() - start < lasting(900)
    twinkle()
    if (early && level() > 1) twinkle()
    setTimeout(again, (early ? 40 : 62) * (level() === 1 ? 3 : 1))
  }
  fitCanvas()
  again()
  return () => void (ended = true)
}
