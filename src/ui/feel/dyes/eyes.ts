import { grain, RAGGED } from '../sky'
import { idOf, lookOf, type Dye } from './dyes'
import SPOTS from './eyes.json'
import { TURN, wrap } from './patterns'

/*
 * What the special colours do to the eyes of a character: twelve small pictures that lie over the face. Where the eyes of
 * each character are is in eyes.json. From design/feel/name-colors.js and name-colors-warot.js.
 */

export const LOOKS_IN_A_ROUND = 12
/** A place, and for the portrait at the table the layer it belongs to: 0 the body, 1 the head, and two loose parts. */
type Spot = readonly number[]
/** For the table and for the square picture. Large letters: also the light around the pupil. `g`: where slime runs out of in the square one. */
type Spots = Partial<Record<'p' | 'P' | 's' | 'S' | 'g', Spot[]>>
const spotsOf = (character: number) => (SPOTS as unknown as Spots[])[character]

/** The eye itself, and the light around it. */
const LIGHT: Record<string, readonly [string, string]> = {
  fiery: ['#fff6c0', '#ff9a1e'], corrupted: ['#ffe0d8', '#ff2222'], plagued: ['#f2ffc4', '#7fd81e'], hexed: ['#f6e8ff', '#a050ff'], celestial: ['#ffffff', '#ffd45a'],
  pentagrams: ['#fff6d0', '#ffb020'], cups: ['#f4feff', '#3fb4ff'], swords: ['#ffffff', '#b4c4ea'], wands: ['#ffffff', '#c460ff'],
}

interface Eye {
  spots: Spot[]
  left: number
  right: number
  top: number
  bottom: number
}
/** Spots that touch belong to one eye. */
function eyesIn(spots: readonly Spot[]): Eye[] {
  const groups: Spot[][] = []
  for (const spot of spots) {
    const near = groups.filter((group) => group.some(([x, y]) => Math.abs(x - spot[0]) <= 3 && Math.abs(y - spot[1]) <= 3))
    const rest = groups.filter((group) => !near.includes(group))
    groups.splice(0, groups.length, ...rest, [...near.flat(), spot])
  }
  return groups.map((group) => {
    const [across, down] = [group.map(([x]) => x), group.map(([, y]) => y)]
    return { spots: group, left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down) }
  })
}
const middleOf = ({ left, right }: Eye) => (left + right) / 2
const larger = (eyes: readonly Eye[]) => eyes.reduce((one, other) => (other.spots.length > one.spots.length ? other : one))

type Put = (x: number, y: number, color: string, opacity?: number) => void
/** One picture of eyes: everything in it that is needed to draw them. */
interface Sight {
  put: Put
  eyes: Eye[]
  spots: readonly Spot[]
  /** How far round it is, from 0 to 1, and which of the twelve pictures this is. */
  along: number
  frame: number
  /** On the large portrait there is more room. */
  isLarge: boolean
  character: number
}

/** The Champion's flame goes out of both eyes for these... */
const BOTH = [1, 2, 3, 4, 5, 6, 7, 19, 20]
/** ...and across the face for these. */
const ACROSS = [0, 11, 21]

