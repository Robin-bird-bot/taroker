import type { Game } from '../../data'
import { level } from '../feel/run'
import { shopSound } from '../feel/shopSounds'
import { grain } from '../feel/sky'
import { sound } from '../feel/sound'
import { rgbOf, type Rgb } from '../feel/texture'
import type { Keeper } from './lines'
import { KEEPER } from './places'
import { pictureOf } from './tent'

/*
 * Whoever stands behind the counter. Each pose is a sheet of seven pictures: four at rest, one with eyes shut, two for talking.
 * The Oracle has two sheets for each game: how she looks without light, and where the glow is. From `keeperUp` in
 * design/feel/shop.js.
 */

const POSES: Record<Exclude<Keeper, 'oracle'>, string[]> = { righty: ['back', 'side', 'wrist', 'both', 'rest'], lefty: ['wrist', 'smoke', 'ball', 'back'] }
const FILES = { righty: 'party', lefty: 'ringman' }
const { width: WIDE, height: HIGH, edge: EDGE } = KEEPER
const PICTURES = 7

/** Another pose than the one before. */
export const nextPose = (keeper: Keeper, now: string) => {
  if (keeper === 'oracle') return ''
  const others = POSES[keeper].filter((pose) => pose !== now)
  return others[Math.floor(Math.random() * others.length)]
}
export const sheetOf = (keeper: Keeper, pose: string, game: Game) => `art/shop/keepers/k-${keeper === 'oracle' ? `oracle-${game[0]}` : `${FILES[keeper]}-${pose}`}.png`

// ---------- The Oracle's light ----------

/** One of her pictures without light, which pixels glow and how much, and on which the glow falls. */
interface Dark {
  pixels: ImageData
  glowing: number[]
  lit: number[]
}
const darks = new Map<Game, Dark[] | 'coming'>()
function darkOf(game: Game): Dark[] | null {
  const known = darks.get(game)
  if (known) return known === 'coming' ? null : known
  darks.set(game, 'coming')
  const path = sheetOf('oracle', '', game)
  const read = (picture: HTMLImageElement) => {
    const cx = Object.assign(document.createElement('canvas'), { width: WIDE * PICTURES, height: HIGH }).getContext('2d', { willReadFrequently: true })!
    cx.drawImage(picture, 0, 0)
    return cx
  }
  Promise.all([pictureOf(path), pictureOf(path.replace('.png', '-g.png'))]).then((both) => {
    const [plain, glow] = both.map(read)
    darks.set(game, Array.from({ length: PICTURES }, (_, n) => {
      const pixels = plain.getImageData(n * WIDE, 0, WIDE, HIGH)
      const where = glow.getImageData(n * WIDE, 0, WIDE, HIGH).data
      const [glowing, lit]: [number[], number[]] = [[], []]
      for (let i = 0; i < where.length; i += 4) {
        // Red says how bright it glows, green how much of the glow falls there.
        const [bright, share] = [Math.round(where[i] / 60), Math.round(where[i + 1] / 40)]
        if (bright) glowing.push(i, bright)
        else if (share && pixels.data[i + 3]) lit.push(i, share / 6, ((pixels.data[i] + pixels.data[i + 1] + pixels.data[i + 2]) / 765) * 1.25 + 0.08)
      }
      return { pixels, glowing, lit }
    }))
  }, () => darks.delete(game))
  return null
}
const OWN_GLOW: Record<Game, string> = { warot: '#d8441c', taroker: '#7a48d8' }

// ---------- Standing there ----------

export interface Stand {
  /** Somebody else, or another pose. Done once they stand there. With `isSlow` the old one sinks and the new one comes up. */
  show(keeper: Keeper, pose: string, isSlow?: boolean): Promise<void>
  /** The colour in the Oracle's eyes and her ball. Null: her own. */
  glow(color: string | null): void
  /** Moves their mouth for so many milliseconds. */
  talk(ms: number): void
  stop(): void
}
/** Seconds: one goes down, nobody is there, the other comes up, and settles. */
const [DOWN, NOBODY, UP, SETTLE] = [0.3, 0.1, 0.46, 0.16]

