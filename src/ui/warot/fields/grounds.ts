import { mix } from '../../feel/run'
import { noise, type Pen } from '../../feel/shapes'
import { mottle, rgbOf, type Rgb } from '../../feel/texture'
import { box, circle, glint, puff, runes, stroke } from './pens'

/*
 * How each Battlefield looks: its ground, what floats in front of the cards, and its picture on a card. Storm is in storm.ts.
 * From design/feel/warot-battlefields.js.
 */

/** Something small that floats about. Where it began is given in parts of the field. */
export interface Mote {
  x: number
  y: number
  /** How large or how near it is, from 0 to 1, and how fast. */
  z: number
  speed: number
}
/** Worked out once for a field of this size. */
type Plan = Record<string, Float32Array>
export interface Ground {
  /** From dark to light. */
  tones: Rgb[]
  /** Of its frame, its name, and what its name stands on. */
  line: string
  name: string
  dark: string
  plan?: (width: number, height: number) => Plan
  /** How light a spot of the ground is, from 0 to 1. `i` is its number in the plan. */
  light: (x: number, y: number, height: number, t: number, plan: Plan, i: number) => number
  /** Drawn on the ground. */
  marks?: (cx: Pen, width: number, height: number, t: number) => void
  air: {
    count: number
    speed: readonly [from: number, to: number]
    /** `heart` is the middle of the whole table. */
    at: (mote: Mote, width: number, height: number, t: number, heart: readonly [number, number]) => [x: number, y: number]
    draw: (cx: Pen, x: number, y: number, mote: Mote, t: number) => void
    /** Along its lower edge. `isCard` says where a card lies, so that nothing covers its numbers. */
    edge?: (cx: Pen, width: number, height: number, t: number, isCard: (x: number) => boolean) => void
  }
  /** What stands on the small picture of 100 x 140. */
  card: (cx: Pen, t: number) => void
}

const TURN = Math.PI * 2
const tones = (...colors: string[]) => colors.map(rgbOf)
/** How far round its middle every spot is, in steps of the marks, and how far away. `flat` squeezes it. */
function rounds(width: number, height: number, flat = 1): { angle: Float32Array; far: Float32Array } {
  const angle = new Float32Array(width * height)
  const far = new Float32Array(width * height)
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const [dx, dy] = [x - width / 2, (y - height / 2) * flat]
      angle[i] = Math.atan2(dy, dx)
      far[i] = Math.hypot(dx, dy)
    }
  }
  return { angle, far }
}
const SMOOTH = 256 / TURN
const rising = ({ x, y }: Mote, width: number, height: number, sway: number): [number, number] => [x * width + sway, height - y * height]
const upwards = (mote: Mote, width: number, height: number, t: number, sway: number) => rising({ ...mote, y: (mote.y + t * mote.speed) % 1 }, width, height, sway)
const downwards = (mote: Mote, width: number, height: number, t: number, sway: number): [number, number] => [(((mote.x * width + sway) % width) + width) % width, ((mote.y + t * mote.speed) % 1) * height]

/** A gust of wind, from 1 to 0. Windy shows it. */
export const gust = { left: 0 }

