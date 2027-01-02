import type { Game } from '../../data'
import { SKIES } from '../../data/skies'
import { cloudAt, grain, RAGGED } from '../feel/sky'
import { level } from '../feel/run'
import { screenFor, type Shape } from '../table/screen'

/*
 * One picture holds both worlds: Taroker's purple night and Warot's fire, with a slanted line between them. It is painted
 * small and shown enlarged, so it stays pixel art. One canvas lies behind the characters and one in front of them.
 * From `worlds` in design/feel/main-menus.js.
 */

const NIGHT = ['#0a0618', '#120a2a', '#1c0f42', '#2a1660', '#3c1f80', '#52299c', '#6d38b8', '#8f52d0']
const FIRE = ['#090204', '#16050a', '#27080c', '#3c0c0e', '#571311', '#7a1c14', '#a32d18', '#d04a1c']

type Brush = CanvasRenderingContext2D
const TURN = Math.PI * 2

// ---------- Skies that stand still ----------

/** A picture in a few flat colours, mixed with a pattern of dots. `at` says how bright each spot is, in steps. */
export function painted(width: number, height: number, colors: string[], at: (x: number, y: number) => number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const cx = canvas.getContext('2d')!
  const picture = cx.createImageData(width, height)
  const parts = colors.map((color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)))
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const step = Math.floor(at(x, y) + RAGGED[(y & 3) * 4 + (x & 3)] + 1 / 32)
      picture.data.set([...parts[Math.max(0, Math.min(parts.length - 1, step))], 255], i)
    }
  }
  cx.putImageData(picture, 0, 0)
  return canvas
}
/** Clouds with some detail in them. */
export const clouds = (x: number, y: number) => 0.55 * cloudAt(x, y) + 0.3 * cloudAt(x * 2.1 + 7, y * 2.1) + 0.15 * cloudAt(x * 4.3, y * 4.3 + 3)

/** The last ones made, by what they show and their size. */
const skies = new Map<string, HTMLCanvasElement>()
function sky(name: 'night' | 'fire' | 'behind', width: number, height: number): HTMLCanvasElement {
  const key = `${name} ${width} ${height}`
  const known = skies.get(key)
  if (known) return known
  const made = painted(width, height, name === 'night' ? NIGHT : FIRE, (left, top) => {
    const [x, y] = [left / height, top / height]
    if (name !== 'night') return 0.5 + y ** 1.5 * (name === 'behind' ? 2.9 : 5.4) + (clouds(x * 2.6 + 5, y * 4.2) - 0.42) * 4.4 * (0.5 + y)
    // The Milky Way lies across it.
    const band = (x - 0.72 + (y - 0.5) * 0.75) / 0.34
    return 0.5 + y * 2.1 + Math.exp(-band * band) * (clouds(x * 4.2 + 3, y * 4.2) * 5.2 - 1.1) + (clouds(x * 2.4 + 20, y * 2.4 + 9) - 0.5) * 1.7
  })
  // Turning a phone back and forth needs no more than these.
  if (skies.size >= 6) skies.delete(skies.keys().next().value!)
  skies.set(key, made)
  return made
}

// ---------- Drawing in small pixels ----------

function line(cx: Brush, x0: number, y0: number, x1: number, y1: number, along = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= steps * along; i++) cx.fillRect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), 1, 1)
}
/** With `dashes` it is broken into so many pieces, turned by `angle`. */
function circle(cx: Brush, x: number, y: number, radius: number, angle = 0, dashes = 0) {
  const steps = Math.max(12, Math.ceil(radius * 7))
  let last = ''
  for (let i = 0; i < steps; i++) {
    if (dashes && Math.floor((i / steps + angle / TURN) * dashes * 2) % 2) continue
    const [left, top] = [Math.round(x + Math.cos((i / steps) * TURN) * radius), Math.round(y + Math.sin((i / steps) * TURN) * radius)]
    if (last === (last = `${left} ${top}`)) continue
    cx.fillRect(left, top, 1, 1)
  }
}
/** A plus of light, `reach` pixels each way. */
function gleam(cx: Brush, x: number, y: number, reach = 1) {
  cx.fillRect(x - reach, y, reach * 2 + 1, 1)
  cx.fillRect(x, y - reach, 1, reach * 2 + 1)
}
/** Four single pixels around a spot. */
const corners = (cx: Brush, x: number, y: number, away: number) => {
  for (const [a, b] of [[-away, 0], [away, 0], [0, -away], [0, away]]) cx.fillRect(x + a, y + b, 1, 1)
}

