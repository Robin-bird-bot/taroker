import { cue } from '../../../feel/cues'
import { shake } from '../../../feel/moves'
import { burst, ring } from '../../../feel/particles'
import { alive, frames, isSkipping, later, level, move, nap, speed } from '../../../feel/run'
import { drawHole, makeHole, type Hole } from '../../../feel/skies/hole'
import type { Pen } from '../../../feel/skies/pen'
import { stage, type Spot } from '../../../feel/stage'
import { fade, fadeWords, wholeScreen, writeWords, type Reveal } from './parts'

/** Everything that falls in: small things one by one, and at last the table itself. */
const FALLS = '.seat, .hand, .gains, .fan-card, .legend, .message, .your-rituals > li, .pile, .tb, .controls .box, .table-top, .table-sky, .rare-sky, .table-border, .fan-size'
const TABLE = '.table-top, .table-sky, .rare-sky, .table-border'
/** How long it takes until everything is gone. */
const SINKS = 2300

interface Falling {
  element: Element
  /** How far it is from the hole. */
  x: number
  y: number
  isTable: boolean
  way: number
}
function falling([cx, cy]: Spot): Falling[] {
  const all = [...(stage.element?.querySelectorAll(FALLS) ?? [])].filter((element) => element.getClientRects().length > 0)
  return all
    .filter((element) => !all.some((other) => other !== element && other.contains(element)))
    .map((element, i) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return { element, x: cx - left - width / 2, y: cy - top - height / 2, isTable: element.matches(TABLE), way: i % 2 ? 1 : -1 }
    })
}
/** First it trembles where it is, then it is torn loose and spins in. What is closer goes first. */
function sink({ element, x, y, isTable, way }: Falling, i: number, farthest: number): Animation {
  const holds = isTable ? 0.56 : 0.2 + (Math.hypot(x, y) / farthest) * 0.42
  const turns = isTable ? 0 : way * (150 + ((i * 23) % 160))
  return move(
    element,
    frames((k) => {
      const trembles = Math.min(1, k / holds) * (1 - Math.max(0, (k - holds) / (1 - holds)))
      const gone = Math.max(0, (k - holds) / (1 - holds)) ** 3
      const [cos, sin] = [Math.cos(gone * 2.2 * way) * (1 - gone), Math.sin(gone * 2.2 * way) * (1 - gone)]
      const shaking = Math.sin(k * 60 + i * 2) * trembles * 0.35 * stage.u
      return {
        translate: `${x - (x * cos - y * sin) + x * 0.03 * trembles + shaking}px ${y - (x * sin + y * cos) + y * 0.03 * trembles}px`,
        scale: `${1 - gone}`,
        rotate: `${turns * gone}deg`,
      }
    }, 44),
    SINKS,
    { fill: 'both' },
  )
}
/** Threads of light that are pulled in. */
function drawPull(pen: Pen, wide: number, high: number, cx: number, cy: number, time: number, pull: number) {
  const threads = level() > 1 ? 150 : 50
  const long = 2 + pull * 9
  for (let i = 0; i < threads; i++) {
    const far = 1 - ((time * (0.25 + pull * 0.9) * (0.6 + (i % 7) * 0.12) + i * 0.173) % 1)
    const angle = i * 2.399 + time * (0.5 + pull) + (1 - far) * 2.6
    pen.fillStyle = i % 5 ? '#ffb45a' : '#ffffff'
    for (let j = 0; j < long; j++) {
      const r = far * far * Math.hypot(wide, high) * 0.62 + j * 1.6
      pen.globalAlpha = (1 - j / long) * Math.min(1, pull * 1.4)
      pen.fillRect(Math.round(cx + Math.cos(angle - j * 0.012 * pull) * r), Math.round(cy + Math.sin(angle - j * 0.012 * pull) * r), 1, 1)
    }
  }
  pen.globalAlpha = 1
}
/** A plain black circle with a burning edge, while it grows. */
function drawMouth(pen: Pen, cx: number, cy: number, r: number) {
  const reach = Math.ceil(r) + 2
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const far = Math.hypot(x, y)
      if (far >= r + 1.6) continue
      pen.fillStyle = far < r ? '#000000' : '#ff9a2a'
      pen.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1)
    }
  }
}

