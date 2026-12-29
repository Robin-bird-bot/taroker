import type { Theme } from '../../../games/taroker/themes'
import { asset } from '../../assets'
import { fitCanvas, pixel } from '../../feel/canvas'
import { shake } from '../../feel/moves'
import { burst, ring, shot } from '../../feel/particles'
import { isSkipping, later, level } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import type { Spot } from '../../feel/stage'
import { runesOut } from './strikes'

/* What breaks out around a themed Tarot when it is played. Each theme has its own. */

type Pen = CanvasRenderingContext2D

/** What burns in the colours of each theme. */
export const THEME_COLORS: Record<Theme, string[]> = {
  fiery: ['#ffe27a', '#ff9a1f', '#d8320c'],
  celestial: ['#fff6dc', '#f6cf78', '#8fa9ff'],
  corrupted: ['#ff3a3a', '#a81222', '#160205'],
  plagued: ['#567f22', '#86a82c', '#c9e04a'],
  hexed: ['#ff6ad5', '#c98aff', '#8f5bff'],
}

const pictures = new Map<string, HTMLImageElement>()
/** Fetches the two pictures that turn, so that neither comes late. */
export function fetchThemePictures() {
  for (const name of ['wheel', 'vortex']) {
    if (pictures.has(name)) continue
    const image = new Image()
    image.src = asset(`art/themed/${name}.png`)
    pictures.set(name, image)
  }
}
/** Draws one of them, turned. */
function turned(cx: Pen, name: string, [x, y]: Spot, size: number, angle: number, bright: number) {
  const image = pictures.get(name)
  if (!image?.naturalWidth || size < 2) return
  cx.save()
  cx.imageSmoothingEnabled = false
  cx.globalAlpha = bright
  cx.translate(Math.round(x), Math.round(y))
  cx.rotate(angle)
  cx.drawImage(image, -size / 2, -size / 2, size, size)
  cx.restore()
}
/** A filled circle of square pixels. */
function blob(cx: Pen, x: number, y: number, radius: number, color: string) {
  cx.fillStyle = color
  const high = Math.round(radius)
  for (let j = -high; j <= high; j++) {
    const wide = Math.round(Math.sqrt(Math.max(0, radius * radius - j * j)))
    cx.fillRect(Math.round(x) - wide, Math.round(y) + j, wide * 2 + 1, 1)
  }
}

/** `at` is the middle of the card and `r` its width, in pixels of the canvas. */
type Show = (at: Spot, r: number, screen: { at: Spot; wide: number }) => void

