import type { Seat } from '../../../engine/turns'
import type { RitualId } from '../../../games/taroker/state'
import { asset } from '../../assets'
import { pixel } from '../../feel/canvas'
import { takeOut, type Loose, type Place } from '../../feel/cards'
import { kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { move, prop } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle } from '../../feel/stage'
import { holds } from '../rituals'
import { ritualKey } from '../spots'
import type { TarokerScene } from '../tableData'
import { ritualCard } from '../words'
import { portrait } from './table'

/* Pictures of Rituals to use in a show, and where they are on the table. */

const url = (path: string) => `url("${asset(`art/${path}`)}")`
export const glowOf = (id: RitualId) => ritualCard(id).color

/** The item itself, like `RitualItem` draws it. */
export function itemPicture(id: RitualId, glows = false): HTMLElement {
  const { type, art, smoke } = ritualCard(id)
  const item = document.createElement('span')
  item.className = `ritual-item ${type}`
  if (glows) {
    const glow = document.createElement('i')
    glow.className = 'ritual-glow'
    glow.style.setProperty('--glow', glowOf(id))
    glow.style.setProperty('--rays', url('rituals/glow.png'))
    item.append(glow)
  }
  const image = document.createElement('img')
  Object.assign(image, { src: asset(`art/${art}`), alt: '' })
  item.append(image)
  if (smoke) {
    const rising = document.createElement('i')
    rising.className = 'ritual-smoke'
    rising.style.setProperty('--smoke', url(smoke))
    item.append(rising)
  }
  return item
}
export const takeItem = (id: RitualId, place: Omit<Place, 'lean'>, home?: Omit<Place, 'lean'>, glows = false): Loose => takeOut(itemPicture(id, glows), place, home)

/** A picture that is only there for a show, by its middle. */
export function propAt(art: string, wide: number, x: number, y: number, kind = ''): HTMLElement {
  const picture = prop(`ritual-prop ${kind}`, document.body, 'img') as HTMLImageElement
  Object.assign(picture, { src: asset(`art/${art}`), alt: '' })
  picture.style.cssText = `width:${wide}px;left:${x}px;top:${y}px`
  return picture
}

/** The square card a Ritual is at work in. */
export function squareOf(scene: TarokerScene, seat: Seat, id: RitualId): HTMLElement | null {
  const held = scene.players[seat].active.find((active) => holds(active, id))
  return held ? find(`[data-ritual="${ritualKey(seat, held.id)}"]`) : null
}
/** Where that is, as a place a loose card can fly to. */
export function squarePlace(scene: TarokerScene, seat: Seat, id: RitualId): Place | null {
  const square = squareOf(scene, seat, id) ?? portrait(seat)
  if (!square) return null
  const [x, y] = middle(square)
  return { x, y, wide: square.offsetWidth, lean: 0 }
}
/** A Ritual in play lights up when it does something. */
export function flareOf(scene: TarokerScene, seat: Seat, id: RitualId) {
  const square = squareOf(scene, seat, id) ?? portrait(seat)
  if (!square) return
  const color = glowOf(id)
  const wide = square.offsetWidth
  sound.glow()
  kick(square, 1.35, 320)
  move(square, [{ filter: 'brightness(2.6)' }, { filter: 'none' }], 520)
  ring(middle(square), color, Math.max(18, (wide / pixel()) * 1.1))
  burst(middle(square), { n: seat === scene.you ? 18 : 10, colors: [color, WHITE], speed: 2, up: 0.9, life: 26, spread: wide * 0.6 })
}
