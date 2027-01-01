import { REAPER } from '../../engine/people'
import { clouds, painted } from '../door/worlds'
import { level } from '../feel/run'
import { grain } from '../feel/sky'
import { COLORS } from '../table/people'

/*
 * The two halves behind the head to head: a dark sky in each player's colour that gets brighter towards the slanted line
 * between them. Painted small and shown enlarged. As in design/feel/warot-head-to-head.js.
 */

type Color = [number, number, number]
type End = [x: number, y: number]
const parse = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Color
const written = (color: number[]) => `#${color.map((part) => Math.round(Math.min(255, part)).toString(16).padStart(2, '0')).join('')}`

/** The two ends of the line, in parts of the screen. On an upright phone it lies across, with you below it. */
export const lineAcross = (isUpright: boolean): [End, End] => (isUpright ? [[0, 0.56], [1, 0.44]] : [[0.585, 0], [0.415, 1]])
/** The shape of one half: yours on the left or below, theirs on the right or above. */
export function halfShape(isUpright: boolean, isTheirs: boolean): string {
  const [a, b] = lineAcross(isUpright).map((end) => end.map((part) => `${(part * 100).toFixed(2)}%`).join(' '))
  const far = isUpright === isTheirs ? '0' : '100%'
  return isUpright ? `polygon(${a}, ${b}, 100% ${far}, 0 ${far})` : `polygon(${a}, ${b}, ${far} 100%, ${far} 0)`
}

/** Eight steps from nearly black to the player's colour. */
const DARK: Color = [7, 4, 11]
/** The Reaper's half stays nearly black. */
const REAPERS_NIGHT = '#5b5474'
/** From nearly black to a player's colour. */
export const tonesOf = (color: string) => [0.05, 0.11, 0.18, 0.26, 0.35, 0.45, 0.57, 0.7].map((share) => written(parse(color).map((part, i) => DARK[i] + (part - DARK[i]) * share)))

const skies = new Map<string, HTMLCanvasElement>()
function skyFor(width: number, height: number, color: string, isTheirs: boolean, isUpright: boolean): HTMLCanvasElement {
  const key = [width, height, color, isTheirs, isUpright].join()
  const known = skies.get(key)
  if (known) return known
  const [[ax, ay], [bx, by]] = lineAcross(isUpright).map(([x, y]) => [x * width, y * height])
  const long = Math.hypot(bx - ax, by - ay)
  // How far a spot is from the line, on this side of it.
  const side = isTheirs ? 1 : -1
  const made = painted(width, height, tonesOf(color === COLORS[REAPER.color] ? REAPERS_NIGHT : color), (left, top) => {
    const away = Math.max(0, (((left - ax) * (by - ay) - (top - ay) * (bx - ax)) / long) * side) / Math.min(width, height)
    const [x, y] = [left / height, top / height]
    return 0.8 + 3.3 * Math.exp(-away * 3.4) + (clouds(x * 2.7 + (isTheirs ? 9 : 2), y * 3.6 + 4) - 0.42) * 4.6 * (0.45 + Math.exp(-away * 2)) + (y > 0.6 ? (y - 0.6) * 3 : 0)
  })
  // Both halves, for a phone held either way.
  if (skies.size >= 4) skies.delete(skies.keys().next().value!)
  skies.set(key, made)
  return made
}

/** Drawn 16 times a second, as pixel art should be. */
const STEP = 62

/** Paints one half until it is told to stop. */
export function paintHalf(canvas: HTMLCanvasElement, color: string, isTheirs: boolean, isUpright: boolean, pixel: number): () => void {
  const cx = canvas.getContext('2d')!
  const [width, height] = [Math.ceil(window.innerWidth / pixel), Math.ceil(window.innerHeight / pixel)]
  Object.assign(canvas, { width, height })
  Object.assign(canvas.style, { width: `${width * pixel}px`, height: `${height * pixel}px` })
  const sky = skyFor(width, height, color, isTheirs, isUpright)
  const own = parse(color)
  /** Their colour, lighter above 0 and darker below. */
  const tone = (by: number) => written(own.map((part) => Math.max(0, part + (255 - part) * by)))
  const [bright, middle, dark, light, pale] = [tone(0.55), color, tone(-0.35), tone(0.6), tone(0.12)]
  const ends = lineAcross(isUpright).map(([x, y]) => [x * width, y * height])
  const motes = Array.from({ length: Math.round((width * height) / 2600) }, () => ({
    x: Math.random() * width, y: Math.random() * height, speed: height * (0.04 + Math.random() * 0.12), sway: Math.random() * 6, isBright: Math.random() < 0.2,
  }))
  /** Away from the line, into this half. */
  const out = isTheirs !== isUpright ? 1 : -1

  function paint(now: number) {
    cx.globalAlpha = 1
    cx.drawImage(sky, 0, 0)
    for (const mote of motes) {
      mote.y -= mote.speed * (STEP / 1000)
      mote.sway += 0.1
      if (mote.y < -2) Object.assign(mote, { y: height + 2, x: Math.random() * width })
      if (Math.sin(mote.sway * 3) < -0.7) continue
      const size = mote.isBright ? 2 : 1
      cx.globalAlpha = mote.isBright ? 1 : 0.7
      cx.fillStyle = mote.isBright ? bright : pale
      cx.fillRect(Math.round(mote.x + Math.sin(mote.sway) * 4), Math.round(mote.y), size, size)
    }
    cx.globalAlpha = 1
    const [[ax, ay], [bx, by]] = ends
    const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)))
    const beat = Math.floor((now / 1000) * 14)
    for (let i = 0; i <= steps; i++) {
      const [x, y] = [Math.round(ax + ((bx - ax) * i) / steps), Math.round(ay + ((by - ay) * i) / steps)]
      const luck = grain(i, beat + (isTheirs ? 50 : 0))
      const dot = (away: number, thick: number, paint: string) => {
        cx.fillStyle = paint
        const from = out > 0 ? away : -away - thick + 1
        if (isUpright) cx.fillRect(x, y + from, 1, thick)
        else cx.fillRect(x + from, y, thick, 1)
      }
      dot(0, 2, '#fff6e6')
      dot(2, 1, bright)
      dot(3, 2, middle)
      dot(5, 1 + Math.floor(luck * 3), dark)
      if (luck <= 0.95) continue
      cx.fillStyle = light
      const far = out * (6 + ((luck * 97) % 1) * 9)
      if (isUpright) cx.fillRect(x, Math.round(y + far), 1, 2)
      else cx.fillRect(Math.round(x + far), y, 2, 1)
    }
  }
  paint(performance.now())
  const timer = setInterval(() => level() && paint(performance.now()), STEP)
  return () => clearInterval(timer)
}
