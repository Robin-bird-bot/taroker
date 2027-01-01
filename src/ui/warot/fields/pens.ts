import { noise, type Pen } from '../../feel/shapes'
import { mottle } from '../../feel/texture'
import { RAGGED } from '../../feel/sky'

/* What the Battlefields are drawn with: small squares on small canvases, which are shown enlarged. */

const TURN = Math.PI * 2

export function box(cx: Pen, x: number, y: number, wide: number, tall: number, color: string) {
  cx.fillStyle = color
  cx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(wide)), Math.max(1, Math.round(tall)))
}
/** A small cross, which looks like something that shines. */
export function glint(cx: Pen, x: number, y: number, reach: number, color: string) {
  cx.fillStyle = color
  cx.fillRect(x - reach, y, 2 * reach + 1, 1)
  cx.fillRect(x, y - reach, 1, 2 * reach + 1)
}
/** A circle of dots. With `gap` every so manieth is left out, and `turn` turns it. */
export function circle(cx: Pen, x: number, y: number, radius: number, color: string, { turn = 0, gap = 0 } = {}) {
  cx.fillStyle = color
  const dots = Math.ceil(radius * 6.3)
  for (let i = 0; i < dots; i++) {
    if (gap && i % gap === 0) continue
    const angle = turn + (i / dots) * TURN
    cx.fillRect(Math.round(x + Math.cos(angle) * radius), Math.round(y + Math.sin(angle) * radius), 1, 1)
  }
}
export function stroke(cx: Pen, [x0, y0]: readonly number[], [x1, y1]: readonly number[], color: string, wide = 1) {
  cx.fillStyle = color
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1
  for (let i = 0; i <= steps; i++) cx.fillRect(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), wide, wide)
}

/** Two triangles and letters nobody can read, turning in a ring. */
export function runes(cx: Pen, x: number, y: number, radius: number, t: number, [dark, light, bright]: readonly string[]) {
  const spot = (angle: number, far: number): [number, number] => [x + Math.cos(angle) * radius * far, y + Math.sin(angle) * radius * far]
  circle(cx, x, y, radius, light)
  circle(cx, x, y, radius - 2, dark, { turn: t * 0.2, gap: 3 })
  circle(cx, x, y, radius * 0.72, dark)
  circle(cx, x, y, radius * 1.16, dark, { turn: -t * 0.12, gap: 4 })
  for (const which of [0, 1]) {
    for (let i = 0; i < 3; i++) {
      const from = t * 0.16 * (which ? -1 : 1) + (which * TURN) / 6 + (i * TURN) / 3
      stroke(cx, spot(from, 0.72), spot(from + TURN / 3, 0.72), which ? dark : light)
    }
  }
  for (let i = 0; i < 14; i++) {
    const [left, top] = spot(t * 0.2 + (i / 14) * TURN, 0.86).map(Math.round)
    cx.fillStyle = i % 4 ? light : bright
    for (let dot = 0; dot < 9; dot++) if (noise(i * 9.1 + dot * 3.3) > 0.45) cx.fillRect(left - 1 + (dot % 3), top - 1 + Math.floor(dot / 3), 1, 1)
  }
}

const puffs = new Map<string, HTMLCanvasElement>()
/** A round cloud of one colour that thins out towards its edge. */
export function puff(radius: number, color: string): HTMLCanvasElement {
  const key = `${radius}${color}`
  const known = puffs.get(key)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = radius * 2 + 2
  const cx = canvas.getContext('2d')!
  cx.fillStyle = color
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const far = Math.hypot(x - radius, y - radius) / radius + (mottle(x * 5 + radius * 7, y * 5) - 0.5) * 0.7
      if (far < 1 && (1 - far) * 1.8 > RAGGED[(y & 3) * 4 + (x & 3)]) cx.fillRect(x, y, 1, 1)
    }
  }
  puffs.set(key, canvas)
  return canvas
}

// ---------- Lightning ----------

export type Path = [x: number, y: number][]
/** A jagged line from one spot to another. `rough` is how far it strays. */
export function jagged([x0, y0]: readonly number[], [x1, y1]: readonly number[], rough: number): Path {
  const [dx, dy] = [x1 - x0, y1 - y0]
  const long = Math.hypot(dx, dy) || 1
  const steps = Math.max(3, Math.round(long / 9))
  let away = 0
  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = i / steps
    away = i && i < steps ? away * 0.35 + (Math.random() - 0.5) * 2 * rough * Math.min(1, Math.sin(Math.PI * k) + 0.35) : 0
    return [x0 + dx * k - (dy / long) * away, y0 + dy * k + (dx / long) * away]
  })
}
const BOLT: [color: string, more: number][] = [['#2b3f9e', 4], ['#6f8cff', 2], ['#cfdcff', 1], ['#ffffff', 0]]
/** `glow` is how wide the light round it is, and `upto` how much of it is there yet. */
export function drawBolt(cx: Pen, path: Path, wide: number, glow = 1, upto = 1) {
  const parts = (path.length - 1) * upto
  for (const [color, more] of BOLT) {
    const size = Math.max(1, Math.round(wide + more * glow))
    if (!more && wide < 1) continue
    cx.fillStyle = color
    for (let i = 0; i < parts; i++) {
      const [[x0, y0], [x1, y1]] = [path[i], path[i + 1]]
      const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1
      for (let j = 0; j <= steps * Math.min(1, parts - i); j++) {
        cx.fillRect(Math.round(x0 + ((x1 - x0) * j) / steps - size / 2), Math.round(y0 + ((y1 - y0) * j) / steps - size / 2), size, size)
      }
    }
  }
}
