import type { Pen } from '../shapes'
import { grain } from '../sky'
import { living, rgbOf, type Rgb } from '../texture'
import { idOf, lookOf, type Dye } from './dyes'
import { bolt, comesAndGoes, CONSTELLATIONS, constellation, smokeAt, stepAt } from './films'
import { inGlyph, TILE, TURN, waves, wrap } from './patterns'

/*
 * The banner of whoever wins, in their special colour or in their plain one: cloth that moves, and a picture on it. From
 * design/feel/name-colors.js and name-colors-warot.js.
 */

export const BANNER = { wide: 36, tall: 66 }
const { wide: W, tall: H } = BANNER
/** The cloth ends in two points. */
const endOf = (x: number) => H - 1 - Math.round(11 * (1 - Math.abs((2 * x) / (W - 1) - 1)))

/** Where small things fly, and how fast. */
const MOTES = Array.from({ length: 22 }, (_, i) => ({ x: grain(i, 1) * W, y: grain(i, 2) * H, size: grain(i, 3) }))

/** One moment of a banner. */
interface Moment {
  /** In seconds. */
  t: number
  tones: readonly string[]
  /** Between the dark and the light end of the tones. */
  mixed: (bright: number) => Rgb
}
/** The cloth itself. `fold`: how much light falls on this fold, from 0 to 1. */
type Cloth = (x: number, y: number, fold: number, now: Moment) => readonly number[]
type Put = (x: number, y: number, color: string, opacity?: number) => void
/** What is on it. It never covers the seam. */
type Sign = (put: Put, now: Moment, pen: Pen) => void

const scaled = (color: readonly number[], by: number) => color.map((part) => part * by)
function stroke(put: Put, x0: number, y0: number, x1: number, y1: number, color: string) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= steps; i++) put(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color)
}

// ---------- Fire: drawn into the cloth ----------

const TONGUES = [[3, 6, 38, 3.1], [10, 6.5, 55, 2.3], [18, 8, 46, 2.9], [25, 6.5, 58, 2.1], [33, 6, 40, 3.4], [14, 4, 62, 1.8], [6, 9, 24, 3.7], [18, 13, 20, 2.6], [29, 9, 26, 3.2]]
const FLAMES = ['#6a1206', '#b82408', '#e84e0e', '#ff8420', '#ffb838', '#ffe07a', '#fff8d0'].map(rgbOf)
let heat: { at: number; places: Float32Array } = { at: NaN, places: new Float32Array(W * H) }
function heatAt(t: number) {
  if (heat.at === t) return heat.places
  const places = heat.places.fill(0)
  heat = { at: t, places }
  TONGUES.forEach(([x, wide, high, fast], n) => {
    const tall = high * (0.84 + 0.16 * Math.sin(t * fast + n * 2.1) + 0.07 * Math.sin(t * fast * 2.7 + n))
    const foot = x + Math.sin(t * 0.9 + n * 1.3) * 1.6
    for (let y = 0; y < tall; y++) {
      const up = y / tall
      const middle = foot + Math.sin(y * 0.15 - t * 4.6 + n * 1.7) * y * 0.075 + Math.sin(y * 0.38 - t * 7 + n) * up * 1.1
      const half = wide * (1 - up) ** 0.72 * (1 + 0.22 * Math.sin(y * 0.3 - t * 5 + n))
      for (let i = Math.max(0, Math.ceil(middle - half)); i <= Math.min(W - 1, middle + half); i++) {
        const row = H - 1 - y - Math.round(4 * (1 - Math.abs((2 * i) / (W - 1) - 1)))
        if (row < 0) continue
        const hot = (1 - up) * 0.78 + 0.34 * (1 - Math.abs(i - middle) / Math.max(1, half)) * (1 - up * 0.5)
        places[row * W + i] = Math.max(places[row * W + i], hot)
      }
    }
  })
  return places
}

const SMOKE = ['#050103', '#140307', '#2a060c', '#48090f', '#6e0f18', '#9a1a24'].map(rgbOf)
/** Lightning inside the smoke: how bright it is just now. */
const flashAt = (t: number) => (t % 2.3 >= 0.3 ? 0 : t % 2.3 < 0.08 || (t % 2.3 > 0.14 && t % 2.3 < 0.2) ? 1 : 0.35)

