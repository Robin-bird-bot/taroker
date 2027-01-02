import { SKIES } from '../../../data/skies'
import { drawRing, drawStar, GLYPHS } from '../runes'
import type { Pen } from '../shapes'
import { clouds, grain, RAGGED } from '../sky'
import { inGlyph, isBesideGlyph, TURN, waves } from './patterns'

/*
 * What moves over a character who wears one of the special colours: films as large as the character, whose last picture
 * goes over into the first. They are drawn once, and then the browser shows them. From design/feel/name-colors.js.
 */

export const WIDE = 102
export const TALL = 88
export interface Film {
  frames: number
  /** The corner of the part that the square picture shows. */
  at: readonly [number, number]
  /** Draws one picture. `along` is how far it is, from 0 to 1. */
  draw: (pen: Pen, along: number, frame: number) => void
}

const dot = (pen: Pen, x: number, y: number, color: string, opacity = 1) => {
  pen.globalAlpha = opacity
  pen.fillStyle = color
  pen.fillRect(Math.round(x), Math.round(y), 1, 1)
}
const between = (value: number) => Math.max(0, Math.min(1, value))

// ---------- Fire ----------

/** Where each tongue stands, how wide it is at its foot, and how high it reaches. */
const TONGUES = [
  [5, 8, 60], [17, 10, 86], [29, 8, 50], [40, 10, 78], [51, 11, 94], [63, 8, 56], [74, 11, 84], [86, 9, 64], [97, 9, 88],
  [11, 5, 38], [35, 5, 66], [57, 6, 42], [80, 5, 70], [46, 5, 58], [92, 5, 44],
]
/** How hot every place is, from 0 to 1. */
function heatOf(bend: (n: number, y: number, share: number) => { high: number; x: number; wide: number }) {
  const heat = new Float32Array(WIDE * TALL)
  TONGUES.forEach((_, n) => {
    const { high } = bend(n, 0, 0)
    for (let y = 0; y < Math.min(TALL, high); y++) {
      const share = y / high
      const { x, wide } = bend(n, y, share)
      for (let i = Math.max(0, Math.ceil(x - wide)); i <= Math.min(WIDE - 1, x + wide); i++) {
        const place = (TALL - 1 - y) * WIDE + i
        heat[place] = Math.max(heat[place], (1 - share) * 0.38 + 0.61 * (1 - Math.abs(i - x) / Math.max(1, wide)) * (1 - share * 0.35))
      }
    }
  })
  return heat
}
function sparks(pen: Pen, along: number, count: number, high: number, tones: readonly [string, string]) {
  for (let i = 0; i < count; i++) {
    const at = (along + grain(i, 7)) % 1
    dot(pen, grain(i, 3) * 100 + Math.sin(TURN * at + i) * 3, high - at * (high - 5) * (0.6 + 0.4 * grain(i, 5)), at < 0.5 ? tones[0] : tones[1], 1 - at * 0.8)
  }
}
const EMBERS: [string, number][] = [['#a01c04', 0.34], ['#d83806', 0.42], ['#f4620c', 0.44], ['#ff8a1c', 0.44], ['#ffac28', 0.46], ['#ffcc48', 0.48], ['#ffe88c', 0.52]]
export const fiery: Film = {
  frames: 16, at: [27, 40],
  draw(pen, along) {
    const turn = TURN * along
    const heat = heatOf((n, y, share) => {
      const [x, wide, high] = TONGUES[n]
      return {
        high: high * (0.86 + 0.12 * Math.sin(turn + n * 2.1) + 0.06 * Math.sin(turn * 2 + n * 1.3)),
        x: x + Math.sin(turn + n * 1.3) * 1.6 + Math.sin(y * 0.11 - turn * 2 + n * 1.7) * y * 0.055 + Math.sin(y * 0.27 - turn * 3 + n) * share * 1.6,
        wide: wide * (1 - share) ** 0.75 * (1 + 0.2 * Math.sin(y * 0.22 - turn * 2 + n)),
      }
    })
    heat.forEach((hot, i) => {
      if (hot > 0.02) dot(pen, i % WIDE, Math.floor(i / WIDE), ...EMBERS[Math.min(6, Math.floor(hot * 7))])
    })
    sparks(pen, along, 12, 80, ['#fff0a0', '#ffae30'])
  },
}
export const champion = (tones: readonly string[]): Film => {
  const hot = [tones[1], tones[2], tones[2], tones[3], tones[3], tones[4], tones[5]]
  return {
    frames: 16, at: [26, 24],
    draw(pen, along) {
      const turn = TURN * along
      const heat = heatOf((n, y, share) => {
        const [x, wide, high] = TONGUES[n]
        return {
          high: high * 0.5 * (0.86 + 0.14 * Math.sin(turn + n * 2.1)),
          x: x + Math.sin(turn + n * 1.3) * 1.6 + Math.sin(y * 0.13 - turn * 2 + n * 1.7) * y * 0.07,
          wide: wide * (1 - share) ** 0.75,
        }
      })
      heat.forEach((each, i) => {
        if (each > 0.04) dot(pen, i % WIDE, Math.floor(i / WIDE), hot[Math.min(6, Math.floor(each * 7))], 0.34 + each * 0.3)
      })
      sparks(pen, along, 18, 86, ['#ffffff', tones[4]])
    },
  }
}