const SHOWS: Record<string, (sight: Sight, dye: Dye) => void> = {
  fiery({ put, eyes, along, isLarge }) {
    eyes.forEach((eye, n) => {
      const wide = eye.right - eye.left + 1
      const middle = middleOf(eye)
      const most = Math.min(isLarge ? 19 : 13, (isLarge ? 8 : 6) + wide * (isLarge ? 0.9 : 0.6))
      for (let x = eye.left - 1; x <= eye.right + 1; x++) {
        const off = (x - middle) / (wide / 2 + 1)
        const high = Math.max(2, most * (1 - off * off * 0.72) * (0.74 + 0.2 * Math.sin(TURN * (along * 2 + x * 0.19 + n * 0.3)) + 0.16 * Math.sin(TURN * (along * 3 - x * 0.31))))
        const column = eye.spots.filter(([at]) => at === Math.max(eye.left, Math.min(eye.right, x))).map(([, y]) => y)
        const foot = (column.length ? Math.min(...column) : eye.top) - (x < eye.left || x > eye.right ? 0 : 1)
        for (let j = 0; j < high; j++) {
          const share = j / high
          put(x + Math.sin(TURN * (along + share * 0.7 + n * 0.2)) * share * 1.9, foot - j, share < 0.26 ? '#fff0a0' : share < 0.5 ? '#ffc23a' : share < 0.76 ? '#ff7a14' : '#c82e08')
        }
      }
      for (let s = 0; s < 2; s++) {
        const at = (along + s * 0.5 + n * 0.2) % 1
        put(middle + Math.sin(at * 9 + s * 3) * wide * 0.5, eye.top - most - at * 6, '#ffb030', 1 - at)
      }
    })
  },
  corrupted({ put, eyes, frame }) {
    eyes.forEach((eye, n) => {
      if (frame !== 4 + n * 4) return
      let [x, y] = [eye.right + 1, eye.top]
      for (let j = 1; j < 8; j++) {
        put(x, y, '#ff5a4a')
        x++
        y += grain(j, n) > 0.5 ? 1 : -1
      }
    })
  },
  plagued({ put, eyes, along, isLarge }) {
    eyes.forEach((eye, n) => {
      const wide = eye.right - eye.left + 1
      ;(wide > 9 ? [0.12, 0.38, 0.64, 0.9] : wide > 3 ? [0.2, 0.8] : [0.5]).forEach((share, s) => {
        const x = Math.round(eye.left + (wide - 1) * share)
        const column = eye.spots.filter(([at]) => Math.abs(at - x) <= 1).map(([, y]) => y)
        const top = (column.length ? Math.max(...column) : eye.bottom) + 1
        const most = (isLarge ? 9 : 6) * (0.55 + 0.45 * grain(s + n * 3, 4))
        const at = (along + s * 0.37 + n * 0.21) % 1
        const long = at < 0.6 ? 2 + (most * at) / 0.6 : 2 + most * (1 - (at - 0.6) / 0.4) * 0.8
        for (let j = 0; j < long; j++) put(x, top + j, j < 1 ? '#c8f05a' : '#6fc018')
        if (long > 4) put(x - 1, top + 1, '#4a8a10', 0.8)
        put(x, top + long, '#d8fa7a')
        put(x + (s % 2 ? 1 : -1), top + long, '#6fc018')
        if (at <= 0.6) return
        const fallen = (at - 0.6) / 0.4
        const down = top + most + fallen * fallen * (isLarge ? 16 : 10)
        put(x, down + 2, '#a8e83a', 1 - fallen * 0.5)
        put(x, down + 3, '#6fc018', 1 - fallen * 0.5)
      })
    })
  },
  hexed({ put, eyes, along, isLarge }) {
    eyes.forEach((eye, n) => {
      for (let s = 0; s < 3; s++) {
        const at = (along + s / 3 + n * 0.17) % 1
        put(eye.left + (eye.right - eye.left) * (s / 2) + Math.sin(at * 7) * 1.4, eye.top - 2 - at * (isLarge ? 11 : 7), at < 0.5 ? '#e6c8ff' : '#8a3cf0', 1 - at)
      }
    })
  },
  /** One glare for the whole face, over the larger eye, and so wide that it covers the other one as well. On the Sun it stays on its pupil. */
  celestial({ put, eyes, along, isLarge, character }) {
    const main = larger(eyes)
    const middle = middleOf(main)
    const wide = main.right - main.left + 1
    const others = character === 19 ? [] : eyes.filter((eye) => eye !== main)
    const far = Math.max(0, ...others.map(({ left, right }) => Math.max(Math.abs(left - middle), Math.abs(right - middle))))
    const size = Math.min(isLarge ? 31 : 22, Math.max((isLarge ? 5.4 : 3.8) + wide * (isLarge ? 1 : 0.8), far * 1.5 + (isLarge ? 3.5 : 2.5)))
    const long = size * (0.84 + 0.16 * Math.sin(TURN * along))
    const [x, y, reach] = [Math.round(middle), Math.round((main.top + main.bottom) / 2), Math.ceil(long)]
    const each = (paint: (i: number, j: number) => void) => {
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) paint(i, j)
    }
    each((i, j) => {
      const away = Math.hypot(i, j * 1.15) / (long * 0.62)
      if (away < 1 && Math.floor((1 - away) * 7 + RAGGED[(j & 3) * 4 + (i & 3)]) >= (away < 0.5 ? 1 : 2)) put(x + i, y + j, '#ffc85a', away < 0.5 ? 0.5 : 0.28)
    })
    const tilt = -0.34
    for (const side of [-1, 1]) {
      for (let j = 3; j < long * 1.35; j++) {
        const bright = 0.75 * (1 - j / (long * 1.35))
        put(x + Math.cos(tilt) * j * side, y + Math.sin(tilt) * j * side, '#fff0c0', bright)
        if (j < long * 0.6) put(x + Math.cos(tilt) * j * side, y + 1 + Math.sin(tilt) * j * side, '#ffd980', bright * 0.6)
      }
    }
    each((i, j) => {
      const away = Math.sqrt(Math.abs(i) / long) + Math.sqrt(Math.abs(j) / (long * 0.9))
      if (away <= 1) put(x + i, y + j, away < 0.78 || ((!i || !j) && Math.abs(i + j) < long * 0.6) ? '#ffffff' : '#ffe08a')
    })
    if (long > 7) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(x + a * 2, y + b * 2, '#ffffff')
  },
  pentagrams({ put, eyes, along, isLarge }) {
    eyes.forEach((eye, n) => {
      const [x, y] = [middleOf(eye), (eye.top + eye.bottom) / 2]
      for (let s = 0; s < 3; s++) {
        const at = (along + s / 3 + n * 0.2) % 1
        put(x + Math.sin(at * 8 + s * 2) * (isLarge ? 4 : 2.6), eye.top - 2 - at * (isLarge ? 13 : 8), at < 0.5 ? '#fff6d0' : '#ffb020', 1 - at)
      }
      const radius = (isLarge ? 7 : 4.6) + Math.sin(TURN * along) * 0.6
      for (let turn = 0; turn < TURN; turn += 0.16) {
        if (Math.floor((((turn + (along * TURN) / 5) * 5) / TURN) * 2) % 2) put(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, '#ffc43c', 0.85)
      }
    })
  },
  cups({ put, eyes, along, isLarge }) {
    eyes.forEach((eye, n) => {
      const wide = eye.right - eye.left + 1
      ;(wide > 5 ? [0.2, 0.75] : [0.5]).forEach((share, s) => {
        const x = Math.round(eye.left + (wide - 1) * share)
        const most = isLarge ? 24 : 13
        for (let j = 0; j < most; j++) {
          const down = j / most
          put(x + Math.round(Math.sin(j * 0.35 + s) * down * 1.2), eye.bottom + 1 + j, wrap(j / 3 - along * 8 + s * 2, 4) < 1.2 ? '#ffffff' : '#5cc8ff', 1 - down * 0.75)
          if (j > 2 && j % 5 < 3) put(x + 1, eye.bottom + 1 + j, '#1c7cd8', 0.8 - down * 0.6)
        }
        const at = (along + s * 0.5 + n * 0.3) % 1
        put(x, eye.bottom + most + at * (isLarge ? 10 : 6), '#c8f6ff', 1 - at)
      })
    })
  },
  swords({ put, eyes, along, isLarge }) {
    for (const eye of eyes) {
      const y = Math.round((eye.top + eye.bottom) / 2)
      const bright = along < 0.5 ? Math.sin(along * TURN) : 0
      const long = (isLarge ? 17 : 10) * (0.35 + 0.65 * bright)
      for (let j = 1; j < long; j++) {
        const out = j / long
        for (const side of [1, -1]) {
          const x = side > 0 ? eye.right + j : eye.left - j
          put(x, y - j * 0.16 * side, '#ffffff', 1 - out)
          if (out < 0.4) put(x, y + 1 - j * 0.16 * side, '#b4c4ea', 0.7)
        }
      }
    }
  },
  wands({ put, eyes, frame, isLarge }) {
    eyes.forEach((eye, n) => {
      for (const side of [-1, 1]) {
        const seed = frame * 3 + n * 11 + side
        if (grain(seed, 1) < 0.3) continue
        let [x, y] = [side < 0 ? eye.left - 1 : eye.right + 1, (eye.top + eye.bottom) / 2]
        for (let j = 0; j < (isLarge ? 13 : 8); j++) {
          put(x, y, j % 3 ? '#ffffff' : '#f0c0ff')
          put(x, y + 1, '#a63cff', 0.8)
          x += side
          y += (grain(seed, j + 2) - 0.5) * 3.2
        }
      }
    })
  },
  champion({ put, eyes, spots, along, isLarge, character }, dye) {
    const { tones } = lookOf(dye)
    const [wide, long] = isLarge ? [102, 34] : [48, 19]
    const isBoth = BOTH.includes(character)
    const middle = (Math.min(...eyes.map(({ left }) => left)) + Math.max(...eyes.map(({ right }) => right))) / 2
    // Two eyes so close that they touch.
    const all = isBoth && eyes.length === 1 && eyes[0].right - eyes[0].left > 7 ? [...eyesIn(spots.filter(([x]) => x < middle - 0.5)), ...eyesIn(spots.filter(([x]) => x > middle + 0.5))] : eyes
    const left = all.filter((eye) => middleOf(eye) < middle - 0.5)
    const right = all.filter((eye) => middleOf(eye) > middle + 0.5)
    /** Which eye burns, and to which side its flame is drawn out. */
    const one = (): [Eye, number][] => {
      const main = larger(all)
      const x = Math.round(middleOf(main))
      const between = all.reduce((sum, eye) => sum + middleOf(eye), 0) / all.length
      const side = all.length > 1 && Math.abs(x - between) > 0.5 ? Math.sign(x - between) : x < wide / 2 ? -1 : 1
      return [[main, ACROSS.includes(character) ? -side : side]]
    }
    for (const [eye, side] of isBoth && left.length && right.length ? ([[larger(left), -1], [larger(right), 1]] as [Eye, number][]) : one()) {
      const size = eye.right - eye.left + 1
      const [x, y] = [Math.round(middleOf(eye)), Math.round((eye.top + eye.bottom) / 2)]
      const radius = Math.min(isLarge ? 8 : 5, (isLarge ? 2.8 : 1.9) + size * 0.38)
      for (let k = 0; k < 2; k++) {
        const scale = k ? 0.72 : 1
        for (let j = long; j >= 0; j -= 0.5) {
          const out = j / long
          const across = x + side * (j * scale - size * 0.3)
          const down = y - j * (k ? 0.16 : 0.5) * scale - Math.sin(j * (isLarge ? 0.2 : 0.34) - TURN * along * 2 + k * 2) * out * (isLarge ? 5 : 3)
          const thick = radius * (k ? 0.5 : 0.8) * (1 - out) ** 0.8 * Math.min(1, 0.45 + j / (radius * 1.4)) + 0.3
          for (let v = -Math.ceil(thick); v <= thick; v++) {
            const off = Math.abs(v)
            if (off > thick) continue
            const color = tones[out < 0.22 && off < thick * 0.5 ? 5 : out < 0.45 && off < thick * 0.7 ? 4 : out < 0.78 ? 3 : 2]
            for (let u = -1; u <= 1; u++) put(across + u, down + v, color, out > 0.8 ? 0.75 : 1)
          }
        }
      }
      for (let s = 0; s < 4; s++) {
        const at = (along + s * 0.25) % 1
        put(x + side * (radius + at * long * 1.1), y - at * long * 0.55 - Math.sin(at * 9 + s * 2) * 3, tones[at < 0.5 ? 5 : 3], 1 - at)
      }
    }
  },
}

