import { fitCanvas, paint, pixel } from './canvas'
import { onStop, wantsStillness } from './run'
import { middle, type Spot } from './stage'

/*
 * The aiming arrow: a line of moving dashes that arcs up off the table, thicker where it is nearest to you,
 * with its shadow on the table below.
 */

interface Arrow {
  from: Spot
  to: Spot
  color: string
  /** Putting a card down has a smaller arrow than attacking with one. */
  small: boolean
  /** It goes straight there, so that it covers nothing above its end. */
  isStraight: boolean
  since: number
}
let arrow: Arrow | null = null

const EDGE = '#0a0810'
const LIGHT = '#fbf1de'

/** Points from one place on screen to another. Call it again whenever the pointer moves. */
export function aimTo(from: Spot, to: Spot, color: string, { small = false, isStraight = false } = {}) {
  fitCanvas()
  const scaled = ([x, y]: Spot): Spot => [x / pixel(), y / pixel()]
  const isNew = arrow?.color !== color
  arrow = { from: scaled(from), to: scaled(to), color, small, isStraight, since: arrow && !isNew ? arrow.since : performance.now() }
  paint(draw)
}

export function aimAt(from: Element, to: Element, color: string) {
  arrow = null
  aimTo(middle(from), middle(to), color)
}

/** The arrow that was up last: how long for, and when it went. */
let last = { long: 0, at: 0 }
export function aimOff() {
  const now = performance.now()
  if (arrow) last = { long: now - arrow.since, at: now }
  arrow = null
}
onStop(aimOff)
/** How long the arrow has been up, in milliseconds. One that went a moment ago still counts. */
export const aimedFor = () => (arrow ? performance.now() - arrow.since : performance.now() - last.at < 120 ? last.long : 0)

function draw(cx: CanvasRenderingContext2D, now: number): boolean {
  if (!arrow) return false
  const { from, to, color, small, isStraight, since } = arrow
  const [x0, y0] = from
  const [x1, y1] = to
  const long = Math.max(1, Math.hypot(x1 - x0, y1 - y0))
  if (long < 9) return true
  const still = wantsStillness()
  const size = small ? 0.62 : 1
  const grown = still ? 1 : Math.min(1, (now - since) / 140)
  // It bows upward, unless that would leave the top of the screen. A target straight ahead makes it bow to the side.
  const rise = (long * 0.34 + 10) * (small ? 0.6 : Math.min(1, long / 50))
  const lift = Math.min(y0, y1) - rise < 4 ? rise * -0.55 : rise
  const across = Math.abs(x1 - x0) / (long * 0.4)
  const bow = (x1 - x0) * 0.1 + (across < 1 ? long * (small ? 0.13 : 0.3) * (1 - across) : 0)
  const bend = isStraight ? 0 : 1
  const at = (k: number) => {
    const high = Math.sin(Math.PI * k)
    return { x: x0 + (x1 - x0) * k + bow * high * bend, y: y0 + (y1 - y0) * k - lift * high * bend, wide: Math.round((2 + high * 3.4) * size) }
  }
  const square = (x: number, y: number, wide: number, fill: string) => {
    cx.fillStyle = fill
    cx.fillRect(Math.round(x - wide / 2), Math.round(y - wide / 2), wide, wide)
  }

  const end = 0.93 * grown
  const dash = small ? 7 : 10
  const run = still ? 0 : (now - since) / 38
  const count = Math.ceil(long * 2.2)
  const steps: number[] = []
  for (let i = 0; i < count; i++) {
    const k = i / count
    if (k <= end && (((k * long - run) % dash) + dash) % dash < dash * 0.58) steps.push(k)
  }
  for (const k of steps) square(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 2, 2, 'rgb(0 0 0 / 40%)')
  for (const k of steps) {
    const { x, y, wide } = at(k)
    square(x + 1, y + Math.ceil(wide / 2), wide + 1, EDGE)
  }
  for (const k of steps) {
    const { x, y, wide } = at(k)
    square(x, y, wide, color)
  }
  for (const k of steps) {
    const { x, y, wide } = at(k)
    if (wide > 3) square(x - 1, y - wide / 2 + 1, 1, LIGHT)
  }

  const tip = at(end)
  const behind = at(end - 0.05)
  const angle = Math.atan2(tip.y - behind.y, tip.x - behind.x)
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const head = 10 * size
  const bob = still ? 0 : Math.sin(now / 110) * 1.2
  for (const [off, fill] of [[1.6, EDGE], [0, color]] as const) {
    for (let back = 0; back < head; back += 0.5) {
      for (let side = back * -0.8; side <= back * 0.8; side += 0.5) {
        const ahead = head * 0.7 + bob - back
        square(tip.x + cos * ahead - sin * side + off * 0.6, tip.y + sin * ahead + cos * side + off, 1, fill)
      }
    }
  }
  return true
}