// ---------- Smoke ----------

export const smokeAt = (x: number, y: number) => {
  const bend = clouds(x * 0.045 + 3, y * 0.05 + 9)
  return clouds(x * 0.06 + bend * 2.6, y * 0.05 - bend * 1.5 + 20)
}
/** A whole step, up or down in a pattern of dots. */
export const stepAt = (value: number, x: number, y: number) => Math.floor(value + RAGGED[(y & 3) * 4 + (x & 3)] + 1 / 32)
/** A stroke of red lightning. `seed`: which one it is. */
export function bolt(pen: Pen, x: number, from: number, to: number, seed: number, isDim: boolean) {
  const points: [number, number][] = []
  let bend = 0
  for (let y = Math.floor(from); y < to; y++) {
    if (y % 7 === 0) bend = (grain(y + seed * 13, seed * 3) - 0.5) * 3.4
    x += bend * 0.55
    points.push([Math.round(x), y])
  }
  pen.globalAlpha = isDim ? 0.5 : 0.9
  pen.fillStyle = '#ff2a2a'
  for (const [a, b] of points) pen.fillRect(a - 1, b, 3, 1)
  for (const [a, b] of points) dot(pen, a, b, isDim ? '#ff8a7a' : '#fff0ea')
  const branch = points[Math.floor(points.length * 0.4)]
  if (!branch) return
  let [left] = branch
  for (let j = 0; j < 14; j++) {
    if (grain(j, seed) > 0.35) left += seed % 2 ? 1 : -1
    dot(pen, left, branch[1] + j, '#ff4a3a')
  }
}
const SMOKE = [[6, 1, 4, 0.56], [18, 3, 8, 0.44], [44, 6, 12, 0.28], [120, 14, 24, 0.16], [255, 110, 90, 0.1], [255, 110, 90, 0.24]]
/** In which pictures lightning strikes, and where. */
const STRIKES = [[3, 24, 1], [4, 24, 1], [10, 76, 2], [11, 76, 2]]
export const corrupted: Film = {
  frames: 16, at: [27, 10],
  draw(pen, along, frame) {
    const far = 46
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < WIDE; x++) {
        const thick = smokeAt(x, y + along * far) * (1 - along) + smokeAt(x, y + (along - 1) * far) * along
        const [red, green, blue, opacity] = SMOKE[Math.max(0, Math.min(5, stepAt((thick - 0.3) * 9, x, y)))]
        dot(pen, x, y, `rgb(${red} ${green} ${blue})`, opacity)
      }
    }
    for (const [at, x, seed] of STRIKES) if (at === frame) bolt(pen, x, -2, 90, seed, frame % 2 === 1)
  },
}

// ---------- Slime ----------