/** Behind Taroker's character: rings, a star with seven points and twelve marks that turn against each other. */
function starRing(cx: Brush, x: number, y: number, size: number, t: number, open: number) {
  const radius = size * (1 - (1 - open) ** 3)
  const angle = t * 0.09
  const spot = (turn: number, far: number) => [x + Math.cos(turn) * radius * far, y + Math.sin(turn) * radius * far] as const
  const paint = (color: string, alpha: number) => Object.assign(cx, { fillStyle: color, globalAlpha: alpha })
  paint('#a77bf5', 0.34)
  circle(cx, x, y, radius)
  circle(cx, x, y, radius - 2)
  paint('#c7a2ff', 0.8)
  circle(cx, x, y, radius * 0.9, -angle * 1.6, 36)
  paint('#a77bf5', 0.55)
  circle(cx, x, y, radius * 0.72)
  for (let i = 0; i < 7; i++) line(cx, ...spot((i / 7) * TURN - angle, 0.72), ...spot(((i + 3) / 7) * TURN - angle, 0.72), open)
  for (let i = 0; i < 12; i++) {
    const [left, top] = spot((i / 12) * TURN + angle, 0.81).map(Math.round)
    paint(i % 3 ? '#c7a2ff' : '#ffffff', 0.95)
    gleam(cx, left, top, i % 3 ? 1 : 3)
    if (i % 3 === 0) cx.fillRect(left - 1, top - 1, 3, 3)
  }
  cx.globalAlpha = 1
}
/** Behind Warot's character: a wheel of swords, hot at the points. */
function swordRing(cx: Brush, x: number, y: number, size: number, t: number, open: number) {
  const radius = size * (1 - (1 - open) ** 3)
  const angle = t * 0.07
  cx.globalAlpha = 0.75
  cx.fillStyle = '#8a1c12'
  circle(cx, x, y, radius * 0.5)
  circle(cx, x, y, radius * 0.5 - 2)
  cx.fillStyle = '#c2361a'
  circle(cx, x, y, radius * 0.56, angle * 2, 24)
  cx.globalAlpha = 0.9
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * TURN + angle
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const long = (i % 2 ? 0.9 : 1.02) * radius
    const hot = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 2)
    /** From one spot to another: how far out, and how far to the side. */
    const cut = (color: string, far0: number, side0: number, far1: number, side1: number) => {
      cx.fillStyle = color
      line(cx, x + c * far0 - s * side0, y + s * far0 + c * side0, x + c * far1 - s * side1, y + s * far1 + c * side1)
    }
    for (let side = -2; side <= 2; side++) cut('#7a1c14', radius * 0.6, side, long - Math.abs(side) * 2.4, side)
    cut(hot > 0.6 ? '#ff8a26' : '#ea5a1c', radius * 0.6, 0, long, 0)
    cut(hot > 0.6 ? '#ff8a26' : '#ea5a1c', radius * 0.6, 1, long - 3, 1)
    cut('#ffb640', long - radius * 0.13 * (0.6 + hot), 0, long, 0)
    cut('#c2361a', radius * 0.6, -5, radius * 0.6, 5)
    cut('#c2361a', radius * 0.52, 0, radius * 0.6, 0)
  }
  cx.globalAlpha = 1
}