function drawEyes(pen: CanvasRenderingContext2D, spots: readonly Spot[], dye: Dye, frame: number, isLarge: boolean, character: number) {
  const id = idOf(dye)
  const [light, around] = LIGHT[id] ?? ['#ffffff', lookOf(dye).tones[3]]
  const along = frame / LOOKS_IN_A_ROUND
  const put: Put = (x, y, color, opacity = 1) => {
    pen.globalAlpha = opacity
    pen.fillStyle = color
    pen.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  const eyes = eyesIn(spots)
  const isEye = new Set(spots.map(([x, y]) => `${x} ${y}`))
  const glow = new Map<string, [number, number, number]>()
  for (const [x, y] of spots) {
    for (let j = -2; j <= 2; j++) {
      for (let i = -3; i <= 3; i++) {
        const far = Math.abs(i) * 0.8 + Math.abs(j)
        const key = `${x + i} ${y + j}`
        if (far > 2.6 || isEye.has(key)) continue
        const bright = (far < 1.3 ? 0.75 : 0.3) * (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(TURN * along)))
        glow.set(key, [x + i, y + j, Math.max(glow.get(key)?.[2] ?? 0, bright)])
      }
    }
  }
  for (const [x, y, bright] of glow.values()) put(x, y, around, bright)
  // Smoke comes from behind the eyes.
  if (id === 'corrupted') {
    eyes.forEach((eye, n) => {
      for (let s = 0; s < 5; s++) {
        const at = (along + s / 5 + n * 0.13) % 1
        const x = eye.left + (eye.right - eye.left) * ((s * 0.37 + 0.1) % 1) + Math.sin(at * 6 + s) * 2
        const y = eye.top - 1 - at * (isLarge ? 15 : 10)
        const radius = at >= 0.3 && at < 0.7 ? 2 : 1
        for (let j = -radius; j <= radius; j++) {
          for (let i = -radius; i <= radius; i++) if (i * i + j * j <= radius * radius + 0.5 && (i + j + s) % 2) put(x + i, y + j, at < 0.35 ? '#a0141c' : '#4a060c', 0.9 - at * 0.6)
        }
      }
    })
  }
  for (const [x, y] of spots) put(x, y, light)
  SHOWS[id]({ put, eyes, spots, along, frame, isLarge, character }, dye)
  pen.globalAlpha = 1
}

