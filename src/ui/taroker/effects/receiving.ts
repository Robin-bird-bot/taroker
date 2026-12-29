import type { Suit } from '../../../engine/cards'
import type { Theme } from '../../../games/taroker/themes'
import { float, kick, shake } from '../../feel/moves'
import { burst, ring, shot, WHITE } from '../../feel/particles'
import { drop, later, level, move, nap, prop } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { FACE } from '../burdens'
import { COLORS } from '../colors'
import { burdenArt } from '../pieces'
import type { TarokerScene } from '../tableData'
import { burdenName, themeCard } from '../words'
import type { Entry } from './strike'
import { portrait, sizeNow, withPlayer, type SetScene } from './table'

/* How Burdens come and go. After a round the old ones lose a stack, and then the new ones arrive for everyone together. */

type Note = Entry<'burden'>
const badge = (seat: number, id: Theme) => find(`[data-seat="${seat}"] [data-burden="${id}"]`)

/** Every Burden that was there loses a stack, with a small number over its badge. Some are gone. */
export async function fade(scene: TarokerScene, set: SetScene, notes: Note[]): Promise<TarokerScene> {
  if (notes.length === 0) return scene
  if (level()) {
    for (const { seat, burden, did } of notes) {
      const place = badge(seat, burden)
      if (!place) continue
      float(middle(place), did === 'cured' ? 'Cured' : '-1', 'fx', 0.8)
      kick(place, 1.4, 260)
    }
    sound.bloom()
    await nap(620)
  }
  for (const { seat, burden, did } of notes) {
    scene = withPlayer(scene, seat, ({ burdens }) => ({
      burdens: did === 'faded' ? burdens.map((each) => (each.id === burden ? { ...each, stacks: each.stacks - 1 } : each)) : burdens.filter(({ id }) => id !== burden),
    }))
  }
  set(scene)
  return scene
}

/** The scene with one more Burden, or more of one. */
function gained(scene: TarokerScene, { seat, burden, stacks = 1, suit }: Note): TarokerScene {
  return withPlayer(scene, seat, ({ burdens }) => ({
    burdens: burdens.some(({ id }) => id === burden)
      ? burdens.map((each) => (each.id === burden ? { ...each, stacks: each.stacks + stacks } : each))
      : [...burdens, { id: burden, stacks, ...(suit && { suit }) }],
  }))
}

const SIZE = {
  computer: { column: 26, banner: 15, picture: 15, text: 9 },
  sideways: { column: 22, banner: 9.4, picture: 9.6, text: 5 },
  upright: { column: 12.6, banner: 10.6, picture: 10.6, text: 8 },
}
/** How high a banner is for its width. */
const BANNER = 180 / 96
const STEPS = 'steps(8)'

/**
 * The table goes dark and the portraits of everyone who gets a Burden come up. The banner of each new one rolls down
 * above its player, and the Burden crawls down out of it and closes around the portrait. Several come one after another.
 */
