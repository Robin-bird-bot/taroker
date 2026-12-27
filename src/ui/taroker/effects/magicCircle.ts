import type { Suit } from '../../../engine/cards'
import { canvasSize, pixel } from '../../feel/canvas'
import { MARKS } from '../../feel/particles'
import { dot, halo, line, picture, sprite, type Pen } from '../../feel/shapes'

const SUITS: Suit[] = ['swords', 'cups', 'pentagrams', 'wands']
export const BLUES = ['#1395e0', '#7fd0ff', '#f5d2ae', '#ff8f1f']

/** When the circle began to turn, so that the show and the table draw one and the same circle. */
let since: number | null = null
export const startCircle = () => void (since = performance.now())
/** Seconds since then. After a reload it is there at once, fully grown. */
export const circleTime = () => (performance.now() - (since ??= performance.now() - 2000)) / 1000
export const endCircle = () => void (since = null)

/** The High Priestess's circle: rings, a star with eight points and the suits, turning against each other, with her crescent in front. `x`, `y` and `wide` are in screen pixels. */
export function magicCircle(cx: Pen, { x: px, y: py, wide }: { x: number; y: number; wide: number }, seconds: number) {
  const p = pixel()
  const [x, y, w] = [px / p, py / p, wide / p]
  const { width, height } = canvasSize()
  const full = Math.min(w * 2.15, height * 0.4, width * 0.46)
  const radius = full * (1 - (1 - Math.min(1, seconds / 0.6)) ** 3)
  halo(cx, x, y, radius * 1.25 * (1 + 0.04 * Math.sin(seconds * 3)), '#1053b2', 0.6)
  const circle = (r: number, color: string, size: number, apart: number, turn: number) => {
    const count = Math.ceil((r * Math.PI * 2) / apart)
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + seconds * turn
      dot(cx, x + Math.cos(angle) * r, y + Math.sin(angle) * r, size, color)
    }
  }
  circle(radius, '#1395e0', 2, 2, 0.2)
  circle(radius * 0.93, '#0f4a9e', 1, 2, 0.2)
  circle(radius * 0.62, '#1395e0', 1, 2, -0.3)
  const eighth = Math.PI / 4
  for (let i = 0; i < 8; i++) {
    const [a, b] = [i * eighth - seconds * 0.3, (i + 3) * eighth - seconds * 0.3]
    line(cx, x + Math.cos(a) * radius * 0.62, y + Math.sin(a) * radius * 0.62, x + Math.cos(b) * radius * 0.62, y + Math.sin(b) * radius * 0.62, 1, '#2a74dc', 2.2)
    const c = i * eighth + seconds * 0.35
    sprite(cx, MARKS[SUITS[i % 4]], x + Math.cos(c) * radius * 0.78, y + Math.sin(c) * radius * 0.78, i % 2 ? '#f5d2ae' : '#7fd0ff', '#0a1433', radius > 90 ? 2 : 1)
  }
  for (let i = 0; i < 34; i++) {
    const k = (seconds * 0.35 + i * 0.137) % 1
    const angle = i * 2.4 + seconds * 0.9 + k * 2
    const r = radius * (1.15 - k * 0.95)
    dot(cx, x + Math.cos(angle) * r, y + Math.sin(angle) * r, k > 0.6 ? 1 : 2, BLUES[i % 3])
  }
  const risen = Math.min(1, seconds / 0.7)
  picture(cx, 'crescent', x, y + w * 1.02 + (1 - risen) * w * 0.9, Math.max(1, Math.round((w * 1.5) / 58)), risen < 1 ? 0.35 + 0.65 * risen : 1)
}