/** Where Constellations appear, as left, top, width and height in parts of the screen. */
const PLACES: Record<Shape, number[][]> = {
  computer: [[0.03, 0.27, 0.15, 0.25], [0.31, 0.3, 0.13, 0.22], [0.62, 0.27, 0.12, 0.2], [0.82, 0.3, 0.15, 0.26]],
  sideways: [[0.03, 0.26, 0.14, 0.3], [0.31, 0.3, 0.12, 0.26], [0.62, 0.26, 0.12, 0.26], [0.83, 0.28, 0.14, 0.3]],
  upright: [[0.06, 0.05, 0.3, 0.12], [0.63, 0.18, 0.31, 0.13], [0.05, 0.27, 0.28, 0.12], [0.6, 0.37, 0.3, 0.1]],
}
const SHOWN = ['orion', 'taurus', 'leo', 'lyra', 'scorpius', 'ursa-major', 'cassiopeia', 'pegasus', 'gemini', 'sagittarius', 'andromeda', 'crux'].flatMap(
  (id) => SKIES.find((each) => each.id === id && each.tier === 'basic') ?? [],
)
/** Each is there for so long, in seconds, and its last ones are spent fading. */
const SHOWN_FOR = 17

/** Stars, and Constellations that draw themselves star by star and fade. Now and then one falls. */
function stars(cx: Brush, width: number, height: number, shape: Shape, t: number) {
  const many = Math.min(170, Math.max(20, Math.round((width * height * 1.7) / 1000)))
  cx.fillStyle = '#e6d6ff'
  for (let i = 0; i < many; i++) {
    const bright = Math.sin(t * (0.6 + grain(i, 3)) + i * 2.1)
    if (bright < -0.6) continue
    cx.globalAlpha = Math.min(1, (0.18 + 0.5 * grain(i, 4)) * (bright > 0.93 ? 1.6 : 1))
    const size = i % 23 ? 1 : 2
    cx.fillRect(Math.round(grain(i, 1) * width), Math.round(grain(i, 2) * height), size, size)
  }
  PLACES[shape].forEach(([left, top, across, down], i) => {
    const since = t + 3 + i * 4.7
    const now = since % SHOWN_FOR
    const { stars: spots, lines } = SHOWN[(Math.floor(since / SHOWN_FOR) * 5 + i * 3) % SHOWN.length]
    const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
    const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
    const [wide, high] = [Math.max(...xs) - x0 || 1, Math.max(...ys) - y0 || 1]
    const scale = Math.min((across * width) / wide, (down * height) / high)
    const [ox, oy] = [left * width + (across * width - wide * scale) / 2, top * height + (down * height - high * scale) / 2]
    const at = spots.map(([x, y]) => [ox + (x - x0) * scale, oy + (y - y0) * scale] as const)
    const fade = now > 14 ? Math.max(0, 1 - (now - 14) / 2.4) : 1
    cx.fillStyle = '#a98af2'
    cx.globalAlpha = 0.62 * fade
    lines.forEach(([from, to], j) => {
      const along = Math.min(1, Math.max(0, (now - j * 0.2) / 0.5))
      if (along) line(cx, ...at[from], ...at[to], along)
    })
    at.forEach((spot, j) => {
      if (now < j * 0.13) return
      const [x, y] = spot.map(Math.round)
      cx.globalAlpha = fade * (Math.sin(t * 2 + j * 1.9) > 0.8 ? 0.6 : 1)
      cx.fillStyle = '#ffffff'
      gleam(cx, x, y)
      if (spots[j][2] <= 2) return
      cx.fillStyle = '#d9c2ff'
      corners(cx, x, y, 2)
    })
  })
  const since = t % 7.5
  if (since < 0.8) {
    const which = Math.floor(t / 7.5)
    const [x, y] = [width * (0.1 + 0.75 * grain(which, 3)), height * (0.04 + 0.25 * grain(which, 8))]
    for (let i = 0; i < 15; i++) {
      const far = (since / 0.8) * height * 0.42 - i * 2.2
      if (far < 0) continue
      cx.globalAlpha = (1 - i / 15) * (1 - since / 0.9)
      cx.fillStyle = i < 3 ? '#ffffff' : '#c7a2ff'
      cx.fillRect(Math.round(x + far), Math.round(y + far * 0.5), i < 4 ? 2 : 1, 1)
    }
  }
  cx.globalAlpha = 1
}