/** Each spot: where it is, how large, and its drops: how far aside, how long they get, and when they fall. */
const SPOTS: [number, number, number, [number, number, number][]][] = [
  [16, 14, 8, [[-4, 13, 0.1], [3, 9, 0.55]]], [50, 9, 6, [[1, 11, 0.35]]], [84, 18, 9, [[-5, 12, 0.7], [1, 17, 0.2], [6, 8, 0.5]]],
  [30, 40, 7, [[-2, 15, 0.8], [4, 8, 0.3]]], [66, 41, 8, [[-4, 9, 0.45], [2, 15, 0]]], [8, 58, 6, [[0, 12, 0.6]]], [95, 60, 7, [[-3, 13, 0.15], [3, 8, 0.65]]],
  [46, 66, 8, [[-4, 10, 0.9], [3, 13, 0.4]]], [74, 74, 6, [[0, 9, 0.25]]], [22, 78, 6, [[2, 8, 0.75]]],
]
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const plagued: Film = {
  frames: 24, at: [18, 16],
  draw(pen, along) {
    const slime = new Uint8Array(WIDE * TALL)
    const isIn = (x: number, y: number) => x >= 0 && y >= 0 && x < WIDE && y < TALL
    const has = (x: number, y: number) => isIn(x, y) && slime[y * WIDE + x] === 1
    const blob = (x: number, y: number, radius: number, flat = 1) => {
      for (let j = Math.floor(y - radius); j <= y + radius; j++) {
        for (let i = Math.floor(x - radius); i <= x + radius; i++) if (isIn(i, j) && ((i - x) / radius) ** 2 + ((j - y) / (radius * flat)) ** 2 <= 1) slime[j * WIDE + i] = 1
      }
    }
    SPOTS.forEach(([x, y, size, drops], n) => {
      for (let b = 0; b < 5; b++) {
        const turn = b * 2.4 + n
        const away = size * (0.3 + 0.45 * grain(b, n + 2))
        blob(x + Math.cos(turn) * away * 1.25, y + Math.sin(turn) * away * 0.6, size * (0.42 + 0.3 * grain(b + 4, n)) * (1 + 0.1 * Math.sin(TURN * along + b * 1.7 + n)))
      }
      for (const [aside, most, when] of drops) {
        const at = (along + when) % 1
        const long = at < 0.62 ? 2 + most * (1 - (1 - at / 0.62) ** 2) : at < 0.7 ? 2 + most : 2 + most * (1 - (at - 0.7) / 0.3) ** 2
        const [left, top] = [x + aside, y + size * 0.35]
        for (let j = 0; j < long; j++) {
          const [i, row] = [Math.round(left + Math.sin(j * 0.3 + n) * 0.5), Math.min(TALL - 1, Math.round(top + j))]
          slime[row * WIDE + Math.min(WIDE - 1, i)] = 1
          if (j < long * 0.4) slime[row * WIDE + Math.min(WIDE - 1, i + 1)] = 1
        }
        blob(left + 0.3, top + long, at < 0.7 ? 1.5 + at : 1.2)
        if (at > 0.7) blob(left + 0.3, top + most + 4 + ((at - 0.7) / 0.3) ** 2 * 26, 1.3, 1.3)
      }
    })
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < WIDE; x++) {
        if (!has(x, y)) {
          if (BESIDE.some(([a, b]) => has(x + a, y + b))) dot(pen, x, y, '#14200a', 0.55)
          continue
        }
        const isLit = !has(x - 1, y) || !has(x, y - 1)
        const isDark = !has(x + 1, y) || !has(x, y + 1)
        dot(pen, x, y, isLit && !isDark ? '#b4c05c' : isDark && !isLit ? '#46521e' : '#78863a', 0.94)
      }
    }
    SPOTS.forEach(([x, y, size], n) => {
      for (let s = 0; s < 3; s++) {
        const at = (along * 2 + grain(n, s + 3)) % 1
        const [left, top] = [Math.round(x + (grain(s, n + 7) - 0.5) * size * 1.3), Math.round(y + (grain(s + 9, n) - 0.5) * size * 0.8)]
        if (at > 0.5 || !has(left, top)) continue
        dot(pen, left, top, '#fbffd2')
        if (at > 0.12 && at < 0.38) for (const [a, b] of BESIDE) dot(pen, left + a, top + b, '#d2e25c')
      }
    })
  },
}

// ---------- Signs ----------

