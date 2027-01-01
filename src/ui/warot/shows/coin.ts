import { kick, shake } from '../../feel/moves'
import { burst, ring } from '../../feel/particles'
import { alive, drop, level, move, nap, prop, speed, STOPPED } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, stage, type Spot } from '../../feel/stage'
import { pixels, rgbOf, toneAt } from '../../feel/texture'
import { asset } from '../../assets'
import { COLOR_NAMES } from '../../../engine/people'
import { COLORS, personAt } from '../../table/people'
import { tonesOf } from '../duelSky'
import { portraitOf, type Telling } from './telling'
import '../../feel/coin.css'

/*
 * Who goes first. Whoever lost their last round has picked. If both lost it, or neither did, a coin decides: one side in
 * your colour, the other in theirs, each with the sword from the owner's card back. It was decided before the coin goes up.
 * From design/feel/warot-coin.js.
 */

const faces = new Map<string, HTMLCanvasElement>()
/** One side of the coin, `wide` pixels across. */
function faceOf(color: number, wide: number): HTMLCanvasElement {
  const key = `${color} ${wide}`
  const known = faces.get(key)
  if (known) return known
  const tones = [...tonesOf(COLORS[color]), '#fff6e6'].map(rgbOf)
  const radius = wide / 2
  const face = pixels(wide, wide, (x, y) => {
    const [dx, dy] = [x - radius + 0.5, y - radius + 0.5]
    const away = Math.hypot(dx, dy)
    if (away > radius) return null
    const light = ((-dx - dy) / radius) * 0.5
    if (away > radius - 1.2) return toneAt(tones, 0.03, x, y)
    // A milled edge, a dark groove, and the face with a thin ring on it.
    if (away > radius * 0.86) return toneAt(tones, 0.62 + light * 0.45 + (Math.trunc(Math.atan2(dy, dx) * 22) % 2 ? 0.05 : -0.05), x, y)
    if (away > radius * 0.8) return toneAt(tones, 0.18 - light * 0.2, x, y)
    return toneAt(tones, 0.42 + light * 0.24 + (Math.abs(away - radius * 0.72) < 0.7 ? 0.22 : 0), x, y)
  })
  const sword = new Image()
  sword.onload = () => {
    const tall = Math.round(wide * 0.68)
    const across = Math.round((tall * sword.width) / sword.height)
    const cx = face.getContext('2d')!
    cx.imageSmoothingEnabled = false
    cx.drawImage(sword, Math.round((wide - across) / 2), Math.round((wide - tall) / 2), across, tall)
  }
  sword.src = asset(`art/warot/swords/${COLOR_NAMES[color]?.toLowerCase() ?? 'black'}-s.png`)
  faces.set(key, face)
  return face
}

const SIZES = { computer: { wide: 21, pixel: 0.3, words: 0.72, lands: 0.44, high: 0.6 }, sideways: { wide: 14, pixel: 0.26, words: 0.8, lands: 0.47, high: 0.62 }, upright: { wide: 19, pixel: 0.3, words: 0.72, lands: 0.44, high: 0.6 } }