/** One arrow on its way down. The near ones are bigger and brighter. `along` runs from 0 to 1. */
function arrow(cx: Brush, width: number, height: number, id: number, near: number, along: number) {
  const size = near > 0.72 ? 2 : near > 0.38 ? 1 : 0
  const long = [11, 17, 25][size]
  const across = height * (0.5 + 0.12 * grain(id, 1))
  const fall = height * 1.12 + 30
  const x = width * (grain(id, 2) * 1.15) - across * 0.55 + across * along
  const y = -18 + fall * (along * 0.7 + along * along * 0.3)
  const down = fall * (0.7 + 0.6 * along)
  const reach = Math.hypot(across, down)
  const [u, v] = [across / reach, down / reach]
  /** From one spot of the arrow to another: how far behind its point, and how far to the side. */
  const cut = (color: string, back0: number, side0: number, back1: number, side1: number, alpha = 1) => {
    cx.globalAlpha = alpha
    cx.fillStyle = color
    line(cx, x - u * back0 - v * side0, y - v * back0 + u * side0, x - u * back1 - v * side1, y - v * back1 + u * side1)
  }
  cut('#ea5a1c', long, 0, long * 2.1, 0, size === 2 ? 0.4 : 0.25)
  cut(['#571311', '#7a2a14', '#a8451c'][size], 0, 0, long, 0)
  if (size) cut(size === 2 ? '#5a1a0c' : '#3f0f0a', 2, 1, long, 1)
  const [head, feather] = [['#d0451c', '#ffb640', '#ffe7a8'][size], ['#8f2a18', '#e07a48', '#fff0d8'][size]]
  const [tall, wide] = [[2.5, 4, 6][size], [1.4, 2, 3][size]]
  cut(head, 0, 0, tall, 0)
  for (const side of [-1, 1]) {
    cut(head, tall, 0, 0, side * wide)
    if (size === 2) cut(head, tall - 1, 1, side * 1.6, 0)
  }
  for (let i = 0; i < (size === 2 ? 3 : 2); i++) {
    const back = long - i * 2.4
    for (const side of [-1, 1]) cut(feather, back + tall * 0.6, side * wide, back - tall * 0.5, 0)
  }
  cx.globalAlpha = 1
}
/** Every few seconds a volley comes down across the sky, and a single arrow between two of them. */
export function volley(cx: Brush, width: number, height: number, shape: Shape, t: number, every: number) {
  const which = Math.floor(t / every)
  const now = t % every
  const shoot = (id: number, start: number, near: number) => {
    const along = (now - start) / (near > 0.72 ? 1.05 : near > 0.38 ? 1.35 : 1.7)
    if (along > 0 && along < 1) arrow(cx, width, height, id, near, along)
  }
  const many = Math.round((shape === 'upright' ? 10 : 16) + grain(which, 4) * 8)
  for (let i = 0; i < many; i++) shoot(which * 31 + i, 0.5 + grain(which * 7 + i, 3) * 1.7, grain(which * 5 + i, 6))
  shoot(which * 31 + 29, every * 0.55 + grain(which, 9) * every * 0.2, 0.5 + grain(which, 11) * 0.3)
}

// ---------- The whole picture ----------