/** Signs that come up in one place, glow and go out, each at its own time. */
const SIGNS = Array.from({ length: 22 }, (_, n) => ({
  sign: (n * 3 + 1) % GLYPHS.length,
  x: [8, 40, 72, 24, 58, 88, 12, 46, 78, 30, 64][n % 11] + (n > 10 ? 5 : 0),
  y: [6, 4, 8, 26, 24, 28, 48, 46, 50, 68, 66][n % 11] + (n > 10 ? 3 : 0),
  size: n % 4 === 1 ? 1.5 : 1,
  when: ((n * 7) % 22) / 22,
}))
export const hexed: Film = {
  frames: 48, at: [26, 20],
  draw(pen, along) {
    for (const { sign, x, y, size, when } of SIGNS) {
      const at = (along - when + 1) % 1
      const bright = Math.round(Math.min(1, at / 0.1, (0.36 - at) / 0.13) * 6) / 6
      if (bright <= 0) continue
      for (let j = -1; j <= 9 * size; j++) {
        for (let i = -1; i <= 7 * size; i++) {
          const [a, b] = [Math.floor(i / size), Math.floor(j / size)]
          if (inGlyph(sign, a, b)) dot(pen, x + i, y + j, at > 0.1 && at < 0.2 ? '#ffffff' : '#e6ccff', bright)
          else if (isBesideGlyph(sign, a, b)) dot(pen, x + i, y + j, '#8a3cf0', bright * 0.6)
        }
      }
    }
  },
}

// ---------- The night sky ----------

const SHOWN = ['cassiopeia', 'orion', 'lyra', 'leo', 'gemini', 'ursa-major'].map((id) => SKIES.find((sky) => sky.id === id && sky.tier === 'basic')!)
export const CONSTELLATIONS = SHOWN.length
/** A Constellation that fits into a field. `along`: how much of it has been drawn. Its opacity is the one the pen has. */
export function constellation(pen: Pen, which: number, x: number, y: number, wide: number, tall: number, along: number) {
  const { stars, lines } = SHOWN[which % SHOWN.length]
  const [across, down] = [stars.map((star) => star[0]), stars.map((star) => star[1])]
  const [left, top] = [Math.min(...across), Math.min(...down)]
  const scale = Math.min(wide / (Math.max(...across) - left || 1), tall / (Math.max(...down) - top || 1))
  const spots = stars.map((star) => [Math.round(x + (star[0] - left) * scale), Math.round(y + (star[1] - top) * scale)])
  const gold = '#f2bc4a'
  pen.fillStyle = gold
  lines.forEach(([from, to], i) => {
    const share = between(along * lines.length - i)
    if (!share) return
    const [[x0, y0], [x1, y1]] = [spots[from], spots[to]]
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let k = 0; k <= steps * share; k++) pen.fillRect(Math.round(x0 + ((x1 - x0) * k) / steps), Math.round(y0 + ((y1 - y0) * k) / steps), 1, 1)
  })
  const cross = (a: number, b: number) => {
    pen.fillRect(a - 1, b, 3, 1)
    pen.fillRect(a, b - 1, 1, 3)
  }
  spots.forEach(([a, b], i) => {
    if (along * spots.length < i) return
    const isLarge = stars[i][2] > 2
    pen.fillStyle = gold
    cross(a, b)
    if (isLarge) for (const [i2, j2] of BESIDE) pen.fillRect(a + i2 * 2, b + j2 * 2, 1, 1)
    pen.fillStyle = '#ffffff'
    if (isLarge) cross(a, b)
    else pen.fillRect(a, b, 1, 1)
  })
}
/** Drawn until `drawn`, then it stands, then it fades: how much of it there is, and how solid it is. */
export const comesAndGoes = (at: number, drawn: number, stays: number, gone: number): [along: number, solid: number] =>
  at < drawn ? [at / drawn, 1] : at < stays ? [1, 1] : at < gone ? [1, 1 - (at - stays) / (gone - stays)] : [0, 0]
const FIELDS = [[3, 4, 42, 34], [56, 8, 42, 32], [8, 48, 40, 34], [58, 50, 38, 34]]
export const celestial: Film = {
  frames: 64, at: [26, 22],
  draw(pen, along) {
    for (let i = 0; i < 30; i++) {
      const light = (i % 4 ? 0.55 : 0.95) * (0.35 + 0.65 * Math.sin(Math.PI * (along * (2 + (i % 3)) + grain(i, 4))) ** 2)
      dot(pen, Math.floor(grain(i, 2) * WIDE), Math.floor(grain(i, 6) * TALL), i % 3 ? '#ffffff' : '#ffd777', light)
    }
    FIELDS.forEach(([x, y, wide, tall], i) => {
      const [share, solid] = comesAndGoes((along - i / 4 + 1) % 1, 0.18, 0.4, 0.62)
      if (solid <= 0) return
      pen.globalAlpha = solid
      constellation(pen, i, x, y, wide, tall, share)
    })
  },
}

