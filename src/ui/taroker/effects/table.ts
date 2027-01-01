import type { Seat } from '../../../engine/turns'
import { keyOf, type TableCard } from '../../../games/taroker/cards'
import { faceOfCard } from '../../feel/cards'
import { tarotOf, type HeldTarot } from '../../../games/taroker/state'
import type { PublicPlayer } from '../../../games/taroker/view'
import { FAN } from '../../table/fanLayout'
import type { Screen } from '../../table/screen'
import { takeOut, type Loose, type Place } from '../../feel/cards'
import { topOf } from '../../feel/moves'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { lookOf } from '../burdens'
import { centerOf, rowsFor } from '../layouts/columns'
import { burdenArt } from '../pieces'
import type { TarokerScene } from '../tableData'

/* Where things are on the Taroker table, and small changes to what it shows. Shared by every show. */

export type SetScene = (scene: TarokerScene) => void

// ---------- Changing a scene ----------

/** The same scene with one player changed. */
export const withPlayer = (scene: TarokerScene, seat: number, change: (player: PublicPlayer) => Partial<PublicPlayer>): TarokerScene => ({
  ...scene,
  players: scene.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})
/** `unseen` says what some of them were called while you could not see them. */
export const without = (hand: TableCard[], cards: TableCard[], unseen: Record<string, string> = {}) => {
  const gone = new Set(cards.map(keyOf).map((key) => unseen[key] ?? key))
  return hand.filter((card) => !gone.has(keyOf(card)))
}

// ---------- Finding things ----------

export const pile = (kind: 'draw' | 'discard') => find(`[data-pile="${kind}"]`)
export const fanCard = (id: string) => find(`.fan-area:not(.burn) [data-card="${id}"]`)
export const inFan = () =>
  [...(stage.element?.querySelectorAll<HTMLElement>('.fan-area:not(.burn) .fan-card') ?? [])].sort((a, b) => Number(a.dataset.place) - Number(b.dataset.place))
/** The picture inside a card in the fan. */
export const faceOf = (element: HTMLElement) => element.firstElementChild as HTMLElement
export const portrait = (seat: Seat) => find(`[data-seat="${seat}"] .portrait`)

/** A played hand on the table: its cards, the Tarots on it, and the cards that lie under those. */
export function onTable(id: string) {
  const hand = find(`[data-hand="${id}"]`)
  const row = hand?.querySelector<HTMLElement>('.hand-cards')
  const label = hand?.querySelector<HTMLElement>('.hand-name')
  if (!hand || !row || !label) return null
  const all = [...row.children] as HTMLElement[]
  return {
    hand, row, label, all,
    cards: all.filter((card) => !card.matches('.extra, .under')),
    tarots: all.filter((card) => card.matches('.extra')),
    burned: all.filter((card) => card.matches('.under')),
    score: label.querySelector<HTMLElement>('b')!,
  }
}
export type OnTable = NonNullable<ReturnType<typeof onTable>>
/** One card of a hand on the table, by the name it has there: see `spotKey`. */
export function cardAt(spot: string): HTMLElement | null {
  const [hand, card] = spot.split('-c')
  return onTable(hand)?.cards[Number(card)] ?? null
}

/** A picture of a card with what Burdens did to it, for whoever plays it. */
export function markedFace(card: TableCard, owner: PublicPlayer): HTMLElement {
  const look = lookOf(card, owner, false)
  const face = faceOfCard(card)
  if (!look) return face
  const whole = document.createElement('span')
  whole.className = 'with-spot'
  whole.append(face, ...look.layers.map((layer) => Object.assign(document.createElement('i'), { className: `on-card burden-${layer}${look.isDocile && layer === 'corrupted' ? ' is-docile' : ''}`, style: `background-image:url(${burdenArt(`card-${layer}`)})` })))
  return whole
}
/** A copy of a Tarot's picture. Every one of them waits unseen beside the table. */
export function tarotFace(id: HeldTarot, withText = true): HTMLElement {
  const face = document.querySelector(`.wardrobe [data-face="${tarotOf(id)}"] .card`)!.cloneNode(true) as HTMLElement
  if (!withText) face.querySelector('.pt-band')?.remove()
  return face
}

// ---------- Places, in screen pixels ----------

/** A player's portrait, as a place a small card can come from. */
export function seatPlace(seat: Seat): Place {
  const picture = portrait(seat)
  if (!picture) return { x: window.innerWidth / 2, y: 0, wide: 5 * stage.u, lean: 0 }
  const [x, y] = middle(picture)
  return { x, y, wide: picture.clientWidth * 0.7, lean: 0 }
}
export function drawPlace(): Place {
  const top = topOf(pile('draw'))
  return top ? { x: top.middle[0], y: top.middle[1], wide: top.wide, lean: 0 } : { x: 0, y: window.innerHeight, wide: 5 * stage.u, lean: 0 }
}

/** The table's size, in units. */
export const sizeNow = (): Pick<Screen, 'shape' | 'width' | 'height'> => {
  const { element, u, shape } = stage
  return { shape, width: (element?.offsetWidth ?? 0) / u, height: (element?.offsetHeight ?? 0) / u }
}
export const toPage = ({ x, y }: { x: number; y: number }): Spot => {
  const { left = 0, top = 0 } = stage.element?.getBoundingClientRect() ?? {}
  return [left + x * stage.u, top + y * stage.u]
}
/** The middle of the table, where shows are played. */
export const center = (): Spot => toPage(centerOf(sizeNow()))
/** Where cards to pick from lie. The same places `Choice` puts them. */
export function rows(count: number, perRow?: number) {
  const { card, at } = rowsFor(sizeNow(), count, perRow)
  return { wide: card * stage.u, at: at.map(toPage) }
}
/** How wide a Tarot is while it is being shown. */
export const shownWide = () => FAN[stage.shape].card * 1.25 * stage.u

/** The cards you were picking from become loose, exactly where they lie. */
export function takeChoice(): { id: string; card: Loose; isOut: boolean }[] {
  return [...(stage.element?.querySelectorAll<HTMLElement>('.choice-card') ?? [])].map((element) => {
    const [x, y] = middle(element)
    const face = element.firstElementChild!.cloneNode(true) as HTMLElement
    return { id: element.dataset.choice!, card: takeOut(face, { x, y, wide: element.offsetWidth }), isOut: element.getAttribute('aria-pressed') === 'true' }
  })
}
