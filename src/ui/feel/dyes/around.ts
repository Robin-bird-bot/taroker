import { shapeOf } from '../../table/painted'
import { drawRing, drawSign, drawStar, GLYPHS, RUNES } from '../runes'
import type { Pen } from '../shapes'
import { clouds, grain, RAGGED } from '../sky'
import { idOf, lookOf, type Dye } from './dyes'
import EYES from './eyes.json'
import { bolt, stepAt, TALL, WIDE } from './films'
import { TURN, wrap } from './patterns'

/*
 * What moves around a character with a special colour: small pixels that follow their outline. Drawn behind them, on a
 * picture a little larger than they are, and never below their own lower edge. From design/feel/name-colors.js and
 * name-colors-warot.js.
 */

/** How large that picture is, and where the character stands in it. */
export const FIELD = { wide: 126, tall: 124, left: 12, top: 30 }
const FOOT = FIELD.top + TALL

/** For each column of a character: how far down their uppermost pixel is. 88: there is nothing. */
const tops = new Map<number, number[]>()
function topsOf(character: number): number[] | null {
  const known = tops.get(character)
  if (known) return known
  const shape = shapeOf(character)
  if (!shape) return null
  const made = Array.from({ length: WIDE }, (_, x) => {
    for (let y = 0; y < TALL; y++) for (let layer = 0; layer < 4; layer++) if (shape[(layer * TALL + y) * WIDE + x]) return y
    return TALL
  })
  tops.set(character, made)
  return made
}

/** Every pixel up to seven away from a character: across, down, and how far. */
const rims = new Map<number, [number, number, number][]>()
const REACH = 7
function rimOf(character: number): [number, number, number][] {
  const known = rims.get(character)
  if (known) return known
  const shape = shapeOf(character)!
  const { wide, tall, left, top } = FIELD
  const body = new Uint8Array(wide * tall)
  for (let i = 0; i < shape.length; i++) if (shape[i]) body[((Math.floor(i / WIDE) % TALL) + top) * wide + (i % WIDE) + left] = 1
  const far = new Map<number, number>()
  for (let y = top; y < FOOT; y++) {
    for (let x = left; x < left + WIDE; x++) {
      const at = y * wide + x
      const isInside = body[at - 1] && body[at + 1] && body[at - wide] && (y === FOOT - 1 || body[at + wide])
      if (!body[at] || isInside) continue
      for (let j = -REACH; j <= REACH; j++) {
        for (let i = -REACH; i <= REACH; i++) {
          const away = Math.hypot(i, j)
          const there = at + j * wide + i
          if (away > REACH || y + j < 0 || y + j >= FOOT || x + i < 0 || x + i >= wide || body[there]) continue
          if (away < (far.get(there) ?? 99)) far.set(there, away)
        }
      }
    }
  }
  const made = [...far].map(([at, away]): [number, number, number] => [at % wide, Math.floor(at / wide), away])
  rims.set(character, made)
  return made
}

/** Numbers that are always the same for each of the things that fly about. */
interface Mote {
  i: number
  start: number
  across: number
  size: number
}
const motes = (count: number): Mote[] => Array.from({ length: count }, (_, i) => ({ i, start: grain(i, 3), across: grain(i, 9), size: grain(i, 14) }))
const MOTES = motes(46)
const SPARKS = motes(92)

type Dot = (x: number, y: number, color: string, opacity?: number, size?: number) => void
interface Scene {
  pen: Pen
  dot: Dot
  /** How far down a character begins in this column. Beside them it is their last one. */
  top: (x: number) => number
  seconds: number
  tones: readonly string[]
  character: number
  /** A real crown is on their head already. */
  isUncrowned: boolean
}

const corners = (x: number, y: number, radius: number, turn: number) => Array.from({ length: 5 }, (_, i) => [x + Math.cos(turn + i * 0.4 * TURN) * radius, y + Math.sin(turn + i * 0.4 * TURN) * radius])