// ---------- The four suits of Warot ----------

/** Where each circle is, how large, and when it lights up. */
const CIRCLES = [[30, 26, 13, 0], [76, 20, 10, 0.36], [54, 58, 16, 0.68], [14, 66, 10, 0.2], [92, 62, 12, 0.52], [52, 10, 8, 0.86]]
export const pentagrams: Film = {
  frames: 48, at: [26, 18],
  draw(pen, along) {
    for (const [x, y, radius, when] of CIRCLES) {
      const at = (along - when + 1) % 1
      const bright = at < 0.14 ? at / 0.14 : at < 0.52 ? 1 : at < 0.68 ? 1 - (at - 0.52) / 0.16 : 0
      if (bright <= 0) continue
      const turn = -Math.PI / 2 + ((at * TURN) / 5) * 2
      pen.globalAlpha = bright * 0.35
      for (const side of [-1, 1]) {
        drawRing(pen, x, y, radius + side, '#ff5a1e')
        drawStar(pen, x + side, y, radius, turn, '#ff5a1e')
      }
      pen.globalAlpha = bright
      const color = at < 0.2 ? '#fff6d0' : '#ffcf52'
      drawRing(pen, x, y, radius, color)
      drawStar(pen, x, y, radius, turn, color)
      pen.fillStyle = '#fff6d0'
      for (let i = 0; i < 5; i++) pen.fillRect(Math.round(x + Math.cos(turn + i * 0.4 * TURN) * radius) - 1, Math.round(y + Math.sin(turn + i * 0.4 * TURN) * radius) - 1, 2, 2)
    }
    for (let i = 0; i < 14; i++) {
      const at = (along * 2 + grain(i, 3)) % 1
      dot(pen, Math.floor(grain(i, 8) * WIDE), Math.floor(84 - at * 22 - grain(i, 5) * 60), i % 3 ? '#ffd25a' : '#fff6d0', Math.sin(at * Math.PI))
    }
  },
}
export const cups: Film = {
  frames: 32, at: [26, 24],
  draw(pen, along) {
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < WIDE; x++) {
        const at = x + Math.sin(y * 0.16 + TURN * along) * 2.2
        const near = Math.abs(waves(at + 51 * along, y, 2) + 0.55 * waves(at - 51 * along, y + 44 * along, 7))
        const deep = y / TALL
        if (near < 0.085) dot(pen, x, y, '#e6fdff', 0.82)
        else if (near < 0.2) dot(pen, x, y, '#6fdcff', 0.5)
        else if (((x + y) & 1) === 0 && deep > 0.3) dot(pen, x, y, '#06245c', 0.1 + deep * 0.3)
      }
    }
    for (let i = 0; i < 12; i++) {
      const at = (along + grain(i, 2)) % 1
      const [x, y, radius] = [6 + grain(i, 4) * 90 + Math.sin(at * 9 + i) * 2.4, 90 - at * 96, 1 + (i % 3)]
      pen.globalAlpha = 0.95
      drawRing(pen, x, y, radius, '#c8f6ff')
      dot(pen, x - radius * 0.5, y - radius * 0.6, '#ffffff', 0.95)
    }
  },
}
/** Cuts that flash across: from where, to where, and when. */
const CUTS = [[-6, 20, 108, 64, 0.02], [104, 8, 10, 92, 0.24], [-4, 76, 106, 30, 0.48], [66, -6, 26, 94, 0.66], [106, 50, -6, 18, 0.82]]
export const swords: Film = {
  frames: 40, at: [26, 24],
  draw(pen, along) {
    const shine = along * 190 - 44
    for (let y = 0; y < TALL; y++) {
      for (let x = 0; x < WIDE; x++) {
        const at = x + y * 0.62 - shine
        if (at > 0 && at < 15) dot(pen, x, y, '#ffffff', at < 3 || (at > 11 && at < 13) ? 0.5 : 0.2)
      }
    }
    for (const [x0, y0, x1, y1, when] of CUTS) {
      const at = (along - when + 1) % 1
      if (at > 0.2) continue
      const long = Math.hypot(x1 - x0, y1 - y0)
      const [u, v] = [(x1 - x0) / long, (y1 - y0) / long]
      const head = Math.min(1, at / 0.05)
      const thick = at < 0.05 ? 2.6 : at < 0.09 ? 3.4 : 3.4 * (1 - (at - 0.09) / 0.11)
      for (let k = 0; k < Math.floor(long) * head; k++) {
        const wide = thick * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, k / Math.floor(long) / head)))
        for (let s = -Math.ceil(wide) - 1; s <= wide + 1; s += 0.5) {
          const off = Math.abs(s)
          if (off > wide + 0.9) continue
          dot(pen, x0 + u * k - v * s, y0 + v * k + u * s, off < wide * 0.6 ? '#ffffff' : off <= wide ? '#cfdcff' : '#5a6c9c', at > 0.12 ? 0.9 * (1 - (at - 0.12) / 0.1) : 1)
        }
      }
      if (at >= 0.06) continue
      const [x, y] = [Math.floor(x0 + u * long * head), Math.floor(y0 + v * long * head)]
      pen.globalAlpha = 1
      pen.fillStyle = '#ffffff'
      pen.fillRect(x - 3, y, 7, 1)
      pen.fillRect(x, y - 3, 1, 7)
    }
  },
}
/** A spark that jumps from one place to another. */
function jump(pen: Pen, x0: number, y0: number, x1: number, y1: number, seed: number, color: string, core: string, wild = 3) {
  const count = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6))
  const stroke = (a: number, b: number, c: number, d: number) => {
    const steps = Math.max(Math.abs(c - a), Math.abs(d - b), 1)
    for (let i = 0; i <= steps; i++) pen.fillRect(Math.round(a + ((c - a) * i) / steps), Math.round(b + ((d - b) * i) / steps), 1, 1)
  }
  let [a, b] = [x0, y0]
  for (let i = 1; i <= count; i++) {
    const loose = i === count ? 0 : wild * 2
    const c = x0 + ((x1 - x0) * i) / count + (grain(seed + i * 3.1, 7) - 0.5) * loose
    const d = y0 + ((y1 - y0) * i) / count + (grain(seed + i * 5.3, 9) - 0.5) * loose
    pen.fillStyle = color
    stroke(a + 1, b, c + 1, d)
    stroke(a, b + 1, c, d + 1)
    pen.fillStyle = core
    stroke(a, b, c, d)
    ;[a, b] = [c, d]
  }
}
export const wands: Film = {
  frames: 24, at: [26, 24],
  draw(pen, along, frame) {
    for (let k = 0; k < 4; k++) {
      const seed = (frame >> 1) * 13 + k * 29
      const [x, y, turn, long] = [grain(seed, 1) * WIDE, grain(seed, 2) * TALL, grain(seed, 3) * TURN, 16 + grain(seed, 4) * 26]
      const [x1, y1] = [x + Math.cos(turn) * long, y + Math.sin(turn) * long]
      pen.globalAlpha = frame % 2 ? 0.55 : 1
      jump(pen, x, y, x1, y1, seed, '#a63cff', '#ffffff')
      if (k > 1) continue
      const [a, b] = [(x + x1) / 2, (y + y1) / 2]
      jump(pen, a, b, a + Math.cos(turn + 1) * 11, b + Math.sin(turn + 1) * 11, seed + 5, '#8a2ae0', '#f0c0ff', 2)
    }
    for (let i = 0; i < 16; i++) {
      const bright = Math.sin(((along + grain(i, 5)) % 1) * Math.PI)
      const [x, y] = [Math.floor(grain(i, 2) * WIDE), Math.floor(grain(i, 6) * TALL)]
      dot(pen, x, y, '#f4c8ff', bright)
      if (bright > 0.75) for (const [a, b] of [[0, 0], ...BESIDE]) dot(pen, x + a, y + b, '#ffffff', bright)
    }
  },
}
