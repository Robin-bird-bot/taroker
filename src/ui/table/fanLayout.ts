import type { Shape } from './screen'

/*
 * Where every card in the fan goes, and which one is being pointed at. All numbers are in u, measured
 * from the middle of the screen's bottom edge: x to the right, y upward.
 *
 * Which card is pointed at is worked out from the cards' resting places, never from where a lifted card
 * is drawn. Otherwise a card that moves out from under the mouse would drop back, and flicker.
 */

export interface FanSize {
  /** How wide a card is. */
  card: number
  /** How high the middle card's top edge sits, raised and at rest. */
  raised: number
  rest: number
  /** The widest the fan gets, the usual distance between cards, and the least before it shows only part of the hand. */
  widest: number
  gap: number
  closest: number
  /** The circle the cards lie on. Larger is flatter. */
  radius: number
  /** How much the card being looked at grows. Tarots have small text, so they grow more. */
  grow: number
  growTall: number
  /** The round buttons at its ends: width, distance from the fan, and height above the bottom edge. */
  button: { size: number; gap: number; top: number }
}

export const FAN: Record<Shape, FanSize> = {
  computer: {
    card: 15, raised: 23.6, rest: 9.4, widest: 66, gap: 7.4, closest: 4.2, radius: 92, grow: 1.2, growTall: 1.5,
    button: { size: 5.6, gap: 1.2, top: 8.4 },
  },
  sideways: {
    card: 11, raised: 17.4, rest: 6.8, widest: 54, gap: 5.8, closest: 3.4, radius: 72, grow: 1.25, growTall: 1.7,
    button: { size: 6.3, gap: 0.5, top: 7 },
  },
  upright: {
    card: 12, raised: 18, rest: 8.6, widest: 47, gap: 6.1, closest: 3.6, radius: 78, grow: 1.2, growTall: 1.75,
    button: { size: 6.2, gap: 0, top: 27 },
  },
}

/** A picked card stands this much higher, as a share of its width. */
const LIFT = 0.19

export interface Spread {
  /** Cards showing, and how many are hidden at each end. */
  count: number
  before: number
  after: number
  gap: number
  /** From the middle to the end of the last card. */
  half: number
}

/** Cards first move closer together. When their corners would no longer show, only part of the hand does. */
export function spread(size: FanSize, total: number, offset = 0): Spread {
  const most = 1 + Math.floor((size.widest - size.card) / size.closest)
  const count = Math.min(total, most)
  const before = Math.max(0, Math.min(offset, total - most))
  const gap = Math.min(size.gap, (size.widest - size.card) / Math.max(1, count - 1))
  return { count, before, after: total - count - before, gap, half: (Math.max(1, count) - 1) * (gap / 2) + size.card / 2 }
}

/** How far a card leans, in radians. */
const lean = (size: FanSize, { count, gap }: Spread, index: number) => ((index - (count - 1) / 2) * gap) / size.radius
/** Cards further from the middle sit lower. */
const drop = (size: FanSize, angle: number) => size.radius * (1 - Math.cos(angle))
const lift = (size: FanSize, picked: boolean) => (picked ? size.card * LIFT : 0)

export interface Shown {
  picked: boolean
  /** A Tarot or item. Playing cards are shorter. */
  tall: boolean
}
const heightOf = (size: FanSize, { tall }: Shown) => size.card * (tall ? 1.65 : 1.4)
/** How high a card's top edge sits when nothing is pointing at it. */
const topOf = (size: FanSize, cards: Spread, index: number, card: Shown, raised: boolean) =>
  (raised ? size.raised : size.rest) + lift(size, card.picked) - drop(size, lean(size, cards, index))

export interface Place {
  /** From the middle, and how far the card's bottom edge is pushed below the screen's. */
  x: number
  down: number
  angle: number
  scale: number
}

export function placeCard(
  size: FanSize,
  cards: Spread,
  index: number,
  card: Shown & { hot: boolean; raised: boolean },
  screenWidth: number,
): Place {
  const angle = lean(size, cards, index)
  const x = Math.sin(angle) * size.radius
  if (card.hot) {
    const scale = card.tall ? size.growTall : size.grow
    const limit = screenWidth / 2 - (size.card * scale) / 2
    return { x: Math.max(-limit, Math.min(limit, x)), down: -1, angle: 0, scale }
  }
  return { x, down: heightOf(size, card) - topOf(size, cards, index, card, card.raised), angle, scale: 1 }
}

/** A card being dragged: under the pointer, standing straight. `x` is its middle and `y` the pointer's height. */
export function placeHeld(size: FanSize, card: Shown, { x, y }: Point, screenWidth: number): Place {
  const limit = (screenWidth - size.card) / 2
  return { x: Math.max(-limit, Math.min(limit, x)), down: -Math.max(0, y - heightOf(size, card) * 0.45), angle: 0, scale: 1.1 }
}

/** Which place a dragged card would land in. */
export const placeUnder = ({ count, gap }: Spread, x: number) =>
  Math.max(0, Math.min(count - 1, Math.round(x / gap + (count - 1) / 2)))

/** Whether a dragged card is held past the end of the fan while more cards are hidden there: -1 left, 1 right. */
export function pastEnd({ count, gap, before, after }: Spread, x: number): -1 | 0 | 1 {
  const end = ((count - 1) * gap) / 2 + 0.8
  return x > end && after > 0 ? 1 : x < -end && before > 0 ? -1 : 0
}