const CLOTHS: Record<string, Cloth> = {
  fiery(x, y, fold, { t }) {
    const hot = heatAt(t)[y * W + x]
    return hot > 0 ? FLAMES[Math.min(6, Math.floor(hot * 7))] : [30 + 14 * fold, 8 + 4 * fold, 5]
  },
  corrupted(x, y, _, { t }) {
    const color = SMOKE[Math.max(0, Math.min(5, stepAt((smokeAt(x * 1.5 + t * 1.2, y * 1.3 + t * 9) - 0.3) * 8.4, x, y)))]
    const flash = flashAt(t)
    return flash ? color.map((part, i) => part * (1 + flash * 0.5) + (i ? 6 : 44) * flash) : color
  },
  hexed: (x, y, fold, { t, mixed }) => mixed(0.1 + 0.17 * fold + 0.08 * waves(x, y - t * 6, 6)),
  celestial(x, y, fold, { t }) {
    const bright = 0.5 + 0.5 * waves(x * 0.9, y * 0.8 + t * 0.6, 3)
    return scaled(bright > 0.72 ? [46, 54, 88] : bright > 0.45 ? [32, 38, 66] : [21, 25, 46], 0.82 + 0.25 * fold)
  },
  plagued(x, y) {
    const bright = 0.5 + 0.5 * waves(x, y, 4)
    return bright > 0.66 ? [34, 48, 16] : bright > 0.35 ? [22, 32, 11] : [13, 19, 8]
  },
  pentagrams: (x, y, fold, { mixed }) => mixed(0.17 + 0.15 * fold + 0.05 * waves(x, y, 5)),
  cups(x, y, fold, { t, mixed }) {
    const edge = 24 + Math.sin(x * 0.3 + t * 2.2) * 2.2 + Math.sin(x * 0.16 - t * 1.3) * 1.6
    const deep = 31 + Math.sin(x * 0.26 - t * 1.9) * 2.4
    if (y < edge) return mixed(0.1 + 0.14 * fold)
    if (y < edge + 1.2) return [244, 254, 255]
    if (y < deep) return mixed(0.7)
    if (y < deep + 1) return mixed(0.84)
    const near = Math.abs(waves(x * 1.3, y * 1.2 + t * 5, 2) + 0.4 * waves(x - t * 4, y, 7))
    return mixed((near < 0.1 ? 0.78 : 0.52) - (y - deep) * 0.0095)
  },
  swords(x, y, fold, { t, mixed }) {
    const at = wrap(x + y * 0.7 - t * 16, 92)
    return mixed(0.12 + 0.16 * fold + (at < 4 ? 0.26 : at < 6 ? 0.1 : 0))
  },
  wands: (x, y, fold, { t, mixed }) => mixed(0.08 + 0.15 * fold + 0.07 * waves(x, y - t * 4, 4)),
  champion: (_, __, fold, { mixed }) => mixed(0.2 + 0.22 * fold),
}
/** The rainbow, gold and the three stones: their pattern moves over the cloth. */
const clothOfPattern = (dye: Dye): Cloth => (x, y, fold, { t, mixed }) => {
  const { pattern, seconds } = lookOf(dye)
  return scaled(mixed(pattern(x - (t * TILE.wide) / seconds, y)), 0.78 + 0.3 * fold)
}

// ---------- What is on the cloth ----------

const CUP = (x: number, y: number) => (y < 2 ? x <= 8 : y < 9 ? x <= 7 - (y - 2) * 0.45 : y < 11 ? x <= 2 : y < 15 ? x <= 1 : y < 17 ? x <= 3 : x <= 6)
const CUP_EDGE = (x: number, y: number, isRight: boolean) =>
  y < 1 || y === 19 || (y < 2 ? x === 8 : y < 9 ? x > 6 - (y - 2) * 0.45 : y < 11 ? x === 2 : y < 15 ? x === 1 && isRight : y < 17 ? x === 3 : x === 6)