/** The circle of the Pentagrams without what moves in it. It is drawn once. */
let circle: HTMLCanvasElement | null = null
function circleOf(tones: readonly string[]): HTMLCanvasElement {
  if (circle) return circle
  const { wide, tall } = FIELD
  circle = Object.assign(document.createElement('canvas'), { width: wide, height: tall })
  const pen = circle.getContext('2d')!
  const [x, y, radius] = [63, 62, 55]
  for (let j = 0; j < tall; j++) {
    for (let i = 0; i < wide; i++) {
      const away = Math.hypot(i - x, j - y)
      const edge = RAGGED[(j & 3) * 4 + (i & 3)]
      const color =
        away < radius && away > radius - 11 ? (edge < 0.5 ? '#3c0a0c' : '#2c0709')
        : away <= radius - 11 ? ((away / (radius - 11)) ** 2 * 0.5 > edge ? '#4a0e0c' : null)
        : away < radius + 6 && (1 - (away - radius) / 6) * 0.6 > edge ? '#7a1e0e' : null
      if (!color) continue
      pen.fillStyle = color
      pen.fillRect(i, j, 1, 1)
    }
  }
  for (const [far, color] of [[radius + 1, '#ff5a1e'], [radius, tones[4]], [radius - 1, tones[3]], [radius - 11, tones[4]], [radius - 12, '#ff5a1e'], [17, '#c8501a'], [14, tones[3]]] as const) drawRing(pen, x, y, far, color)
  return circle
}

function blade({ pen, dot, tones }: Scene, x: number, y: number, turn: number, long: number, glint: number) {
  const [u, v] = [Math.cos(turn), Math.sin(turn)]
  const at = (along: number, aside: number) => [x + u * along - v * aside, y + v * along + u * aside]
  const stroke = (from: [number, number], to: [number, number], color: string) => {
    const [[x0, y0], [x1, y1]] = [at(...from), at(...to)]
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= steps; i++) dot(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color)
  }
  stroke([-9, 0], [-3, 0], '#5a3a22')
  const [endX, endY] = at(-10, 0)
  dot(Math.round(endX) - 1, Math.round(endY) - 1, '#f2c65a', 1, 3)
  stroke([0, -1], [long - 3, -1], tones[3])
  stroke([0, 1], [long - 3, 1], tones[2])
  stroke([0, 0], [long, 0], tones[4])
  stroke([-2, -4], [-2, 4], '#d89a34')
  stroke([-3, -3], [-3, 3], '#f6d67a')
  if (glint <= 0 || glint >= 1) return
  const [a, b] = at(glint * long, 0)
  pen.globalAlpha = 1
  pen.fillStyle = '#ffffff'
  pen.fillRect(Math.round(a) - 2, Math.round(b), 5, 1)
  pen.fillRect(Math.round(a), Math.round(b) - 2, 1, 5)
}

/** Sparks that come off the figure, sway, flicker, cool down and go out. Some are larger and pull a tail. */
function sparks({ dot, top, seconds, tones }: Scene, those: readonly Mote[], isInFront: boolean) {
  for (const { i, start, across, size } of those) {
    const fast = 0.16 + size * 0.26
    const round = Math.floor(seconds * fast + start)
    const at = (seconds * fast + start) % 1
    const x = 3 + grain(i, round) * 96
    const edge = top(Math.floor(x))
    const from = FIELD.top + (isInFront ? Math.min(84, edge + 6 + grain(i + 9, round) * (86 - edge)) : Math.min(86, edge + grain(i + 9, round) * 16))
    const y = from - at * (34 + grain(i + 4, round) * 64)
    const sway = seconds * 1.7 + i
    const left = FIELD.left + x + Math.sin(sway) * (2 + across * 5) * Math.min(1, at * 4)
    const hot = 1 - at
    if (y < 0 || Math.sin(sway * 5 + i * 7) < -0.78) continue
    const isLarge = i % 3 === 0 && hot > 0.3
    dot(left, y, hot > 0.9 ? '#ffffff' : hot > 0.72 ? '#f0c0ff' : hot > 0.34 ? tones[4] : tones[3], hot < 0.25 ? 0.55 : 1, isLarge ? 2 : 1)
    if (!isLarge) continue
    for (const [a, b, color, opacity] of [[0, 2, tones[3], 0.9], [1, 2, tones[3], 0.9], [0, 3, tones[3], 0.6], [0, 4, tones[2], 0.6]] as const) dot(left + a, y + b, color, opacity)
  }
}