/** The Champion's flame lies over everything of a character, also wings and arms. Only the Hierophant holds his staff in front of it. */
const HIEROPHANT = 5
export const liesOnTop = (dye: Dye, character: number) => idOf(dye) === 'champion' && character !== HIEROPHANT
/** Whether such eyes belong to the body, which stands still, and not to the head. */
export const isOnBody = (character: number) => spotsOf(character)?.P?.every(([, , layer]) => layer === 0) ?? false

/** Whether this colour does anything to the eyes at all. */
export const hasEyes = (dye: Dye) => idOf(dye) in SHOWS
/** The places that are eyes on one layer of the portrait at a table, or on the square picture. */
function spotsFor(dye: Dye, character: number, layer: number | 'square'): readonly Spot[] {
  const all = spotsOf(character)
  if (!all || !hasEyes(dye)) return []
  const id = idOf(dye)
  const isWide = id === 'fiery' || id === 'celestial' || id === 'champion' || (id === 'plagued' && character !== 16 && character !== 19)
  if (layer === 'square') return (id === 'plagued' ? all.g : undefined) ?? all[isWide ? 'S' : 's'] ?? []
  return (all[isWide ? 'P' : 'p'] ?? []).filter((spot) => spot[2] === layer)
}
/** All twelve pictures side by side. Null: there are no eyes on this layer. */
export function eyeStrip(dye: Dye, character: number, layer: number | 'square'): HTMLCanvasElement | null {
  const spots = spotsFor(dye, character, layer)
  if (spots.length === 0) return null
  const [wide, tall] = layer === 'square' ? [48, 48] : [102, 88]
  const canvas = Object.assign(document.createElement('canvas'), { width: wide * LOOKS_IN_A_ROUND, height: tall })
  const pen = canvas.getContext('2d')!
  for (let frame = 0; frame < LOOKS_IN_A_ROUND; frame++) {
    pen.save()
    pen.beginPath()
    pen.rect(wide * frame, 0, wide, tall)
    pen.clip()
    pen.translate(wide * frame, 0)
    drawEyes(pen, spots, dye, frame, layer !== 'square', character)
    pen.restore()
  }
  return canvas
}
export const hasEyesOn = (dye: Dye, character: number, layer: number | 'square') => spotsFor(dye, character, layer).length > 0