/** The coin goes up from the middle of the table, turns over and over, comes down on the side that won and rings out. */
async function toss(table: DOMRect, colors: [you: number, them: number], winner: 0 | 1, text: string) {
  const size = SIZES[stage.shape]
  const pixel = Math.max(2, Math.round(stage.u * size.pixel))
  const wide = Math.round((size.wide * stage.u) / pixel) | 1
  const owns = colors.map((color) => COLORS[color])
  const box = prop('coin-toss')
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width: Math.ceil(window.innerWidth / pixel), height: Math.ceil(window.innerHeight / pixel) })
  Object.assign(canvas.style, { width: `${canvas.width * pixel}px`, height: `${canvas.height * pixel}px` })
  const words = document.createElement('b')
  words.textContent = text
  words.style.cssText = `top:${table.top + table.height * size.words}px;--own:${owns[winner]};font-size:${(stage.shape === 'sideways' ? 4.2 : 5.4) * stage.u}px`
  box.append(canvas, words)
  /** A click makes all of it faster. */
  let hurry = 1
  box.onclick = () => void (hurry = 3)

  const cx = canvas.getContext('2d')!
  cx.imageSmoothingEnabled = false
  const sides = colors.map((color) => faceOf(color, wide))
  const rims = owns.map((own) => tonesOf(own)[2])
  const spare = document.createElement('canvas').getContext('2d')!
  const middle = (table.left + table.width / 2) / pixel
  const ground = (table.top + table.height * size.lands) / pixel
  const high = Math.min(ground - wide * 0.35, (table.height / pixel) * size.high)
  const turns = 7 + winner / 2 + Math.floor(Math.random() * 2)

  /** How far it has turned, how high it is, how large it looks, and lying down, how far it still tips. */
  const draw = (turned: number, up: number, scale: number, tip = 0) => {
    cx.clearRect(0, 0, canvas.width, canvas.height)
    const flat = Math.cos(turned * Math.PI * 2)
    const side = flat >= 0 ? 0 : 1
    const open = Math.max(0.05, Math.abs(flat))
    const across = Math.round(wide * scale)
    const tall = Math.max(2, Math.round(wide * scale * open * (1 - tip * 0.5)))
    const thick = Math.round((1 - open * 0.55) * 5 * scale) + 1
    const [x, y] = [Math.round(middle - across / 2 + Math.sin(tip * 40) * tip * 2), Math.round(ground - up - tall / 2)]
    const near = 1 - (up / high) * 0.5
    const shadow = across * (0.5 + 0.42 * near)
    const deep = Math.max(2, shadow * 0.24)
    cx.fillStyle = `rgba(0, 0, 0, ${0.4 * near})`
    for (let j = -deep; j <= deep; j++) {
      const half = (Math.sqrt(1 - (j / deep) ** 2) * shadow) / 2
      cx.fillRect(Math.round(middle - half), Math.round(ground + wide * 0.52 + j), Math.round(half * 2), 1)
    }
    // Its rim is the same shape in one dark colour, drawn a few times below each other.
    Object.assign(spare.canvas, { width: across, height: tall })
    spare.imageSmoothingEnabled = false
    spare.drawImage(sides[side], 0, 0, wide, wide, 0, 0, across, tall)
    spare.globalCompositeOperation = 'source-in'
    spare.fillStyle = rims[side]
    spare.fillRect(0, 0, across, tall)
    for (let i = thick; i > 0; i--) cx.drawImage(spare.canvas, x, y + i)
    cx.drawImage(sides[side], 0, 0, wide, wide, x, y, across, tall)
    if (open <= 0.93 || tip) return
    const glint = Math.round(across * 0.1)
    cx.fillStyle = '#fff'
    cx.fillRect(x + glint * 2, y + glint, glint, 2)
    cx.fillRect(x + glint, y + glint * 2, 2, glint)
  }
  const isOn = alive()
  const run = (ms: number, each: (k: number) => void) =>
    new Promise<void>((done, stop) => {
      let k = 0
      let last = performance.now()
      const step = () => {
        if (!isOn()) return stop(STOPPED)
        const now = performance.now()
        k = Math.min(1, k + ((now - last) / ms) * speed() * hurry)
        last = now
        each(k)
        if (k < 1) requestAnimationFrame(step)
        else done()
      }
      step()
    })

  sound.whoosh()
  await run(220, (k) => draw(0, 0, 0.4 + 0.6 * k))
  sound.coin()
  sound.crownlet(4)
  let halves = 0
  await run(980, (k) => {
    const arc = 4 * k * (1 - k)
    if (Math.floor(turns * k * 2) > halves) {
      halves = Math.floor(turns * k * 2)
      sound.tick(2 + Math.round(8 * arc))
    }
    draw(turns * k, high * arc, 1 + 0.32 * arc)
  })
  const spot: Spot = [middle * pixel, (ground + wide * 0.3) * pixel]
  sound.coin()
  sound.thud(5)
  shake(2.4)
  burst(spot, { n: 36, colors: [owns[winner], '#fff6d8', '#ffd36a'], speed: 3.4, up: 1.2, life: 32, spread: wide * pixel * 0.6 })
  ring(spot, owns[winner], 70, 4)
  await run(300, (k) => draw(turns, Math.abs(Math.sin(k * Math.PI * 2)) * wide * 0.1 * (1 - k), 1, (1 - k) * 0.5))
  draw(turns, 0, 1)
  words.className = 'on'
  sound.slam(0.4)
  if (winner === 1) kick(portraitOf('them'), 1.16, 300)
  else sound.ready(2)
  await run(820, () => {})
  await move(box, [{ opacity: 1 }, { opacity: 0 }], 160, { easing: 'steps(4)', fill: 'forwards' }).finished.catch(() => {})
  drop(box)
}

/** Shown before the cards are dealt. Nobody is told what they picked themselves. */
export async function whoBegins(t: Telling, seat: number, isCoin: boolean) {
  const { to } = t
  const isYou = t.isMine(seat)
  const text = isYou ? 'You go first' : `${to.players[seat].name} goes first`
  const side = t.sideOf(seat)
  if (isCoin && level()) {
    const table = find('.table-top')?.getBoundingClientRect()
    if (table) return toss(table, [personAt(to.you).color, personAt(1 - to.you).color], side === 'you' ? 0 : 1, text)
  }
  if (!isCoin && isYou) return
  t.change({ say: text })
  sound.ready(2)
  if (side === 'them') kick(portraitOf('them'), 1.16, 300)
  await nap(isCoin ? 900 : 850)
  t.change({ say: '' })
}