/** Where a head ends, for what floats above it. */
function headOf(character: number): [x: number, y: number] {
  const columns = topsOf(character)!
  const { P, p } = (EYES as unknown as { P?: number[][]; p?: number[][] }[])[character] ?? {}
  const eyes = P ?? p ?? []
  const middle = eyes.length ? eyes.reduce((sum, [x]) => sum + x, 0) / eyes.length : 51
  const near = Array.from({ length: WIDE }, (_, x) => x).filter((x) => x >= Math.max(6, Math.round(middle - 15)) && x <= Math.min(95, Math.round(middle + 15)))
  const y = Math.min(99, ...near.map((x) => columns[x]))
  const high = near.filter((x) => columns[x] <= y + 6)
  return [high.length ? high.reduce((sum, x) => sum + x, 0) / high.length : middle, y]
}

/** A crown with five points, and a flame on each. Its points, and how high they are. */
const POINTS = [[-14, 6], [-7, 7], [0, 10], [7, 7], [14, 6]]
function crown({ dot, tones, seconds }: Scene, x: number, y: number) {
  POINTS.forEach(([aside, high], n) => {
    const isMiddle = n === 2
    const tall = (isMiddle ? 15 : 10) * (0.8 + 0.25 * Math.sin(seconds * 7 + n * 2) + 0.14 * Math.sin(seconds * 12 + n))
    for (let j = -2; j < tall; j++) {
      const up = Math.max(0, j / tall)
      const wide = (isMiddle ? 3.4 : 2.7) * (1 - up) ** 0.7 * (j < 0 ? 0.7 : 1)
      for (let i = -Math.ceil(wide); i <= wide; i++) {
        if (Math.abs(i) > wide) continue
        dot(x + aside + i + Math.sin(seconds * 6 + j * 0.5 + n) * up * 1.9, y - high - j, Math.abs(i) < wide * 0.4 && up < 0.55 ? tones[5] : up < 0.45 ? tones[4] : up < 0.75 ? tones[3] : tones[2], up > 0.85 ? 0.7 : 1)
      }
    }
  })
  for (let i = -15; i <= 15; i++) {
    const high = POINTS.reduce((most, [aside, point], n) => Math.max(most, point - Math.abs(i - aside) * (n === 2 ? 1.7 : 1.9)), 1)
    for (let j = 0; j < high + 4; j++) {
      const gold = j < 1 || j === 3 || Math.abs(i) > 14 ? '#8a5212' : j < 3 ? (i < -4 ? '#ffe9a0' : i < 7 ? '#f6c64a' : '#c8862a') : i < 0 ? '#ffdc78' : '#d89a34'
      dot(x + i, y + 3 + ((i * i) / 90) * 0.8 - j, gold)
    }
  }
  for (const [aside, color] of [[-9, tones[3]], [0, tones[4]], [9, tones[3]]] as const) {
    const at = y + 2 + ((aside * aside) / 90) * 0.8
    dot(x + aside, at, color)
    dot(x + aside, at - 1, '#ffffff')
    dot(x + aside + 1, at, color)
    dot(x + aside + 1, at - 1, color)
  }
}

/** A point of light that opens into a cross and closes again. */
function twinkles({ dot, top, seconds }: Scene, count: number, long: number, colorOf: (i: number) => string) {
  for (const { i, start, size } of MOTES.slice(0, count)) {
    const fast = 0.45 + size * 0.3
    const round = Math.floor(seconds * fast + start)
    const x = 6 + grain(i, round) * 90
    const y = FIELD.top + top(Math.floor(x)) + grain(i + 5, round) * 40 - 12
    const bright = Math.sin(((seconds * fast + start) % 1) * Math.PI)
    dot(FIELD.left + x, y, '#ffffff', bright)
    for (let j = 1; j <= Math.round(bright * long); j++) for (const [a, b] of [[j, 0], [-j, 0], [0, j], [0, -j]]) dot(FIELD.left + x + a, y + b, j === 1 ? '#ffffff' : colorOf(i))
  }
}