function sword(put: Put, tones: readonly string[], x: number, y: number, turn: number, long: number) {
  const [u, v] = [Math.cos(turn), Math.sin(turn)]
  const at = (along: number, aside: number, color: string) => put(x + u * along - v * aside, y + v * along + u * aside, color)
  for (let k = 0; k < long; k += 0.5) {
    const wide = k > long - 4 ? (long - k) * 0.55 : 2
    for (let s = -2; s <= 2; s += 0.5) if (Math.abs(s) <= wide) at(k, s, Math.abs(s) > wide - 0.6 ? '#14161e' : s < 0 ? tones[4] : tones[3])
  }
  for (let s = -5; s <= 5; s += 0.5) for (let k = -2; k <= 0; k += 0.5) at(k, s, s < 0 ? '#ffe28a' : '#c8862a')
  for (let k = -8; k < -2; k += 0.5) for (let s = -0.5; s <= 0.5; s += 0.5) at(k, s, '#6a3a1c')
  for (let k = -10; k < -8; k += 0.5) for (let s = -1; s <= 1; s += 0.5) at(k, s, '#f2c04a')
}
/** Small lights that rise. */
function rising(put: Put, { t, tones }: Moment, slow: number, more: number, from: number) {
  for (const { x, size } of MOTES.slice(0, 10)) {
    const at = (t * (slow + size * more) + size) % 1
    put(x, from - at * (from - 6), tones[at < 0.5 ? 5 : 4], 1 - at)
  }
}
/** Five points of a crown and how high they are. */
const POINTS = [[-10, 5], [-5, 6], [0, 9], [5, 6], [10, 5]]