export async function receive(scene: TarokerScene, set: SetScene, notes: Note[]): Promise<TarokerScene> {
  const seats = [...new Set(notes.map(({ seat }) => seat))].sort((a, b) => order(scene, a) - order(scene, b))
  const table = stage.element
  if (!level() || !table || seats.length === 0) {
    for (const note of notes) scene = gained(scene, note)
    set(scene)
    return scene
  }
  const { shape, width, height } = sizeNow()
  const { column: most, banner, picture, text } = SIZE[shape]
  const column = Math.min(most, (width - 2) / seats.length)
  const top = (height - banner * BANNER - picture - text) / 2
  const u = (size: number) => `calc(${size.toFixed(3)} * var(--u))`
  const whole = prop('receiving', table)
  const columns = seats.map((seat, i) => {
    const box = document.createElement('div')
    box.style.cssText = `left:${u(width / 2 + (i - seats.length / 2) * column)};top:${u(top)};width:${u(column)};--c:${COLORS[seat]};--banner:${u(banner)};--portrait:${picture}`
    const cloth = document.createElement('i')
    cloth.className = 'banner-figure'
    const face = portrait(seat)?.cloneNode(true) as HTMLElement
    const what = document.createElement('p')
    box.append(cloth, face, what)
    whole.append(box)
    return { seat, cloth, face, what, mine: notes.filter((note) => note.seat === seat) }
  })
  move(whole, [{ opacity: 0 }, { opacity: 1 }], 260, { easing: STEPS })
  sound.omen()
  columns.forEach(({ face }, i) => {
    move(face, [{ translate: `0 ${30 * stage.u}px`, opacity: 0 }, { translate: '0 0', opacity: 1 }], 260, { delay: 120 + i * 70, fill: 'backwards', easing: STEPS })
  })
  await nap(520)
  for (let k = 0; ; k++) {
    const now = columns.flatMap(({ mine, ...column }) => (mine[k] ? [{ ...column, note: mine[k] }] : []))
    if (now.length === 0) break
    for (const [i, { cloth, what, note }] of now.entries()) {
      cloth.style.backgroundImage = `url(${burdenArt(`figure-${note.burden}`)})`
      what.replaceChildren()
      what.style.color = themeCard(note.burden).color
      move(cloth, [{ clipPath: 'inset(0 0 100% 0)', translate: `0 ${-2 * stage.u}px` }, { clipPath: 'inset(0 0 0 0)', translate: '0 0' }], 300, { easing: STEPS })
      sound.whoosh()
      later(250, () => sound.thud(i, 0.6))
      await nap(150)
    }
    await nap(430)
    for (const { cloth, face, note } of now) crawl(note.burden, middle(cloth), middle(face), face.offsetWidth)
    sound.rise()
    await nap(520)
    shake(2.4)
    sound.slam(2)
    for (const { seat, face, what, note } of now) {
      scene = gained(scene, note)
      const { id, stacks, suit } = scene.players[seat].burdens.find((burden) => burden.id === note.burden)!
      const { color } = themeCard(id)
      const at = middle(face)
      face.querySelectorAll('.on-face').forEach((layer) => layer.remove())
      const layer = document.createElement('i')
      layer.className = `on-face burden-${id} on`
      layer.style.backgroundImage = `url(${burdenArt(FACE[id])})`
      face.append(layer)
      move(layer, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], 260, { easing: STEPS })
      ring(at, color, 60, 3)
      burst(at, { n: 36, colors: [color, WHITE], speed: 3.2, up: 1, life: 36, spread: face.offsetWidth * 0.5 })
      face.style.borderColor = color
      kick(face, 1.18, 300)
      what.append(burdenName(id))
      if (stacks > 1) what.append(Object.assign(document.createElement('b'), { textContent: `x${stacks}` }))
      if (suit) what.append(suitMark(suit))
      kick(what, 1.4, 260)
    }
    await nap(1150)
  }
  await nap(250)
  set(scene)
  move(whole, [{ opacity: 1 }, { opacity: 0 }], 220, { fill: 'forwards', easing: STEPS })
  await nap(230)
  drop(whole)
  return scene
}
/** Left to right as they sit at the table, with you last. */
const order = ({ you, players }: TarokerScene, seat: number) => (seat - you - 1 + players.length) % players.length

const suitMark = (suit: Suit) => document.querySelector(`.wardrobe [data-suit="${suit}"] svg`)!.cloneNode(true)

/** The Burden comes down out of its banner and closes around the portrait. */
function crawl(id: Theme, [x, y]: Spot, [X, Y]: Spot, wide: number) {
  const isArm = id === 'corrupted'
  const { color } = themeCard(id)
  const threads = Array.from({ length: 26 }, () => ({ aside: (Math.random() - 0.5) * wide * 0.9, late: Math.random() * 0.4, sway: Math.random() * 6.283 }))
  shot(560, (cx, k) => {
    for (const { aside, late, sway } of threads) {
      const q = Math.min(1, Math.max(0, (k - late) / 0.6))
      if (q <= 0 || q >= 1) continue
      const along = q * q * (3 - 2 * q)
      for (let t = 0; t < 5; t++) {
        const v = Math.max(0, along - t * 0.05)
        const at: Spot = [x + (X - x) * v + aside * (isArm ? Math.sin(v * 5 + sway) : 1 - v * 0.2), y + (Y - y) * v + Math.sin(v * 9 + sway) * stage.u * 0.8]
        dot(cx, ...onCanvas(at), (isArm ? 6 : 4) - t * 0.7, isArm ? (t % 2 ? '#ff3a3a' : '#6b0a14') : t < 2 ? color : WHITE)
      }
    }
  })
}