export interface FanState {
  raised: boolean
  /** The card being looked at, counted from the first one showing. */
  hot: number | null
}
export const LOW: FanState = { raised: false, hot: null }

export interface Point {
  x: number
  y: number
}

/** Where a point falls on a resting card: from its middle line, and up from its bottom edge, along its own lean. */
function onCard(size: FanSize, cards: Spread, index: number, card: Shown, raised: boolean, { x, y }: Point) {
  const angle = lean(size, cards, index)
  const right = x - Math.sin(angle) * size.radius
  const above = y - (topOf(size, cards, index, card, raised) - heightOf(size, card))
  return { across: right * Math.cos(angle) - above * Math.sin(angle), along: right * Math.sin(angle) + above * Math.cos(angle) }
}

/** The card on top at a point, going by the cards' slanted edges. If there is none, the one whose place it is. */
function nearestCard(size: FanSize, cards: Spread, shown: Shown[], raised: boolean, point: Point): number {
  let nearest = -1
  for (let index = cards.count - 1; index >= 0; index--) {
    const { across, along } = onCard(size, cards, index, shown[index], raised, point)
    if (across < -size.card / 2) continue
    if (across <= size.card / 2 && along >= 0 && along <= heightOf(size, shown[index])) return index
    if (nearest < 0) nearest = index
  }
  return Math.max(0, nearest)
}

/** Whether a point is between the outer edges of the first and last card, which lean outward. */
function betweenEnds(size: FanSize, cards: Spread, shown: Shown[], raised: boolean, point: Point): boolean {
  const last = cards.count - 1
  const edge = size.card / 2 + 0.6
  return onCard(size, cards, 0, shown[0], raised, point).across >= -edge && onCard(size, cards, last, shown[last], raised, point).across <= edge
}

/** The card resting under a point. Always the one under it once the fan is raised, so raising it does not change the answer. */
export function cardAt(size: FanSize, cards: Spread, shown: Shown[], state: FanState, point: Point): number | null {
  if (cards.count === 0) return null
  // A spot that raises the fan must also keep it raised, though the lower half of a raised card is further in.
  const caught = point.y <= size.rest + 1 && betweenEnds(size, cards, shown, false, point)
  if (!caught && !(state.raised && betweenEnds(size, cards, shown, true, point))) return null
  const index = nearestCard(size, cards, shown, state.raised, point)
  // Once raised it lets go a little later than it caught, so the edge of the fan is not jumpy.
  const margin = !state.raised ? 1 : state.hot === null ? 1.4 : 3
  if (point.y > topOf(size, cards, index, shown[index], state.raised) + margin) return null
  return state.raised ? index : nearestCard(size, cards, shown, true, point)
}

export interface FanButton {
  id: string
  side: -1 | 1
  /** 0 is the lowest. */
  row: number
}

/** How high a round button's top edge is, and how far from the middle its inner edge. */
function buttonSpot(size: FanSize, shape: Shape, reach: number, { side, row }: FanButton, screenWidth: number) {
  const { button, card } = size
  if (shape === 'upright') return { top: row > 0 ? 7 : button.top, out: screenWidth / 2 - button.size - 0.8 }
  const top = button.top + row * (button.size + 0.8)
  // The first card leans out over the higher buttons, and its number is in that corner.
  const angle = (reach - card / 2) / size.radius
  const corner = Math.sin(angle) * size.radius + (Math.cos(angle) * card) / 2 + Math.sin(angle) * card * 1.4
  return { top, out: (side < 0 && row > 0 ? Math.max(reach, corner) : reach) + button.gap }
}

/** The left and top edge of a round button, in u from the table's top left corner. */
export function placeButton(size: FanSize, shape: Shape, reach: number, button: FanButton, screen: { width: number; height: number }) {
  const { top, out } = buttonSpot(size, shape, reach, button, screen.width)
  const middle = screen.width / 2
  return { left: button.side < 0 ? middle - out - size.button.size : middle + out, top: screen.height - top }
}

/** The strip between the fan and its round buttons, buttons included. The mouse can cross it without dropping the fan. */
export function besideFan(size: FanSize, shape: Shape, reach: number, buttons: FanButton[], { x, y }: Point, screenWidth: number): boolean {
  const spots = buttons.filter(({ side }) => side < 0 === x < 0).map((button) => buttonSpot(size, shape, reach, button, screenWidth))
  if (spots.length === 0) return false
  if (shape === 'upright') return y <= size.button.top + 0.5 && Math.abs(x) > screenWidth / 2 - 7.5
  return y <= Math.max(...spots.map(({ top }) => top)) + 1 && Math.abs(x) <= Math.max(...spots.map(({ out }) => out)) + size.button.size + 1
}

/** Whether a point is on a round button. It wins from the card under it, which would otherwise grow and cover it. */
export function onButton(size: FanSize, shape: Shape, reach: number, buttons: FanButton[], { x, y }: Point, screenWidth: number): boolean {
  return buttons.some((button) => {
    const { top, out } = buttonSpot(size, shape, reach, button, screenWidth)
    const across = x * button.side - out
    return across >= 0 && across <= size.button.size && y <= top && y >= top - size.button.size
  })
}

/** What the fan does when the pointer is at a point. Gives back the same object when nothing changes. */
export function follow(state: FanState, card: number | null, beside: boolean): FanState {
  const raised = card !== null || (state.raised && beside)
  return raised === state.raised && card === state.hot ? state : { raised, hot: card }
}