const SHOWS: Record<Theme, Show> = {
  // Flames all round the card.
  fiery([x, y], r, { at, wide }) {
    sound.blaze()
    shake(1.6)
    shot(900, (cx, k) => {
      const grown = k < 0.2 ? k / 0.2 : k > 0.7 ? (1 - k) / 0.3 : 1
      for (let i = 0; i < 46; i++) {
        const angle = (i / 46) * 6.283
        const long = r * (0.7 + 0.5 * Math.abs(Math.sin(i * 2.7 + k * 16))) * grown
        const [fromX, fromY] = [x + Math.cos(angle) * r * 0.55, y + Math.sin(angle) * r * 0.75]
        for (let d = 0; d < long; d += 2) {
          dot(cx, fromX + Math.cos(angle) * d * 0.25 + Math.sin(d * 0.3 + k * 20 + i) * 1.4, fromY - d, Math.max(1, (1 - d / long) * 5), d < long * 0.3 ? '#ffe27a' : d < long * 0.65 ? '#ff9a1f' : '#d8320c')
        }
      }
    })
    burst(at, { n: 60, colors: THEME_COLORS.fiery, speed: 3, up: 2.6, g: -0.02, life: 46, spread: wide })
  },

  // Nine stars appear around it, and a line joins them one by one.
  celestial([x, y], r, { at }) {
    sound.glow()
    for (let i = 0; i < 7; i++) later(i * 60, () => sound.star(i, 7))
    const stars = Array.from({ length: 9 }, (_, i): Spot => {
      const angle = i * 2.4 + 0.4
      const far = r * (0.75 + 0.55 * ((i * 0.37) % 1))
      return [x + Math.cos(angle) * far, y + Math.sin(angle) * far * 1.15]
    })
    shot(1050, (cx, k) => {
      if (k > 0.8 && Math.floor(k * 50) % 2) return
      const joined = Math.min(1, k / 0.6) * (stars.length - 1)
      for (let i = 0; i < joined; i++) {
        const [[a, b], [c, d]] = [stars[i], stars[i + 1]]
        const long = Math.hypot(c - a, d - b)
        for (let j = 0; j < long * Math.min(1, joined - i); j += 3) dot(cx, a + ((c - a) * j) / long, b + ((d - b) * j) / long, 1, '#f6cf78')
      }
      stars.forEach(([a, b], i) => {
        if (i > joined) return
        const size = i % 2 ? 2 : 3
        dot(cx, a, b, size + 1, '#fff6dc')
        const rays = size + Math.round(Math.sin(k * 18 + i) * 1.5 + 1.5)
        for (const [across, down] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let j = 2; j <= rays + 1; j++) dot(cx, a + across * j, b + down * j, 1, '#ffd25a')
      })
    })
    ring(at, '#fff6dc', r * 1.5, 2)
  },

  // Space tears open behind it and arms reach out.
  corrupted([x, y], r) {
    sound.tear()
    shake(2)
    shot(900, (cx, k) => {
      const grown = k < 0.35 ? k / 0.35 : k > 0.65 ? (1 - k) / 0.35 : 1
      turned(cx, 'vortex', [x, y], r * 3.6 * grown, k * 7, 0.9)
      for (let n = 0; n < 8; n++) {
        let angle = (n / 8) * 6.283 + 0.3
        let [px, py] = [x + Math.cos(angle) * r * 0.25, y + Math.sin(angle) * r * 0.45]
        const arm: [number, number, number][] = []
        for (let s = 0; s < 64 * grown; s++) {
          const along = s / 63
          angle += (n % 2 ? 1 : -1) * (0.012 + along * along * 0.13) + Math.sin(k * 11 + n * 2 - along * 6) * 0.022
          px += Math.cos(angle) * r * 0.024
          py += Math.sin(angle) * r * 0.026
          arm.push([px, py, (1 - along * 0.82) * r * 0.2 + 1])
        }
        for (const [a, b, w] of arm) dot(cx, a, b, w + 3, '#160205')
        for (const [a, b, w] of arm) dot(cx, a, b, w, '#6b0a14')
        for (const [a, b, w] of arm) dot(cx, a - w * 0.12, b - w * 0.2, w * 0.45, '#a81222')
        arm.forEach(([a, b, w], s) => s % 6 === 1 && dot(cx, a + w * 0.1, b + w * 0.24, Math.max(1, w * 0.3), '#ff3a3a'))
      }
    })
  },

  // Slime wells up around it and drips.
  plagued([x, y], r, { at, wide }) {
    sound.ooze()
    later(200, () => sound.ooze())
    shake(1)
    const drops = Array.from({ length: 22 }, (_, i) => ({ angle: i * 2.4, far: r * (0.45 + 0.55 * ((i * 0.41) % 1)), size: r * (i % 4 === 0 ? 0.26 : 0.08 + 0.1 * ((i * 0.73) % 1)) }))
    shot(1050, (cx, k) => {
      const grown = Math.min(1, k / 0.25)
      const left = k > 0.8 ? (1 - k) / 0.2 : 1
      for (const [more, color] of [[3, '#0c1a10'], [0, '#46553a'], [-3, '#86a82c']] as const) {
        for (const { angle, far, size } of drops) {
          const radius = (size + more) * grown * left
          if (radius <= 0) continue
          const [a, b] = [x + Math.cos(angle) * far * grown, y + Math.sin(angle) * far * grown]
          const long = k * r * 0.6 * ((angle * 1.7) % 1)
          blob(cx, a, b, radius, color)
          for (let j = 0; j < long; j++) dot(cx, a, b + radius * 0.6 + j, Math.max(1, radius * (1.1 - (0.75 * j) / long)), color)
          if (more < 0) dot(cx, a - radius * 0.3, b - radius * 0.3, Math.max(1, radius * 0.3), '#d8f070')
        }
      }
    })
    burst(at, { n: 40, colors: [...THEME_COLORS.plagued, '#1c3310'], speed: 3, up: 0.8, life: 36, spread: wide })
  },

  // A wheel of signs turns behind it and runes fly out.
  hexed([x, y], r, { at, wide }) {
    sound.hexing()
    sound.omen()
    runesOut(at, wide * 1.5)
    later(170, () => runesOut(at, wide * 1.1))
    ring(at, '#ff6ad5', r * 1.3, 3)
    later(140, () => ring(at, '#8f5bff', r * 1.7, 3))
    shot(800, (cx, k) => {
      if (k > 0.75 && Math.floor(k * 50) % 2) return
      const radius = r * 1.15 * Math.min(1, k * 4)
      turned(cx, 'wheel', [x, y], radius * 2.3, k * 1.6, 0.85)
      const dots = Math.ceil(radius * 3)
      for (let i = 0; i < dots; i++) {
        if (i % 5 > 2) continue
        const angle = (i / dots) * 6.283 + k * 2
        dot(cx, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 2, i % 2 ? '#c98aff' : '#ff6ad5')
      }
    })
  },
}

/** Plays it around something `wide` pixels wide. It goes on by itself. */
export function themeShow(theme: Theme, at: Spot, wide: number) {
  if (!level() || isSkipping()) return
  fetchThemePictures()
  fitCanvas()
  SHOWS[theme](onCanvas(at), wide / pixel(), { at, wide })
}