export function standKeeper(canvas: HTMLCanvasElement, game: Game): Stand {
  Object.assign(canvas, { width: WIDE, height: HIGH })
  const cx = canvas.getContext('2d')!
  const shown = new Map<string, HTMLImageElement>()
  let [keeper, pose]: [Keeper, string] = [game === 'warot' ? 'righty' : 'lefty', '']
  let change: { from: [Keeper, string]; at: number; isUp: boolean; done: () => void } | null = null
  let isStale = true
  let [last, talksUntil, frame] = [0, 0, 0]
  let wanted: Rgb = rgbOf(OWN_GLOW[game])
  let isBright = false
  let color: Rgb = [...wanted]
  const began = performance.now()

  const sheet = (of: Keeper, which: string): HTMLImageElement | null => {
    const path = sheetOf(of, which, game)
    const known = shown.get(path)
    if (known) return known
    pictureOf(path).then((picture) => {
      shown.set(path, picture)
      isStale = true
    }, () => {})
    return null
  }
  function oracle(picture: number, t: number, passed: number): ImageData | null {
    const dark = darkOf(game)?.[picture]
    if (!dark) return null
    const along = level() ? Math.min(1, passed * 7) : 1
    color = color.map((part, i) => part + (wanted[i] - part) * along) as Rgb
    const power = (isBright ? 1 : 0.86) * (0.95 + 0.05 * Math.sin(t * 5) + 0.03 * Math.sin(t * 13))
    const pixels = new ImageData(new Uint8ClampedArray(dark.pixels.data), WIDE, HIGH)
    const tones = [0, 0.36, 0.72, 1].map((share) => color.map((part) => part * share * power)).concat([color.map((part) => (isBright ? part * 0.35 + 166 : part * 0.7 + 62))])
    for (let i = 0; i < dark.glowing.length; i += 2) pixels.data.set(tones[dark.glowing[i + 1]], dark.glowing[i])
    for (let i = 0; i < dark.lit.length; i += 3) {
      const [at, share, light] = [dark.lit[i], dark.lit[i + 1] * power, dark.lit[i + 2]]
      for (let part = 0; part < 3; part++) pixels.data[at + part] += share * (color[part] * light - pixels.data[at + part] * 0.5)
    }
    return pixels
  }
  const hers = document.createElement('canvas')
  Object.assign(hers, { width: WIDE, height: HIGH })
  /** One picture of somebody, moved down by `down`. They are behind the counter, so they end where it begins. Gives back whether it was there. */
  function still(of: Keeper, which: string, picture: number, down: number, t: number, passed: number): boolean {
    cx.clearRect(0, 0, WIDE, HIGH)
    cx.save()
    cx.beginPath()
    // At rest nothing is cut off: an arm may lie on the counter.
    cx.rect(0, 0, WIDE, of === 'oracle' || down === 0 ? HIGH : EDGE + 1)
    cx.clip()
    let isThere = true
    if (of === 'oracle') {
      const pixels = oracle(picture, t, passed)
      if (pixels) {
        hers.getContext('2d')!.putImageData(pixels, 0, 0)
        cx.drawImage(hers, 0, down)
      } else isThere = false
    } else {
      const from = sheet(of, which)
      if (from) {
        // A little too high there would be a gap above the counter.
        if (down < 0) cx.drawImage(from, picture * WIDE, EDGE - 7, WIDE, 8, 0, EDGE - 7, WIDE, 8)
        cx.drawImage(from, picture * WIDE, 0, WIDE, HIGH, 0, down, WIDE, HIGH)
      } else isThere = false
    }
    cx.restore()
    return isThere
  }
  /** Smoke from Lefty's pipe, and what twinkles around the ball. */
  function around(t: number) {
    if (pose === 'smoke') {
      for (let i = 0; i < 16; i++) {
        const along = (t * 0.28 + i / 16) % 1
        cx.globalAlpha = (1 - along) * 0.62
        cx.fillStyle = i % 3 ? '#cfc0e0' : '#efe6f6'
        cx.fillRect(Math.round(58 + Math.sin(along * 5 + i * 0.5 + t * 0.7) * along * 6 + along * 5), Math.round(70 - along * 40), along > 0.35 ? 2 : 1, along > 0.6 ? 2 : 1)
      }
    }
    if (pose === 'ball') {
      cx.fillStyle = '#fffbe2'
      for (let i = 0; i < 5; i++) {
        const since = t * 0.5 + i * 0.21
        const along = since % 1
        const turn = grain(i, Math.floor(since)) * 6.28
        const [x, y] = [Math.round(35 + Math.cos(turn) * (20 + i)), Math.round(78 + Math.sin(turn) * (20 + i) * 0.9)]
        if (along >= 0.4 || y >= 97) continue
        cx.fillRect(x, y, 1, 1)
        if (along <= 0.1 || along >= 0.3) continue
        cx.fillRect(x - 1, y, 3, 1)
        cx.fillRect(x, y - 1, 1, 3)
      }
    }
    cx.globalAlpha = 1
  }
  /** Gives back whether they still move. */
  function changing(t: number, passed: number): boolean {
    const { from, at, isUp, done } = change!
    const now = (performance.now() - at) / 1000
    if (now < DOWN) {
      still(...from, 0, Math.round((now / DOWN) ** 2 * HIGH * 0.86), t, passed)
      return true
    }
    if (now < DOWN + NOBODY) {
      cx.clearRect(0, 0, WIDE, HIGH)
      return true
    }
    if (!isUp) {
      change!.isUp = true
      if (keeper === 'oracle') shopSound.oracleUp()
      else shopSound.hop()
    }
    const rising = (now - DOWN - NOBODY) / UP
    const ownPose = keeper === 'righty' ? 'rest' : pose
    if (rising < 1) {
      const near = 1 - (1 - Math.min(1, rising * 1.18)) ** 3
      const over = rising > 0.6 ? Math.sin(((rising - 0.6) / 0.4) * Math.PI) * -5 : 0
      still(keeper, ownPose, rising > 0.45 && rising < 0.6 ? 4 : 0, Math.round((1 - near) * HIGH * 0.86 + over * 0.8), t, passed)
      return true
    }
    if (now < DOWN + NOBODY + UP + SETTLE && keeper === 'righty') {
      still(keeper, ownPose, 0, 0, t, passed)
      return true
    }
    change = null
    sound.land(0.5)
    done()
    return false
  }
  const step = (now: number) => {
    frame = requestAnimationFrame(step)
    if (!level()) {
      if (change) {
        change.done()
        change = null
      }
      if (isStale || keeper === 'oracle' && !darkOf(game)) isStale = !still(keeper, pose, 0, 0, 0, 1)
      return
    }
    const rate = change ? 30 : keeper === 'oracle' ? 14 : 10
    if (!isStale && now - last < 1000 / rate - 4) return
    const passed = Math.min(0.1, (now - last) / 1000)
    last = now
    const t = (now - began) / 1000
    if (change && changing(t, passed)) return
    const isTalking = now < talksUntil && Math.floor(t * 8) % 2
    const rest = Math.floor(t * 2.2) % 4
    const blinks = keeper === 'oracle' ? t % 6.1 < 0.4 && Math.floor(t * 18) % 2 : t % 4.3 < 0.17
    isStale = !still(keeper, pose, isTalking ? (rest % 2 ? 6 : 5) : blinks ? 4 : rest, 0, t, passed)
    if (!isStale) around(t)
  }
  frame = requestAnimationFrame(step)

  return {
    show(next, nextPose, isSlow = false) {
      const from: [Keeper, string] = [keeper, keeper === 'righty' && pose !== 'back' ? 'rest' : pose]
      change?.done()
      change = null
      keeper = next
      pose = nextPose
      isStale = true
      if (next === 'oracle') darkOf(game)
      if (!isSlow || !level()) return Promise.resolve()
      sheet(next, next === 'righty' ? 'rest' : nextPose)
      shopSound.sink()
      return new Promise((done) => void (change = { from, at: performance.now(), isUp: false, done }))
    },
    glow(next) {
      wanted = rgbOf(next ?? OWN_GLOW[game])
      isBright = next !== null
      isStale ||= keeper === 'oracle' && !level()
    },
    talk(ms) {
      talksUntil = performance.now() + ms
    },
    stop() {
      cancelAnimationFrame(frame)
      change?.done()
    },
  }
}