const SIGNS: Record<string, Sign> = {
  fiery(put, { t }) {
    for (const { x, size } of MOTES.slice(0, 9)) {
      const at = (t * (0.5 + size * 0.5) + size) % 1
      if (52 - at * 50 > 4) put(4 + x * 0.8 + Math.sin(t * 3 + size * 9) * 2, 52 - at * 50, at < 0.5 ? '#ffe28a' : '#ff8a28', 1 - at * 0.7)
    }
  },
  corrupted(put, { t }, pen) {
    // An arm that comes up from below and curls.
    const arm: [number, number, number, number][] = []
    let [x, y, turn] = [17.5, H - 4, -Math.PI / 2 - 0.22 + Math.sin(t * 0.8) * 0.1]
    for (let j = 0; j < 42; j++) {
      const along = j / 42
      arm.push([x, y, 4.4 * (1 - along) ** 0.7 + 0.7, turn])
      turn += along < 0.45 ? 0.012 + Math.sin(t * 0.9 + j * 0.16) * 0.022 : 0.05 + (along - 0.45) * 0.42 * (1 + 0.14 * Math.sin(t * 1.1))
      x += Math.cos(turn) * 0.95
      y += Math.sin(turn) * 0.95
    }
    const disc = (a: number, b: number, radius: number, color: string) => {
      for (let j = Math.floor(b - radius); j <= b + radius; j++) for (let i = Math.floor(a - radius); i <= a + radius; i++) if ((i - a) ** 2 + (j - b) ** 2 <= radius * radius) put(i, j, color)
    }
    for (const [a, b, radius] of arm) disc(a, b, radius + 1.1, '#12020a')
    for (const [a, b, radius] of arm) disc(a, b, radius, '#7a0e1a')
    for (const [a, b, radius, way] of arm) if (radius > 1.4) disc(a + Math.sin(way) * radius * 0.38, b - Math.cos(way) * radius * 0.38, radius * 0.55, '#b41e2a')
    arm.forEach(([a, b, radius, way], j) => {
      if (j % 4 !== 1 || radius <= 1.1) return
      const [u, v] = [a - Math.sin(way) * (radius - 0.9), b + Math.cos(way) * (radius - 0.9)]
      put(u, v, '#ff8a7c')
      if (radius > 2.6) put(u - Math.cos(way), v - Math.sin(way), '#e0544c')
    })
    const flash = flashAt(t)
    if (!flash) return
    const which = Math.floor(t / 2.3)
    pen.save()
    pen.beginPath()
    pen.rect(3, 3, W - 6, H - 18)
    pen.clip()
    bolt(pen, 9 + grain(which, 3) * 18, 2, H, (which % 5) + 1, flash < 1)
    pen.restore()
  },
  plagued(put, { t }) {
    const slime = new Uint8Array(W * H)
    const has = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && slime[y * W + x] === 1
    const add = (x: number, y: number) => {
      if (x > 1 && x < W - 2 && y > 2 && y < endOf(x) - 2) slime[y * W + x] = 1
    }
    for (let x = 2; x < W - 2; x++) {
      const down = 5 + 2.4 * Math.abs(Math.sin(x * 0.42 + 0.6)) + 0.8 * Math.sin(t * 0.9 + x * 0.5)
      for (let y = 3; y < down; y++) add(x, y)
    }
    ;[[5, 2, 8, 0.9], [12, 3, 16, 0.6], [21, 2, 6, 1.1], [28, 3, 12, 0.5]].forEach(([x, wide, long, fast], n) => {
      const end = 7 + long * (0.86 + 0.14 * Math.sin(t * fast + n * 2))
      for (let y = 4; y < end; y++) for (let i = 0; i < wide; i++) add(x + i, y)
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= wide; i++) if (j < 1 || (i >= 0 && i < wide)) add(x + i, Math.round(end) + j)
      const at = (t * fast * 0.3 + n * 0.3) % 1
      const y = Math.round(end + 2 + at * at * 34)
      if (at > 0.25) for (const [a, b] of [[0, 0], [0, 1], [wide - 1, 1]]) add(x + a, y + b)
    })
    for (let y = 3; y < H; y++) {
      for (let x = 2; x < W - 2; x++) {
        if (!has(x, y)) continue
        const isLit = !has(x - 1, y) || (!has(x, y - 1) && y > 3)
        const isDark = !has(x + 1, y) || !has(x, y + 1)
        put(x, y, isLit && !isDark ? '#b0b47a' : isDark && !isLit ? '#454a2a' : '#7c8050')
      }
    }
    MOTES.slice(0, 7).forEach(({ size }, n) => {
      const at = (t * (0.08 + size * 0.09) + n * 0.618) % 1
      const [x, y, radius] = [6 + ((n * 10 + (n > 4 ? 5 : 0)) % 25) + Math.sin(t * 1.4 + size * 9), H - 8 - at * 44, 1 + size * 2.2]
      if (y > endOf(Math.round(x)) - 4) return
      for (let turn = 0; turn < TURN; turn += 0.45) put(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, '#9ee02e', 0.95)
      put(x - radius * 0.4, y - radius * 0.4, '#f2ffc0')
    })
  },
  hexed(put, { t, tones }) {
    ;[0, 3, 1].forEach((sign, n) => {
      const lit = Math.max(0, Math.sin(t * 1.5 - n * 1.1))
      const top = 7 + n * 16
      for (let j = -1; j < 15; j++) {
        for (let i = -1; i < 15; i++) {
          const isSign = (x: number, y: number) => inGlyph(sign, Math.floor(x / 2), Math.floor(y / 1.55))
          if (isSign(i, j)) put(11 + i, top + j, tones[lit > 0.45 ? 5 : 4])
          else if (isSign(i + 1, j) || isSign(i - 1, j) || isSign(i, j + 1) || isSign(i, j - 1)) put(11 + i, top + j, tones[3], 0.35 + 0.5 * lit)
        }
      }
    })
  },
  celestial(put, { t }, pen) {
    for (const { x, y, size } of MOTES) if (Math.sin(t * 2.2 + size * 20) > -0.1 && y < endOf(Math.floor(x)) - 5 && y > 5 && x > 3 && x < 32) put(x, y, size > 0.5 ? '#ffffff' : '#f2bc4a', 0.9)
    const [along, solid] = comesAndGoes(t % 8, 2.4, 4.8, 7.2)
    if (solid <= 0) return
    pen.globalAlpha = solid
    constellation(pen, Math.floor(t / 8) % CONSTELLATIONS, 6, 9, 23, 34, along)
  },
  pentagrams(put, now) {
    const { t, tones } = now
    const [x, y] = [17.5, 28]
    const ring = (radius: number, color: string) => {
      for (let turn = 0; turn < TURN; turn += 0.6 / radius) put(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, color)
    }
    ring(14, '#a8641a')
    ring(13, tones[4])
    ring(10.6, tones[3])
    const points = Array.from({ length: 5 }, (_, i) => -Math.PI / 2 + t * 0.5 + i * 0.4 * TURN).map((turn) => [x + Math.cos(turn) * 12.4, y + Math.sin(turn) * 12.4])
    for (const [up, color] of [[0, '#a83a14'], [1, tones[4]]] as const) points.forEach(([a, b], i) => stroke(put, a, b - up, points[(i + 1) % 5][0], points[(i + 1) % 5][1] - up, color))
    for (const [a, b] of points) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(a + i, b + j - 1, tones[5])
    rising(put, now, 0.2, 0.2, 62)
  },
  cups(put, { t, tones }) {
    MOTES.slice(0, 9).forEach(({ x, size }, n) => {
      const at = (t * (0.12 + size * 0.14) + n * 0.37) % 1
      const [y, radius] = [62 - at * 34, 0.6 + size * 1.9]
      if (radius < 1) return put(x, y, tones[5], 0.9)
      for (let turn = 0; turn < TURN; turn += 0.5) put(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, tones[4], 0.95)
      put(x - radius * 0.4, y - radius * 0.4, tones[5])
    })
    for (let j = 0; j < 20; j++) {
      for (let i = -8; i <= 8; i++) {
        if (!CUP(Math.abs(i), j)) continue
        const isEdge = CUP_EDGE(Math.abs(i), j, i > 0)
        put(17.5 + i, 7 + j + Math.sin(t * 1.3) * 0.8, i < 0 && !isEdge ? '#ffe9a0' : isEdge && i > 0 ? '#a8641a' : '#f2c04a')
      }
    }
  },
  swords(put, { t, tones }) {
    sword(put, tones, 8, 13, Math.PI / 2 - 0.52, 34)
    sword(put, tones, 27, 13, Math.PI / 2 + 0.52, 34)
    const along = (t % 2.4) / 0.5
    if (along >= 1) return
    for (let i = 0; i < 34; i++) {
      if (i / 34 < along * 1.4 && i / 34 > along * 1.4 - 0.7) for (const s of [-1, 0, 1]) put(1 + i, 50 - i * 1.2 + s, s ? '#cfdcff' : '#ffffff', s ? 0.6 : 1)
    }
  },
  wands(put, { t, tones }) {
    for (let y = 10; y < 56; y++) for (const s of [-1, 0, 1]) put(17.5 + s + Math.sin(y * 0.24) * 1.1, y, s < 0 ? '#c98a54' : s ? '#4a2614' : '#8a5230')
    for (const [y, side] of [[30, 1], [38, -1], [46, 1]]) for (let k = 0; k < 5; k++) put(17.5 + side * (2 + k), y - k * 0.7, k > 2 ? '#8ad85a' : '#5aa83a')
    const glow = 0.5 + 0.5 * Math.sin(t * 5)
    for (let j = -6; j <= 6; j++) {
      for (let i = -6; i <= 6; i++) {
        const away = Math.hypot(i, j)
        if (away < 3.4) put(17.5 + i, 11 + j, away < 1.6 ? '#ffffff' : tones[4])
        else if (away < 5.4 + glow && (i + j) % 2 === 0) put(17.5 + i, 11 + j, tones[3], 0.7)
      }
    }
    for (let k = 0; k < 3; k++) {
      const seed = Math.floor(t * 10) * 3 + k * 17
      if (grain(seed, 1) < 0.3) continue
      const [turn, long] = [grain(seed, 2) * TURN, 9 + grain(seed, 3) * 16]
      let [x, y] = [17.5, 11]
      for (let i = 1; i < 7; i++) {
        const [a, b] = [17.5 + (Math.cos(turn) * long * i) / 6 + (grain(seed + i, 5) - 0.5) * 5, 11 + (Math.abs(Math.sin(turn)) * long * 1.9 * i) / 6 + (grain(seed + i, 6) - 0.5) * 4]
        stroke((u, v, color) => put(u + 1, v, color, 0.8), x, y, a, b, tones[3])
        stroke(put, x, y, a, b, '#ffffff')
        ;[x, y] = [a, b]
      }
    }
  },
  champion(put, now) {
    const { t, tones } = now
    for (let x = 2; x < 34; x++) {
      const high = 12 + 7 * Math.sin(x * 0.5 + t * 4) * Math.sin(x * 0.23 - t * 2.6) + 4 * Math.sin(x * 1.1 + t * 6)
      for (let j = 0; j < high; j++) put(x, 63 - j, tones[j / high < 0.3 ? 5 : j / high < 0.55 ? 4 : j / high < 0.8 ? 3 : 2], j / high > 0.8 ? 0.7 : 1)
    }
    const foot = 27
    POINTS.forEach(([aside, point], n) => {
      const high = (n === 2 ? 11 : 7) * (0.8 + 0.25 * Math.sin(t * 7 + n * 2))
      for (let j = 0; j < high; j++) {
        const up = j / high
        const wide = 2.4 * (1 - up) ** 0.7
        for (let i = -Math.ceil(wide); i <= wide; i++) {
          if (Math.abs(i) <= wide) put(17.5 + aside + i + Math.sin(t * 6 + j * 0.5 + n) * up * 1.4, foot - point - j, tones[up < 0.5 ? (Math.abs(i) < wide * 0.4 ? 5 : 4) : 3])
        }
      }
    })
    for (let i = -11; i <= 11; i++) {
      const high = POINTS.reduce((most, [aside, point]) => Math.max(most, point - Math.abs(i - aside) * 1.9), 1)
      for (let j = 0; j < high + 5; j++) put(17.5 + i, foot + 4 - j, j < 1 || j === 4 || Math.abs(i) === 11 ? '#8a5212' : i < -3 ? '#ffe9a0' : i < 5 ? '#f6c64a' : '#c8862a')
    }
    for (const aside of [-6, 0, 6]) {
      put(17.5 + aside, foot + 2, tones[2])
      put(17.5 + aside, foot + 1, tones[4])
    }
    rising(put, now, 0.3, 0.3, 60)
  },
}