export const GROUNDS: Record<string, Ground> = {
  magical: {
    tones: tones('#0b0518', '#180a34', '#2a1254', '#44207e', '#6a34ac', '#a468e0'),
    line: '#a468e0', name: '#ecd0ff', dark: '#12081f',
    plan: rounds,
    light(_x, _y, height, t, { angle, far }, i) {
      const r = far[i]
      const a = angle[i] * SMOOTH + r * 0.8 - t * 5
      const cloud = mottle(a * 2, r * 1.6 - t * 6)
      return 0.06 + 0.62 * cloud * (0.5 + 0.7 * mottle(a * 3 + 30, r * 2.4 + t * 3)) + 0.16 * Math.max(0, 1 - Math.abs(r - height * 0.38) / 7)
    },
    marks: (cx, width, height, t) => runes(cx, width / 2, height / 2, Math.min(height * 0.38, width * 0.3), t, ['#6a34ac', '#b87cf0', '#f4e0ff']),
    air: {
      count: 34, speed: [0.05, 0.14],
      at: (mote, width, height, t) => upwards(mote, width, height, t, Math.sin(t * 0.8 + mote.y * 9) * 5),
      draw(cx, x, y, { x: own, z }, t) {
        const shine = Math.sin(t * 3 + own * 40)
        cx.globalAlpha = 0.45 + 0.45 * shine
        if (shine > 0.6) glint(cx, x, y, 1, '#f4e0ff')
        else box(cx, x, y, z > 0.6 ? 2 : 1, z > 0.6 ? 2 : 1, z > 0.5 ? '#d9a4ff' : '#8fd0ff')
      },
    },
    card(cx, t) {
      runes(cx, 50, 64, 31, t * 1.6, ['#7a40c0', '#d09cff', '#ffffff'])
      for (let i = 0; i < 10; i++) {
        const up = (noise(i * 3) + t * (0.08 + 0.06 * noise(i))) % 1
        glint(cx, Math.round(8 + noise(i * 7) * 84), Math.round(136 - up * 130), i % 3 ? 0 : 1, '#f0d0ff')
      }
    },
  },

  fiery: {
    tones: tones('#0a0304', '#1a0706', '#360d07', '#6e1a0a', '#c4420c', '#ff8f1e', '#ffe07a'),
    line: '#d0480e', name: '#ffd08a', dark: '#160504',
    light(x, y, _height, t) {
      const wide = mottle(x * 1.5 + Math.sin(y * 0.05) * 8, y * 1.5 + 3)
      const fine = mottle(x * 3.4 + 40, y * 3.4 + 90)
      const crack = 1 - Math.min(1, Math.abs(wide * 0.66 + fine * 0.34 - 0.5) * 15)
      return 0.1 + 0.17 * fine + crack * (0.34 + 0.42 * mottle(x * 2 + t * 12, y * 2 - t * 5))
    },
    air: {
      count: 46, speed: [0.1, 0.32],
      at: (mote, width, height, t) => upwards(mote, width, height, t, Math.sin(t * 1.7 + mote.y * 20) * 4),
      draw(cx, x, y, { z }, t) {
        cx.globalAlpha = 0.9
        const size = z > 0.7 ? 2 : 1
        box(cx, x, y, size, size, ['#ffe07a', '#ff8f1e', '#f4541a'][Math.floor(z * 30 + t * 5) % 3])
      },
    },
    card(cx, t) {
      for (let x = 0; x < 100; x++) {
        const castle = x > 58 && x < 76 ? (x % 6 < 4 ? 26 : 22) : 0
        const top = 104 - 8 * Math.sin(x * 0.06 + 1) - castle - (x > 63 && x < 71 ? 12 : 0)
        box(cx, x, top, 1, 140 - top, '#0a0304')
      }
      for (let x = 0; x < 100; x++) {
        const tall = 20 + 34 * mottle(x * 5, t * 46) * (0.6 + 0.6 * mottle(x * 12 + 9, t * 90))
        for (const [share, color] of [[1, '#8a1a06'], [0.76, '#e0480e'], [0.5, '#ff9a26'], [0.26, '#ffe88a']] as const) box(cx, x, 140 - tall * share, 1, tall * share, color)
      }
      for (let i = 0; i < 14; i++) {
        const up = (noise(i * 3.1) + t * (0.16 + 0.2 * noise(i))) % 1
        const size = i % 4 ? 1 : 2
        box(cx, noise(i * 7.7) * 100 + Math.sin(t * 2 + i) * 3, 128 - up * 130, size, size, i % 2 ? '#ffb02e' : '#ff6a1c')
      }
    },
  },

  icy: {
    tones: tones('#081428', '#0f2a4e', '#1a4878', '#2f72a6', '#6cb2da', '#c4ecfc'),
    line: '#6cb2da', name: '#dcf6ff', dark: '#081428',
    plan: plates,
    light(x, y, _height, t, { ice }, i) {
      const shine = (((x + y * 0.7 - t * 26) % 230) + 230) % 230
      return ice[i] + (shine < 13 ? 0.17 : shine > 18 && shine < 22 ? 0.12 : 0)
    },
    air: {
      count: 60, speed: [0.05, 0.13],
      at: (mote, width, height, t) => downwards(mote, width, height, t, Math.sin(t * 0.9 + mote.y * 14) * 7 + t * 4),
      draw(cx, x, y, { z }) {
        cx.globalAlpha = 0.5 + 0.5 * z
        if (z > 0.82) glint(cx, x, y, 1, '#ffffff')
        else box(cx, x, y, z > 0.5 ? 2 : 1, z > 0.5 ? 2 : 1, '#e4f8ff')
      },
    },
    card(cx, t) {
      for (let x = 0; x < 100; x++) {
        for (const [color, high, apart, from, snow] of [['#1a4878', 78, 0.045, 2, '#8accec'], ['#0a1c38', 100, 0.07, 0, '#4a90bc']] as const) {
          const top = high - 20 * Math.abs(((x * apart + from) % 2) - 1) - 7 * mottle(x * 4 + from * 30, 10)
          box(cx, x, top, 1, 140 - top, color)
          box(cx, x, top, 1, 3 + 5 * mottle(x * 9, 30), snow)
        }
      }
      for (let i = 0; i < 34; i++) {
        const down = (noise(i * 3.7) + t * (0.07 + 0.08 * noise(i))) % 1
        const size = i % 3 ? 1 : 2
        box(cx, (noise(i * 9.1) * 100 + Math.sin(t + i) * 4 + 100) % 100, down * 140, size, size, '#f0fbff')
      }
    },
  },

  grassy: {
    tones: tones('#061208', '#0c2410', '#163c18', '#265e22', '#4a8a2a', '#96c848'),
    line: '#4a8a2a', name: '#dcf8a8', dark: '#061208',
    light(x, y, _height, t) {
      const blades = mottle(x * 9 + y * 0.6, y * 1.3 + x * 0.4)
      const wind = mottle(x * 1.1 - t * 13, y * 1.9 + t * 2)
      return 0.06 + 0.34 * blades + 0.5 * Math.max(0, wind - 0.36) * 1.5 * (0.5 + blades)
    },
    air: {
      count: 16, speed: [0, 1],
      at: ({ x, y }, width, height, t) => [x * width + Math.sin(t * 0.5 + y * 30) * 14, y * height + Math.sin(t * 0.7 + x * 30) * 8],
      draw(cx, x, y, { speed }, t) {
        const shine = Math.sin(t * 1.6 + speed * 40)
        if (shine < 0) return
        cx.globalAlpha = shine * 0.4
        glint(cx, x, y, 1, '#e8ff8a')
        cx.globalAlpha = shine
        box(cx, x, y, 1, 1, '#fbffd8')
      },
      edge(cx, width, height, t, isCard) {
        const size = Math.min(1, height / 75)
        for (let x = 0; x < width; x++) {
          if (isCard(x)) continue
          const tall = size * (5 + 15 * noise(x * 1.7)) * (0.55 + 0.6 * mottle(x * 3, 20))
          const sway = Math.sin(t * 1.5 + x * 0.06) * 2.4 + Math.sin(t * 0.7 + x * 0.021) * 2
          cx.fillStyle = ['#0f2c12', '#1c4a1c', '#33701f', '#5a9a2c'][Math.floor(noise(x * 5.3) * 4)]
          for (let j = 0; j < tall; j++) cx.fillRect(Math.round(x + sway * (j / tall) ** 2), height - j, 1, 1)
        }
      },
    },
    card(cx, t) {
      box(cx, 66, 34, 17, 17, '#dff0a0')
      box(cx, 64, 37, 21, 11, '#dff0a0')
      box(cx, 69, 31, 11, 23, '#dff0a0')
      for (const [color, high, sways, luck] of [['#0a2410', 64, 0.7, 3], ['#17441a', 50, 1, 11], ['#2f6e20', 38, 1.4, 23], ['#5c9c2c', 24, 1.8, 41]] as const) {
        cx.fillStyle = color
        for (let x = 0; x < 100; x++) {
          const tall = high * (0.5 + 0.6 * noise(x * luck * 0.37 + luck))
          const sway = (Math.sin(t * 1.5 + x * 0.07 + luck) * 4 + Math.sin(t * 0.6 + x * 0.03) * 3) * sways
          for (let j = 0; j < tall; j++) cx.fillRect(Math.round(x + sway * (j / tall) ** 2 * 0.6), 139 - j, 1, 1)
        }
      }
      for (let i = 0; i < 7; i++) {
        const shine = Math.sin(t * 1.7 + i * 2.1)
        if (shine > 0) glint(cx, Math.round(12 + noise(i * 7) * 76 + Math.sin(t * 0.5 + i) * 5), Math.round(48 + noise(i * 3) * 46), shine > 0.6 ? 1 : 0, '#f4ffb0')
      }
    },
  },

  holy: {
    tones: tones('#1a1206', '#33240e', '#58401a', '#86662c', '#bd9a4c', '#f2dc98'),
    line: '#bd9a4c', name: '#fff2cc', dark: '#1a1206',
    plan: rounds,
    light(x, y, height, t, { angle, far }, i) {
      const rays = Math.sin(angle[i] * 12 + t * 0.22)
      const slow = Math.sin(angle[i] * 7 - t * 0.16)
      return 0.1 + 0.3 * Math.max(0, rays) * (0.6 + 0.4 * slow) + 0.16 * mottle(x * 1.4, y * 1.4 + t * 3) + 0.3 * Math.max(0, 1 - far[i] / (height * 0.5))
    },
    marks(cx, width, height, t) {
      const [x, y] = [width / 2, height / 2]
      const radius = Math.min(height * 0.3, width * 0.22)
      circle(cx, x, y, radius, '#f2dc98')
      circle(cx, x, y, radius - 2, '#bd9a4c')
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * TURN + t * 0.05
        const end = radius * (i % 2 ? 1.22 : 1.42)
        stroke(cx, [x + Math.cos(angle) * (radius + 3), y + Math.sin(angle) * (radius + 3)], [x + Math.cos(angle) * end, y + Math.sin(angle) * end], i % 2 ? '#bd9a4c' : '#f2dc98')
      }
    },
    air: {
      count: 30, speed: [0.02, 0.06],
      at: (mote, width, height, t) => [mote.x * width + Math.sin(t * 0.6 + mote.y * 20) * 6, ((mote.y + t * mote.speed) % 1) * height],
      draw(cx, x, y, { x: own }, t) {
        const shine = 0.5 + 0.5 * Math.sin(t * 2.4 + own * 50)
        cx.globalAlpha = 0.25 + 0.65 * shine
        if (shine > 0.85) glint(cx, x, y, 2, '#fffbe6')
        else box(cx, x, y, 1, 1, '#ffe9a8')
      },
    },
    card(cx, t) {
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * TURN + t * 0.12
        const end = i % 2 ? 70 : 120
        stroke(cx, [50 + Math.cos(angle) * 22, 52 + Math.sin(angle) * 22], [50 + Math.cos(angle) * end, 52 + Math.sin(angle) * end], i % 2 ? '#86662c' : '#d8b868', i % 2 ? 1 : 2)
      }
      for (let r = 0; r < 17; r++) circle(cx, 50, 52, r, r < 12 ? '#fff6d8' : '#ffdc7a')
      for (const x of [2, 14, 78, 90]) {
        box(cx, x, 78, 9, 62, '#33240e')
        box(cx, x, 78, 2, 62, '#86662c')
        box(cx, x - 2, 75, 13, 4, '#58401a')
      }
      box(cx, 0, 104, 100, 36, '#1a1206')
    },
  },

  smoky: {
    tones: tones('#0a080c', '#151218', '#241f28', '#38313c', '#544a58', '#7c707e'),
    line: '#7c707e', name: '#eae0ec', dark: '#0a080c',
    light(x, y, _height, t) {
      const slow = mottle(x * 1.1 + t * 7, y * 1.7 - t * 4)
      return 0.05 + 0.95 * slow * (0.3 + 0.95 * mottle(x * 2.3 - t * 5 + slow * 30, y * 3.2 + t * 3))
    },
    air: {
      count: 11, speed: [0.015, 0.045],
      at: ({ x, y, speed }, width, height, t) => [((x * (width + 80) + t * speed * width) % (width + 80)) - 40, y * height + Math.sin(t * 0.4 + x * 20) * 7],
      draw(cx, x, y, { z }) {
        cx.globalAlpha = 0.24
        const cloud = puff(10 + Math.round(z * 14), z > 0.5 ? '#6a606e' : '#443c48')
        cx.drawImage(cloud, Math.round(x - cloud.width / 2), Math.round(y - cloud.height / 2))
      },
    },
    card(cx, t) {
      for (let x = 0; x < 100; x++) {
        const chimney = x > 10 && x < 26 ? (x % 6 < 4 ? 44 : 39) : x > 70 && x < 84 ? 30 - ((x * 7) % 9) : x > 40 && x < 52 ? 16 + ((x * 5) % 7) : 0
        box(cx, x, 112 - chimney, 1, 28 + chimney, '#060508')
      }
      for (let i = 0; i < 13; i++) {
        const up = (noise(i * 4.3) + t * (0.05 + 0.05 * noise(i))) % 1
        const cloud = puff(8 + Math.round(up * 12), ['#38313c', '#544a58', '#7c707e'][i % 3])
        cx.globalAlpha = 0.8 * (1 - up)
        cx.drawImage(cloud, Math.round([17, 46, 77][i % 3] + Math.sin(t * 0.5 + i) * 7 + up * 16 - cloud.width / 2), Math.round(104 - up * 110 - cloud.height / 2))
      }
      cx.globalAlpha = 1
    },
  },

  void: {
    tones: tones('#020105', '#06030f', '#110828', '#26124e', '#4c2690', '#9a62e4', '#f0d8ff'),
    line: '#6a3cc0', name: '#dcc0ff', dark: '#040209',
    plan(width, height) {
      const stars = new Float32Array(width * height)
      for (let i = 0; i < stars.length; i++) stars[i] = noise(i * 1.37) > 0.993 ? noise(i * 2.1) : 0
      return { ...rounds(width, height, 1.5), stars }
    },
    light(_x, _y, height, t, { angle, far, stars }, i) {
      const r = far[i]
      const hole = height * 0.2
      if (r < hole) return 0
      const a = angle[i] * SMOOTH + 260 / ((r / height) * 3 + 1) - t * 16
      const near = Math.exp(-(r - hole) / (height * 0.24))
      const star = stars[i] ? (0.5 + 0.5 * Math.sin(t * 3 + stars[i] * 60)) * (1 - near) : 0
      return 0.04 + near * (0.25 + 0.75 * mottle(a * 2, r * 2.6 + t * 9)) + (r < hole + 1.6 ? 0.5 : 0) + star
    },
    air: {
      count: 40, speed: [0.08, 0.24],
      at({ x, y, speed }, width, _height, t, [left, top]) {
        const in_ = (y + t * speed) % 1
        const angle = x * TURN + in_ * 5
        const r = (1 - in_) ** 1.3 * width * 0.55
        return [left + Math.cos(angle) * r, top + Math.sin(angle) * r * 0.5]
      },
      draw(cx, x, y, { z }) {
        cx.globalAlpha = 0.8
        box(cx, x, y, z > 0.75 ? 2 : 1, z > 0.75 ? 2 : 1, z > 0.5 ? '#dcc0ff' : '#7a4ad0')
      },
    },
    card(cx, t) {
      for (let i = 0; i < 30; i++) {
        const near = (noise(i * 3.3) + t * 0.13) % 1
        const angle = noise(i * 7) * TURN + near * 5
        const r = (1 - near) * 70
        box(cx, 50 + Math.cos(angle) * r, 62 + Math.sin(angle) * r * 0.8, 1, 1, i % 2 ? '#dcc0ff' : '#8a5ae0')
      }
      if ((t * 1.3) % 1 < 0.1) for (let j = 0; j < 4; j++) box(cx, 0, 30 + noise(t * 9 + j) * 70, 100, 1, j % 2 ? '#9a62e4' : '#26124e')
    },
  },

  golden: {
    tones: tones('#140c02', '#281a06', '#48300c', '#785414', '#b8861e', '#f2c23c', '#fff0a8'),
    line: '#b8861e', name: '#ffe88a', dark: '#140c02',
    light(x, y, _height, t) {
      const fine = mottle(x * 4 + 9, y * 4)
      const vein = 1 - Math.min(1, Math.abs(mottle(x * 1.7, y * 1.7 + 20) * 0.7 + fine * 0.3 - 0.5) * 13)
      const shine = (((x + y * 0.8 - t * 34) % 190) + 190) % 190
      return 0.12 + 0.2 * fine + vein * 0.36 + (shine < 16 ? 0.24 * (0.4 + vein) : 0)
    },
    air: {
      count: 20, speed: [0, 1],
      at: ({ x, y }, width, height) => [x * width, y * height],
      draw(cx, x, y, { speed }, t) {
        const along = (t * 0.55 + speed * 7) % 1.8
        if (along > 0.5) return
        cx.globalAlpha = 1
        glint(cx, x, y, Math.max(0, Math.round(3.4 * Math.sin((along / 0.5) * Math.PI))), '#ffe88a')
        box(cx, x, y, 1, 1, '#fff')
      },
    },
    card(cx, t) {
      for (let i = 0; i < 64; i++) {
        const x = 8 + noise(i * 3.7) * 84
        const y = 138 - Math.max(0, 1 - Math.abs(x - 50) / 52) * 62 * noise(i * 5.1)
        box(cx, x - 6, y - 3, 13, 7, '#3c2606')
        box(cx, x - 5, y - 3, 11, 5, i % 3 ? '#c8921e' : '#e8b434')
        box(cx, x - 4, y - 3, 9, 2, '#ffe07a')
      }
      for (let i = 0; i < 7; i++) {
        const along = (t * 0.6 + i * 0.29) % 2
        if (along < 0.6) glint(cx, Math.round(14 + noise(i * 9) * 72), Math.round(62 + noise(i * 4) * 60), Math.max(0, Math.round(5 * Math.sin((along / 0.6) * Math.PI))), '#fffbe0')
      }
      for (let i = 0; i < 4; i++) {
        const down = (noise(i * 3) + t * 0.3) % 1
        const wide = Math.abs(Math.cos(t * 5 + i)) * 7 + 1
        box(cx, 20 + i * 20 - wide / 2, down * 110 - 8, wide, 8, '#e8b434')
        box(cx, 20 + i * 20 - wide / 2, down * 110 - 8, Math.max(1, wide / 3), 8, '#fff0a8')
      }
    },
  },

  windy: {
    tones: tones('#071214', '#0e2326', '#1a3c40', '#2f5e62', '#5e9490', '#b4dcd2'),
    line: '#5e9490', name: '#dcf8f0', dark: '#071214',
    light(x, y, _height, t) {
      const bent = y + 9 * Math.sin(x * 0.035 + t * 0.8) + 4 * Math.sin(x * 0.08 - t * 0.5)
      const streak = mottle(x * 0.8 - t * 46, bent * 5)
      return 0.07 + 0.75 * streak * streak + 0.12 * mottle(x * 1.4 - t * 14, y * 2)
    },
    air: {
      count: 22, speed: [0.28, 0.62],
      at: ({ x, y, speed }, width, height, t) => [((x * (width + 40) + t * speed * width) % (width + 40)) - 20, y * height + Math.sin(t * 2.2 + x * 30) * 9],
      draw(cx, x, y, { x: own, z }, t) {
        if (z <= 0.55) {
          cx.globalAlpha = 0.28
          return box(cx, x - 16, y, 17, 1, '#e8fffa')
        }
        // A leaf
        const isUp = Math.sin(t * 9 + own * 30) > 0
        const color = z > 0.8 ? '#c8d86a' : '#7aa84a'
        cx.globalAlpha = 0.95
        box(cx, x, y, 3, isUp ? 2 : 1, color)
        box(cx, x + (isUp ? 1 : 0), y + (isUp ? -1 : 1), 2, 1, color)
      },
      edge(cx, width, height, t) {
        if (gust.left <= 0) return
        gust.left -= 0.045
        cx.globalAlpha = Math.max(0, Math.min(0.7, gust.left))
        for (let i = 0; i < 16; i++) {
          const x = ((t * width * 2.2 + i * 61) % (width + 90)) - 90
          box(cx, x, noise(i * 7) * height + Math.sin(x * 0.05 + i) * 5, 70 * noise(i * 3) + 14, i % 4 ? 1 : 2, '#e8fffa')
        }
      },
    },
    card(cx, t) {
      for (let x = 0; x < 100; x++) {
        const top = 116 + 4 * Math.sin(x * 0.07)
        box(cx, x, top, 1, 140 - top, '#050d0e')
      }
      for (const [left, tall, size] of [[24, 56, 1], [66, 40, 0.8], [88, 30, 0.7]] as const) {
        for (let j = 0; j < tall; j++) box(cx, left + (j / tall) ** 2 * 22 * size * (1 + 0.12 * Math.sin(t * 3 + left)), 116 - j, j < tall * 0.5 ? 3 : 2, 1, '#050d0e')
        for (let i = 0; i < 34; i++) box(cx, left + 20 * size + noise(i * 3 + left) * 24 * size + Math.sin(t * 5 + i) * 1.5, 111 - tall + noise(i * 7 + left) * 15 * size, 5, 2, '#0b2024')
      }
      for (let i = 0; i < 9; i++) {
        const x = ((noise(i * 3) * 160 + t * (60 + 50 * noise(i))) % 160) - 40
        box(cx, x, 20 + i * 11 + Math.sin(x * 0.06 + i) * 5, 16 + 24 * noise(i * 5), 1, '#b4dcd2')
        if (i % 2) box(cx, x * 1.1, 26 + i * 10 + Math.sin(x * 0.09) * 8, 3, 2, '#c8d86a')
      }
    },
  },
}

/** Broken ice: how light every spot of it is. Each belongs to the nearest of many spots, and between two of them is a crack. */
function plates(width: number, height: number): Plan {
  const ice = new Float32Array(width * height)
  const count = Math.round((width * height) / 520) + 6
  const spots = Array.from({ length: count }, (_, i) => ({ x: noise(i * 3.3 + 1) * width, y: noise(i * 5.7 + 2) * height, tone: noise(i * 9.1) }))
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      let [first, second, tone] = [Infinity, Infinity, 0]
      for (const spot of spots) {
        const far = (spot.x - x) ** 2 + (spot.y - y) ** 2
        if (far < first) [first, second, tone] = [far, first, spot.tone]
        else if (far < second) second = far
      }
      const edge = Math.sqrt(second) - Math.sqrt(first)
      ice[i] = edge < 1 ? 0.78 : edge < 2 ? 0.12 + tone * 0.2 : 0.16 + tone * 0.26 + 0.1 * mottle(x * 3, y * 3)
    }
  }
  return { ice }
}

/** Every colour so far on its way to another. */
export const between = (from: readonly Rgb[], to: readonly Rgb[], k: number): Rgb[] => from.map((color, i) => color.map((part, j) => mix(part, to[i][j], k)) as Rgb)