/** Where the line is: in the middle, all the way over for Taroker, or all the way over for Warot. */
export const MIDDLE = 0.5
export const lineFor = (game: Game) => (game === 'taroker' ? 1.12 : -0.12)
/** What can be steered: the line, how far down the sky goes, and how far the ring behind a character is open. */
interface Steered {
  line: number
  base: number
  ring: number
}
export interface World {
  set(what: Partial<Steered> & { ringAt?: number; ringSize?: number }): void
  /** Moves something there. Done at once without effects. */
  go(what: keyof Steered, to: number, ms: number, ease?: (k: number) => number): Promise<void>
  /** The shape of one side, for the buttons that lie over it. */
  clip(game: Game): string
  /** Told whenever the line has moved, or the picture has another size. */
  onLine: (() => void) | null
  stop(): void
}

const gentle = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
/** It is drawn 16 times a second, as pixel art should be. */
const STEP = 62

/** Something that rises: an ember of the fire. */
interface Ember {
  x: number
  y: number
  speed: number
  sway: number
  wide: number
  color: number
  isNear: boolean
  life: number
}

/** Paints into two canvases, or into one for the space behind Warot's table, which is quieter. While nobody sees it, it rests. */
export function paintWorlds(back: HTMLCanvasElement, front: HTMLCanvasElement | null, start: number, isSeen = () => true): World {
  const [cx, near] = [back.getContext('2d')!, front?.getContext('2d') ?? null]
  const box = back.parentElement!
  const now: Steered = { line: start, base: 1, ring: 0 }
  let [ringAt, ringSize] = [0.48, 0.28]
  let [width, height, pixel] = [0, 0, 2]
  let shape: Shape = 'computer'
  let embers: Ember[] = []
  let motes: { x: number; y: number; speed: number; phase: number; isNear: boolean }[] = []
  const turns: { what: keyof Steered; from: number; to: number; ms: number; at: number; ease: (k: number) => number; done: () => void }[] = []
  const began = performance.now() - 4000
  let [last, lastStep] = [0, 0]
  let isPainted = false
  let isGone = false
  let frame = 0

  const spark = (somewhere = false): Ember => ({
    x: Math.random() * width,
    y: somewhere ? Math.random() * height * now.base : height * now.base + 2,
    speed: height * (0.06 + Math.random() * 0.2),
    sway: Math.random() * TURN,
    wide: 4 + Math.random() * 9,
    color: Math.random(),
    isNear: Math.random() < 0.2,
    life: height * (0.35 + Math.random() * 0.65),
  })
  function fit() {
    const [w, h] = [box.clientWidth, box.clientHeight]
    if (!w || !h) return
    shape = screenFor(w, h).shape
    pixel = shape === 'computer' ? Math.max(2, Math.round(w / 480)) : 2
    const size = [Math.ceil(w / pixel), Math.ceil(h / pixel)]
    if (size[0] === width && size[1] === height) return
    ;[width, height] = size
    for (const canvas of [back, front]) {
      if (!canvas) continue
      Object.assign(canvas, { width, height })
      Object.assign(canvas.style, { width: `${width * pixel}px`, height: `${height * pixel}px` })
    }
    embers = Array.from({ length: Math.round((width * height) / 520) }, () => spark(true))
    motes = Array.from({ length: Math.round((width * height) / 3400) }, (_, i) => ({ x: Math.random() * width, y: Math.random() * height, speed: 2 + Math.random() * 5, phase: Math.random() * 6, isNear: i % 5 === 0 }))
    isPainted = false
    api.onLine?.()
  }
  /** The two ends of the line, in small pixels. Taroker's side comes first: left of it, or above it on an upright phone. */
  const ends = (): [number, number][] =>
    shape === 'upright' ? [[0, height * (now.line + 0.06)], [width, height * (now.line - 0.06)]] : [[width * (now.line + 0.085), 0], [width * (now.line - 0.085), height]]
  /** Only draws on one side of the line from here on, until `restore`. */
  function keepTo(brush: Brush, game: Game) {
    const far = game === 'warot'
    brush.beginPath()
    for (const [x, y] of ends()) brush.lineTo(x, y)
    if (shape === 'upright') {
      brush.lineTo(width, far ? height : 0)
      brush.lineTo(0, far ? height : 0)
    } else {
      brush.lineTo(far ? width : 0, height)
      brush.lineTo(far ? width : 0, 0)
    }
    brush.closePath()
    brush.clip()
  }

  function rise(seconds: number, floor: number) {
    for (const [i, ember] of embers.entries()) {
      ember.y -= ember.speed * seconds
      ember.sway += seconds * 1.7
      ember.life -= ember.speed * seconds
      if (ember.y < -3 || ember.life < 0) embers[i] = spark()
      if (ember.y > floor) continue
      const [x, y] = [Math.round(ember.x + Math.sin(ember.sway) * ember.wide), Math.round(ember.y)]
      const heat = ember.life / (height * 0.5)
      if (Math.sin(ember.sway * 5 + ember.color * 20) < -0.75) continue
      const brush = ember.isNear && near ? near : cx
      const size = ember.isNear && heat > 0.45 ? 2 : 1
      brush.globalAlpha = heat < 0.25 ? 0.6 : 1
      brush.fillStyle = heat > 0.8 ? '#ffe07c' : heat > 0.5 ? '#ffb640' : heat > 0.28 ? '#ff7a22' : '#a32d18'
      brush.fillRect(x, y, size, size)
      if (size === 1) continue
      brush.fillStyle = '#c2361a'
      brush.fillRect(x, y + 2, 2, 1)
      brush.globalAlpha = 0.6
      brush.fillRect(x, y + 3, 1, 2)
    }
  }
  function drift(seconds: number, t: number, floor: number) {
    for (const mote of motes) {
      mote.y -= mote.speed * seconds
      if (mote.y < -4) Object.assign(mote, { y: height + 3, x: Math.random() * width })
      const [x, y] = [Math.round(mote.x + Math.sin(t * 0.6 + mote.phase) * 5), Math.round(mote.y)]
      const bright = Math.sin(t * 2.4 + mote.phase * 3)
      if (bright < -0.2 || (y > floor && now.base < 1)) continue
      const brush = mote.isNear && near ? near : cx
      brush.fillStyle = bright > 0.6 ? '#ffffff' : '#c7a2ff'
      brush.fillRect(x, y, 1, 1)
      if (bright > 0.45) gleam(brush, x, y)
      if (!mote.isNear || bright <= 0.75) continue
      brush.fillStyle = '#a77bf5'
      corners(brush, x, y, 2)
    }
  }
  /** The line itself: starlight on one side, fire on the other. */
  function border(brush: Brush, t: number) {
    const [[ax, ay], [bx, by]] = ends()
    const isFlat = shape === 'upright'
    const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)))
    const beat = Math.floor(t * 14)
    for (let i = 0; i <= steps; i++) {
      const [x, y] = [Math.round(ax + ((bx - ax) * i) / steps), Math.round(ay + ((by - ay) * i) / steps)]
      const [luck, more] = [grain(i, beat), grain(i * 3, beat >> 1)]
      /** `away` from the line, toward Warot, and so many pixels thick. */
      const dot = (color: string, away: number, thick: number) => {
        brush.fillStyle = color
        if (isFlat) brush.fillRect(x, y + away, 1, thick)
        else brush.fillRect(x + away, y, thick, 1)
      }
      dot('#fff6e6', 0, 2)
      dot('#c7a2ff', -1, 1)
      dot('#7f45dd', -3, 2)
      dot('#ffb640', 2, 1)
      dot('#ea5a1c', 3, 1 + Math.floor(more * (isFlat ? 2 : 3)))
      if (luck > 0.93) {
        brush.fillStyle = luck > 0.97 ? '#ffe07c' : '#ff8a26'
        brush.fillRect(x + (isFlat ? 0 : 2 + Math.floor(more * 6)), y + (isFlat ? 2 + Math.floor(more * 4) : -Math.floor(more * 5)), 1, 2)
      } else if (luck < 0.022) {
        brush.fillStyle = '#ffffff'
        gleam(brush, x - (isFlat ? 0 : 3 + Math.floor(more * 7)), y - (isFlat ? 3 + Math.floor(more * 6) : 0))
      }
    }
  }
  function paint(time: number) {
    const t = (time - began) / 1000
    const seconds = Math.min(0.12, (time - last) / 1000)
    last = time
    const isNight = now.line > -0.1
    const isFire = now.line < 1.1
    const floor = height * now.base
    const brushes = near ? [cx, near] : [cx]
    /** Draws on one side of the line, or everywhere if that side is all there is. */
    const on = (game: Game, draw: () => void) => {
      for (const brush of brushes) {
        brush.save()
        if (isNight && isFire) keepTo(brush, game)
      }
      draw()
      for (const brush of brushes) {
        brush.restore()
        brush.globalAlpha = 1
      }
    }
    cx.globalAlpha = 1
    near?.clearRect(0, 0, width, height)
    if (isNight) {
      cx.drawImage(sky('night', width, height), 0, 0)
      stars(cx, width, height, shape, t)
      if (now.ring) starRing(cx, width / 2, height * ringAt, height * ringSize, t, now.ring)
    }
    if (isFire) {
      on('warot', () => {
        cx.drawImage(sky(near ? 'fire' : 'behind', width, height), 0, 0)
        if (now.ring) swordRing(cx, width / 2, height * ringAt, height * ringSize, t, now.ring)
        volley(cx, width, floor, shape, t, near ? 9 : 15)
        rise(seconds, floor)
      })
    }
    if (isNight) on('taroker', () => drift(seconds, t, floor))
    if (isNight && isFire && near) border(near, t)
  }

  function loop(time: number) {
    if (isGone) return
    frame = requestAnimationFrame(loop)
    if (!isSeen() && turns.length === 0) return
    const isMoving = turns.length > 0
    for (const turn of [...turns]) {
      const k = Math.min(1, (time - turn.at) / turn.ms)
      now[turn.what] = turn.from + (turn.to - turn.from) * turn.ease(Math.max(0, k))
      if (k < 1) continue
      turns.splice(turns.indexOf(turn), 1)
      turn.done()
    }
    if (isMoving) api.onLine?.()
    const isDue = time - lastStep >= STEP
    if (!isDue && !isMoving) return
    if (isDue) lastStep = time
    fit()
    if (!width || (level() === 0 && isPainted && !isMoving)) return
    paint(time)
    isPainted = true
  }

  const api: World = {
    onLine: null,
    set({ ringAt: at, ringSize: size, ...what }) {
      Object.assign(now, what)
      ringAt = at ?? ringAt
      ringSize = size ?? ringSize
      isPainted = false
      api.onLine?.()
    },
    go: (what, to, ms, ease = gentle) =>
      new Promise((done) => {
        // A new way there takes the place of the last one.
        for (const turn of turns.filter((each) => each.what === what)) {
          turns.splice(turns.indexOf(turn), 1)
          turn.done()
        }
        if (level() === 0) {
          api.set({ [what]: to })
          return done()
        }
        turns.push({ what, from: now[what], to, ms, at: performance.now(), ease, done })
      }),
    clip(game) {
      const [a, b] = ends().map(([x, y]) => `${(x * pixel).toFixed(1)}px ${(y * pixel).toFixed(1)}px`)
      const far = game === 'warot' ? '100%' : '0'
      return shape === 'upright' ? `polygon(${a}, ${b}, 100% ${far}, 0 ${far})` : `polygon(${a}, ${b}, ${far} 100%, ${far} 0)`
    },
    stop() {
      isGone = true
      cancelAnimationFrame(frame)
      for (const turn of turns.splice(0)) turn.done()
    },
  }
  fit()
  frame = requestAnimationFrame(loop)
  return api
}