/** Draws a banner and keeps it moving until it is told to stop. `dye`: in this special colour, otherwise in the plain one. */
export function hangBanner(canvas: HTMLCanvasElement, color: string, dye?: Dye): () => void {
  Object.assign(canvas, { width: W, height: H })
  const pen = canvas.getContext('2d')!
  const picture = pen.createImageData(W, H)
  const id = dye && idOf(dye)
  const tones = dye ? lookOf(dye).tones : ['#000000', color, color]
  const parts = tones.map(rgbOf)
  const mixed = (bright: number): Rgb => {
    const at = Math.max(0, Math.min(parts.length - 1.001, bright * (parts.length - 1)))
    const low = Math.floor(at)
    return parts[low].map((part, i) => part + (parts[low + 1][i] - part) * (at - low)) as Rgb
  }
  const plain = rgbOf(color)
  const cloth: Cloth = !dye ? (_, __, fold) => scaled(plain, 0.62 + 0.42 * fold) : (CLOTHS[id!] ?? clothOfPattern(dye))
  return living(15, () => {
    const t = performance.now() / 1000
    const now: Moment = { t, tones, mixed }
    for (let x = 0; x < W; x++) {
      const end = endOf(x)
      const fold = 0.5 + 0.5 * Math.sin(x * 0.42 + t * 0.9)
      for (let y = 0; y <= end; y++) {
        const isSeam = x < 2 || x > W - 3 || y > end - 2 || y < 3
        const isEdge = x < 1 || x > W - 2 || y > end - 1 || y < 1
        const color = !isSeam ? cloth(x, y, fold, now) : isEdge ? [70, 34, 8] : y < 3 ? [246, 198, 74] : [214, 154, 46]
        const i = (y * W + x) * 4
        ;[picture.data[i], picture.data[i + 1], picture.data[i + 2]] = color
        picture.data[i + 3] = 255
      }
    }
    pen.putImageData(picture, 0, 0)
    if (!id || !SIGNS[id]) return
    SIGNS[id]((x, y, color, opacity = 1) => {
      const [a, b] = [Math.round(x), Math.round(y)]
      if (a <= 1 || a >= W - 2 || b <= 2 || b >= endOf(a) - 2) return
      pen.globalAlpha = opacity
      pen.fillStyle = color
      pen.fillRect(a, b, 1, 1)
    }, now, pen)
    pen.globalAlpha = 1
  })
}