const BEHIND: Record<string, (scene: Scene) => void> = {
  prism(scene) {
    const { dot, top, seconds, tones } = scene
    for (let x = 0; x < WIDE; x++) {
      const y = top(x)
      if (y < 86) for (let j = -2; j < 6; j++) dot(FIELD.left + x, FIELD.top + y - j, tones[wrap(Math.floor(x / 15 - seconds * 2.4 + j * 0.5), 7)], j > 3 ? 0.55 : 1)
    }
    twinkles(scene, 26, 4, (i) => tones[i % 7])
  },
  gold: (scene) => twinkles(scene, 15, 3, () => scene.tones[3]),
  diamond: (scene) => twinkles(scene, 15, 4, () => scene.tones[1]),
  pinkd: (scene) => twinkles(scene, 15, 4, () => scene.tones[1]),
  blued: (scene) => twinkles(scene, 15, 4, () => scene.tones[1]),
  fiery({ dot, top, seconds, tones }) {
    for (let x = 0; x < WIDE; x++) {
      const y = top(x)
      if (y > 86) continue
      const wild = 0.5 + 0.5 * Math.sin(x * 0.55 + seconds * 5) * Math.sin(x * 0.21 - seconds * 3.1) + 0.3 * Math.sin(x * 1.7 + seconds * 9)
      const high = Math.max(0, 4 + wild * 11)
      for (let j = -6; j < high; j++) {
        const hot = 1 - j / high
        dot(FIELD.left + x, FIELD.top + y - j, tones[hot > 0.75 ? 5 : hot > 0.5 ? 4 : hot > 0.25 ? 3 : 2], hot < 0.2 ? 0.65 : 1)
      }
    }
    for (const { i, start, across, size } of MOTES.slice(0, 16)) {
      const at = (seconds * (0.35 + size * 0.4) + start) % 1
      const x = 8 + across * 88
      dot(FIELD.left + x + Math.sin(seconds * 3 + i) * 2, FIELD.top + top(Math.floor(x)) - 8 - at * 26, tones[at < 0.4 ? 5 : at < 0.7 ? 4 : 3], 1 - at * 0.6)
    }
  },
  corrupted({ pen, dot, top, seconds }) {
    for (let x = -10; x < 112; x++) {
      const edge = x < 0 ? top(0) - x * 3 : x > 101 ? top(101) + (x - 101) * 3 : top(x)
      if (edge > 92) continue
      for (let j = -5; j < 30; j++) {
        const y = edge - j
        const high = j / 30
        const thick = clouds((x + Math.sin(seconds * 0.7 + y * 0.07) * 4) * 0.085 + 5, (y + seconds * 13) * 0.07) - 0.16 - high * 0.52
        const step = stepAt(thick * 9, x & 3, Math.floor(y))
        if (step > 0) dot(FIELD.left + x, FIELD.top + y, step >= 3 && j < 9 ? '#a3202c' : step >= 2 ? '#6a101a' : '#3a080f', Math.min(1, 1.15 - high * 0.7))
      }
    }
    // Every three seconds lightning strikes, and flickers once.
    const since = seconds % 2.9
    if (since >= 0.24 || (since > 0.09 && since < 0.15)) return
    const which = Math.floor(seconds / 2.9)
    const x = 18 + Math.floor(grain(which, 2) * 66)
    pen.save()
    pen.beginPath()
    pen.rect(0, 0, FIELD.wide, FIELD.top + top(x) + 4)
    pen.clip()
    bolt(pen, FIELD.left + x, Math.max(0, top(x) - 4), FIELD.top + top(x) + 4, (which % 4) + 1, since > 0.15)
    pen.restore()
  },
  plagued({ dot, top, seconds, tones }) {
    for (const { i, start, across, size } of MOTES.slice(0, 20)) {
      const at = (seconds * (0.14 + size * 0.16) + start) % 1
      const x = 6 + across * 90
      const y = FIELD.top + top(Math.floor(x)) + 6 - at * 34
      const radius = 1 + Math.round(size * 2.4)
      if (at > 0.93) {
        for (let turn = 0; turn < 6; turn++) dot(FIELD.left + x + Math.cos(turn) * (radius + 2), y + Math.sin(turn) * (radius + 2), tones[4])
        continue
      }
      const left = FIELD.left + x + Math.sin(seconds * 2 + i)
      for (let turn = 0; turn < TURN; turn += 0.5 / radius) dot(left + Math.cos(turn) * radius, y + Math.sin(turn) * radius, tones[3])
      dot(left - radius / 2, y - radius / 2, tones[5])
    }
  },
  hexed({ pen, dot, seconds, tones }) {
    const [x, y, radius] = [63, 66, 55]
    for (let turn = 0; turn < TURN; turn += 0.021) {
      dot(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, tones[4])
      if (Math.floor((turn - seconds * 0.3) * 9) % 3) dot(x + Math.cos(turn) * (radius - 12), y + Math.sin(turn) * (radius - 12), tones[3])
    }
    pen.globalAlpha = 1
    for (let n = 0; n < 9; n++) {
      const turn = (n * TURN) / 9 + seconds * 0.3
      pen.fillStyle = tones[Math.sin(seconds * 2.4 + n * 1.9) > 0.1 ? 5 : 4]
      drawSign(pen, GLYPHS[n % GLYPHS.length], x + Math.cos(turn) * (radius - 6), y + Math.sin(turn) * (radius - 6))
    }
  },
  celestial({ dot, seconds, tones }) {
    for (let n = 0; n < 14; n++) {
      const turn = (n * TURN) / 14 + seconds * 0.12
      for (let far = 44; far < (n % 2 ? 58 : 66); far++) if ((far + n) % 2) dot(63 + Math.cos(turn) * far, 70 + Math.sin(turn) * far * 0.92, tones[2], 0.75 - (far - 44) * 0.025)
    }
    for (const { i, start, across, size } of MOTES.slice(0, 9)) {
      const turn = seconds * (0.35 + size * 0.15) + (i * TURN) / 9
      const [wide, tall] = [47 + across * 9, 34 + start * 16]
      const [x, y] = [63 + Math.cos(turn) * wide, 62 + Math.sin(turn) * tall]
      const bright = Math.sin(seconds * 3 + i * 2)
      dot(x, y, '#ffffff')
      for (const [away, color] of [[1, tones[4]], [2, tones[3]]] as const) {
        if (bright > (away === 1 ? -0.2 : 0.6)) for (const [a, b] of [[-away, 0], [away, 0], [0, -away], [0, away]]) dot(x + a, y + b, color)
      }
      for (let j = 1; j < 7; j++) dot(63 + Math.cos(turn - j * 0.05) * wide, 62 + Math.sin(turn - j * 0.05) * tall, tones[3], 0.6 - j * 0.08)
    }
    for (const { i, start, across } of MOTES.slice(9, 24)) if (Math.sin(seconds * 2 + i * 4) > 0.1) dot(start * FIELD.wide, across * 110, tones[4], 0.7)
  },
  pentagrams({ pen, dot, seconds, tones }) {
    const [x, y, radius] = [63, 62, 55]
    const turn = -Math.PI / 2 + seconds * 0.16
    pen.globalAlpha = 1
    pen.drawImage(circleOf(tones), 0, 0)
    // The star, and a light that runs along its lines.
    pen.globalAlpha = 0.5
    for (const side of [-1, 1]) drawStar(pen, x + side, y, radius - 11, turn, '#ff5a1e')
    pen.globalAlpha = 1
    drawStar(pen, x, y, radius - 11, turn, tones[4])
    const points = corners(x, y, radius - 11, turn)
    for (let n = 0; n < 3; n++) {
      const at = ((seconds * 0.5 + n / 3) % 1) * 5
      const side = Math.min(4, Math.floor(at))
      const [[x0, y0], [x1, y1]] = [points[side], points[(side + 1) % 5]]
      for (let j = 0; j < 7; j++) {
        const along = Math.max(0, at - side - j * 0.022)
        dot(x0 + (x1 - x0) * along, y0 + (y1 - y0) * along, j < 3 ? '#ffffff' : tones[5], 1 - j * 0.12)
      }
    }
    // Signs that walk round between the two rings, and light up one after the other.
    pen.globalAlpha = 1
    for (let n = 0; n < 20; n++) {
      const at = -seconds * 0.1 + (n * TURN) / 20
      const lit = wrap(n / 20 - seconds * 0.22, 1)
      pen.fillStyle = lit > 0.86 ? '#fffbe6' : lit > 0.7 ? tones[5] : tones[4]
      drawSign(pen, RUNES[n % RUNES.length], x + Math.cos(at) * (radius - 5.5), y + Math.sin(at) * (radius - 5.5))
    }
    // Five seals with a candle flame on each.
    corners(x, y, radius - 5, turn).forEach(([u, v], i) => {
      pen.globalAlpha = 1
      pen.fillStyle = '#2a0608'
      for (let j = -6; j <= 6; j++) {
        const wide = Math.round(Math.sqrt(40 - j * j))
        pen.fillRect(Math.round(u) - wide, Math.round(v) + j, wide * 2 + 1, 1)
      }
      drawRing(pen, u, v, 6, tones[4])
      drawStar(pen, u, v, 4, turn * 2 + i, tones[5])
      const high = 8 + 2 * Math.sin(seconds * 8 + i * 2) + Math.sin(seconds * 13 + i * 5)
      for (let j = 0; j < high; j++) {
        const up = j / high
        const wide = 2.3 * (1 - up) ** 0.8 * (j < 1 ? 0.6 : 1)
        const sway = Math.sin(seconds * 6 + j * 0.6 + i) * up * 1.5
        for (let k = -Math.ceil(wide); k <= wide; k++) {
          if (Math.abs(k) <= wide) dot(u + k + sway, v - 6 - j, Math.abs(k) < wide * 0.45 && up < 0.5 ? '#ffffff' : up < 0.45 ? tones[5] : up < 0.75 ? tones[4] : '#ff7a1e')
        }
      }
    })
    // Coins that spin upwards.
    for (const { i, start, across, size } of MOTES.slice(0, 9)) {
      const at = (seconds * (0.13 + size * 0.08) + start) % 1
      const [u, v] = [8 + across * 110, 113 - at * 109]
      const thin = Math.max(0.3, Math.abs(Math.cos(seconds * 4 + i * 2))) * 3.6
      for (let j = -3; j <= 3; j++) {
        const wide = Math.round(thin * Math.sqrt(1 - (j / 3.7) ** 2))
        for (let k = -wide; k <= wide; k++) dot(u + k, v + j, k === -wide || j === -3 ? tones[5] : k === wide || j === 3 ? '#a8641a' : tones[4], Math.min(1, (1 - at) * 3))
      }
      if (thin > 2.4) for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) dot(u + a, v + b, '#a8641a')
    }
  },
  cups({ dot, top, seconds, tones, character }) {
    // Waves run along the outline, with foam on the outside.
    for (const [x, y, far] of rimOf(character)) {
      const wave = Math.sin(x * 0.27 + y * 0.21 - seconds * 3.1) + 0.7 * Math.sin(x * 0.16 - y * 0.34 + seconds * 2.3) + 0.5 * Math.sin((x + y) * 0.5 + seconds * 4.2)
      const deep = 3.3 + wave * 1.45 - far
      if (deep >= 0) dot(x, y, tones[deep < 1 ? 5 : deep < 2 ? 4 : deep < 3.4 ? 3 : 2], deep < 1 ? 0.95 : 1)
    }
    for (const { i, start, size } of MOTES.slice(20, 30)) {
      const round = seconds * (0.5 + size * 0.3) + start
      const at = round % 1
      const x = Math.floor(grain(i, Math.floor(round)) * WIDE)
      if (top(x) > 80) continue
      dot(FIELD.left + x + (grain(i + 3, Math.floor(round)) < 0.5 ? -1 : 1) * at * 9, FIELD.top + top(x) - 4 - at * 17 + at * at * 22, tones[at < 0.5 ? 5 : 4], 1 - at * 0.7)
    }
    for (const { i, start, across, size } of MOTES.slice(0, 16)) {
      const at = (seconds * (0.2 + size * 0.2) + start) % 1
      const [x, y, radius] = [6 + across * 114 + Math.sin(seconds * 2 + i) * 2, 116 - at * 108, size * 2.6]
      if (radius < 1) dot(x, y, tones[5], 1 - at * 0.5)
      else {
        for (let turn = 0; turn < TURN; turn += 0.5 / radius) dot(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, tones[4], 1 - at * 0.5)
        dot(x - radius * 0.5, y - radius * 0.5, tones[5])
      }
    }
  },
  swords(scene) {
    const { dot, seconds } = scene
    for (let i = 0; i < 9; i++) {
      const turn = -Math.PI * (0.04 + (0.92 * i) / 8) + Math.sin(seconds * 0.7) * 0.06
      const far = 33 + Math.sin(seconds * 1.6 + i * 0.8) * 1.8
      blade(scene, 63 + Math.cos(turn) * far, 70 + Math.sin(turn) * far, turn, 25, wrap(seconds * 0.55 - i * 0.11, 2) * 1.6)
    }
    for (let i = 0; i < 7; i++) {
      const round = seconds * 0.8 + i * 0.143
      const turn = -Math.PI * grain(i, Math.floor(round))
      dot(63 + Math.cos(turn) * (40 + (round % 1) * 22), 70 + Math.sin(turn) * (40 + (round % 1) * 22), '#ffffff', 1 - (round % 1))
    }
  },
  wands: (scene) => sparks(scene, SPARKS.slice(0, 64), false),
  champion(scene) {
    const { dot, top, seconds, tones, character } = scene
    const [head, high] = headOf(character)
    const [x, y] = [FIELD.left + head, Math.max(17, FIELD.top + high - 5 + Math.sin(seconds * 1.7) * 1.3)]
    for (let n = 0; n < 16; n++) {
      const turn = (n * TURN) / 16 + seconds * 0.18
      for (let far = 36; far < (n % 2 ? 50 : 58); far++) if ((far + n) % 3) dot(x + Math.cos(turn) * far, y + 22 + Math.sin(turn) * far, tones[3], 0.62 - (far - 36) * 0.022)
    }
    for (let i = 0; i < WIDE; i++) {
      const edge = top(i)
      if (edge > 86) continue
      const tall = Math.max(0, 2 + 5 * (0.5 + 0.5 * Math.sin(i * 0.5 + seconds * 5) * Math.sin(i * 0.19 - seconds * 3)))
      for (let j = -4; j < tall; j++) dot(FIELD.left + i, FIELD.top + edge - j, tones[j < 0 ? 5 : j < tall * 0.4 ? 4 : 3], j > tall * 0.7 ? 0.6 : 0.95)
    }
    for (const { i, start, across, size } of MOTES.slice(0, 20)) {
      const at = (seconds * (0.25 + size * 0.35) + start) % 1
      dot(8 + across * 110 + Math.sin(seconds * 2 + i) * 3, 120 - at * 116, tones[at < 0.4 ? 5 : 3], 1 - at * 0.8)
    }
    if (!scene.isUncrowned) crown(scene, x, y)
  },
}

/** Whether something also flies in front of them. */
export const isInFront = (dye: Dye) => idOf(dye) === 'wands'
/** Draws one picture of what is around a character, behind them or in front. Gives back false as long as their shape is not known yet. */
export function drawAround(pen: Pen, dye: Dye, character: number, seconds: number, place: 'behind' | 'front' = 'behind', isUncrowned = false): boolean {
  const columns = topsOf(character)
  pen.clearRect(0, 0, FIELD.wide, FIELD.tall)
  if (!columns) return false
  const dot: Dot = (x, y, color, opacity = 1, size = 1) => {
    pen.globalAlpha = opacity
    pen.fillStyle = color
    pen.fillRect(Math.round(x), Math.round(y), size, size)
  }
  const scene: Scene = { pen, dot, top: (x) => columns[Math.max(0, Math.min(WIDE - 1, x))], seconds, tones: lookOf(dye).tones, character, isUncrowned }
  if (place === 'front') sparks(scene, SPARKS.slice(64), true)
  else BEHIND[idOf(dye)](scene)
  pen.globalAlpha = 1
  pen.clearRect(0, FOOT, FIELD.wide, FIELD.tall - FOOT)
  return true
}