/** The table and everything on it falls in. Then nothing. Then light. */
export const blackHoleReveal: Reveal = async (arrival) => {
  const { size, isUpright, show } = arrival
  const { u } = stage
  const room = stage.element!.getBoundingClientRect()
  const at: Spot = [room.left + (size.width / 2) * u, room.top + size.height * (isUpright ? 0.42 : 0.44) * u]
  let pull = 0
  let mouth = 0
  let isBlack = false
  let radius = 0
  let blaze = 1
  let hole: Hole | null = null
  const canvas = wholeScreen(arrival, (pen, wide, high, time, square) => {
    const [cx, cy] = [at[0] / square, at[1] / square]
    if (!isBlack) {
      pen.clearRect(0, 0, wide, high)
      if (pull > 0) drawPull(pen, wide, high, cx, cy, time, pull)
      if (mouth > 0.5) drawMouth(pen, cx, cy, mouth / square)
      return
    }
    pen.fillStyle = '#000000'
    pen.fillRect(0, 0, wide, high)
    if (radius <= 0) return
    const r = Math.max(3, Math.round(radius / square))
    if (hole?.R !== r) hole = makeHole(wide, high, cx, cy, r)
    drawHole(pen, hole, time, blaze)
  })
  const going = alive()
  /** Runs something from 0 to 1 over this many milliseconds, frame by frame. */
  const grow = (ms: number, each: (k: number) => boolean | void) => {
    const began = performance.now()
    const frame = () => {
      if (!going() || !canvas.isConnected) return
      const k = Math.min(1, ((performance.now() - began) * speed()) / ms)
      if (each(k) !== false && k < 1 && !isSkipping()) requestAnimationFrame(frame)
    }
    frame()
  }

  // First a tug.
  cue('devour', { lands: 2740 })
  shake(1.6)
  await nap(380)
  const things = falling(at)
  const farthest = Math.max(1, ...things.map(({ x, y }) => Math.hypot(x, y)))
  grow(2350, (k) => {
    if (isBlack) return false
    pull = k
    mouth = (1.2 + k * k * 7) * u * (1 + 0.06 * Math.sin(k * 70))
  })
  const sinking = things.map((thing, i) => sink(thing, i, farthest))
  for (let i = 0; i < 8; i++) later(i * 270, () => shake(1 + i * 0.5))
  await nap(2360)

  // Nothing. Then light.
  isBlack = true
  await nap(720)
  const music = cue('ignite')
  const full = Math.min(size.height * (isUpright ? 0.15 : 0.2), size.width * 0.17) * u
  radius = full
  grow(720, (k) => {
    radius = full * Math.max(0.05, 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2)
    blaze = 1 + 1.4 * (1 - k)
  })
  if (!isSkipping()) {
    shake(8)
    ring(at, '#fff6dc', 260, 5)
    later(120, () => !isSkipping() && ring(at, '#ff9a2a', 300, 5))
    burst(at, { n: level() > 1 ? 120 : 40, colors: ['#fff6dc', '#ff9a2a', '#e0600f'], speed: 7, up: 0, g: 0, life: 52, size: 4 })
  }
  await nap(1120)
  radius = full
  blaze = 1
  const words = writeWords(arrival)
  await fadeWords(words, 700)
  await nap(1500)

  // It gives the table back, and stays in the middle of it.
  fade(words, 1, 0, 200)
  await nap(200)
  music.stop(1500)
  cue('release')
  await nap(260)
  shake(2.5)
  for (const animation of sinking) animation.cancel()
  show()
  fade(canvas, 1, 0, 420)
  if (!isSkipping()) ring(at, '#ff9a2a', 240, 4)
  things.forEach(({ element, x, y, way }, i) => {
    if (!element.isConnected) return
    move(
      element,
      [
        { translate: `${x}px ${y}px`, scale: '0', rotate: `${way * 240}deg` },
        { translate: `${-x * 0.05}px ${-y * 0.05}px`, scale: '1.06', rotate: '0deg', offset: 0.72 },
        { translate: '0 0', scale: '1', rotate: '0deg' },
      ],
      520 + (i % 6) * 30,
      { easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
    )
  })
  await nap(720)
}
