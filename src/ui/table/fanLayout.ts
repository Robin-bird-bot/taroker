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
  /** How far up a card is dragged before it leaves the fan for the table. */
  out: number
  /** The round buttons at its ends: width, distance from the fan, and height above the bottom edge. */
  button: { size: number; gap: number; top: number }
}

export const FAN: Record<Shape, FanSize> = {
  computer: {
    card: 15, raised: 23.6, rest: 9.4, widest: 66, gap: 7.4, closest: 4.2, radius: 92, grow: 1.2, growTall: 1.5, out: 6,
    button: { size: 5.6, gap: 1.2, top: 8.4 },
  },
  sideways: {
    card: 11, raised: 17.4, rest: 6.8, widest: 54, gap: 5.8, closest: 3.4, radius: 72, grow: 1.25, growTall: 1.7, out: 2.5,
    button: { size: 6.3, gap: 0.5, top: 7 },
  },
  upright: {
    card: 12, raised: 18, rest: 8.6, widest: 47, gap: 6.1, closest: 3.6, radius: 78, grow: 1.2, growTall: 1.75, out: 6,
    button: { size: 6.2, gap: 0, top: 27.7 },
  },
}

/** How small and how big the player can make the raised fan, and the widest it then gets. At rest it keeps its normal size. */
export const SMALLEST = 0.7
export const BIGGEST: Record<Shape, number> = { computer: 1.8, sideways: 1.5, upright: 1.45 }
const WIDEST: Record<Shape, number> = { computer: 78, sideways: 55, upright: 49 }

/** The fan's sizes while raised, with the player's own fan size. 1 is normal. */
export function raisedSize(shape: Shape, scale: number): FanSize {
  const size = FAN[shape]
  const k = Math.max(SMALLEST, Math.min(BIGGEST[shape], scale))
  if (k === 1) return size
  return {
    ...size,
    card: size.card * k,
    raised: size.raised * k,
    gap: size.gap * k,
    closest: size.closest * k,
    radius: size.radius * k,
    widest: Math.min(WIDEST[shape], size.widest * k),
    // The cards are larger already, so the one being looked at has less growing to do.
    grow: 1 + (size.grow - 1) / k,
    growTall: 1 + (size.growTall - 1) / k,
    // Upright, the round buttons sit above the fan and move up with it.
    button: shape === 'upright' ? { ...size.button, top: size.button.top + (size.raised + 4.5) * (k - 1) } : size.button,
  }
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
/** How high a card is for its width. */
export const tallness = ({ tall }: Shown) => (tall ? 1.65 : 1.4)
const heightOf = (size: FanSize, card: Shown) => size.card * tallness(card)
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

/** One way the fan is spread out: its sizes, how many cards show, and what they are. */
export interface Fanned {
  size: FanSize
  cards: Spread
  shown: Shown[]
}

/** How far the cards part around the place a dragged card would go, as a share of the distance between them. */
export const PART = 0.13

/**
 * The gap a dragged card would go into: 0 is before the first card showing, and `count` is after the last.
 * Null when the pointer is well above the fan, which means the card stays where it was.
 */
export function gapAt({ size, cards }: Fanned, { x, y }: Point): number | null {
  if (y > size.raised + 9) return null
  const { count, gap } = cards
  const end = ((count - 1) / 2) * gap
  if (x > end + size.card * 0.1) return count
  return Math.max(0, Math.min(count - 1, Math.round((x + size.card / 2 + end) / gap)))
}

/** The glowing line in a gap: along the left edge of the card after it, or the right edge of the last card. */
export function placeGlow({ size, cards }: Fanned, slot: number): { x: number; down: number; angle: number; along: number; height: number } {
  const { count, gap } = cards
  const angle = ((Math.min(slot, count) - 0.5 - (count - 1) / 2) * gap) / size.radius
  const height = size.card * 1.4
  return {
    x: Math.sin(angle) * size.radius,
    down: height - size.raised + drop(size, angle),
    angle,
    along: slot === count ? size.card / 2 - gap * (0.5 - PART) : gap / 2 - size.card / 2,
    height,
  }
}

/** Whether a dragged card is held at an end of the fan while more cards are hidden there: -1 left, 1 right. */
export function pastEnd({ half, before, after }: Spread, x: number): -1 | 0 | 1 {
  return x > half - 1.5 && after > 0 ? 1 : x < 1.5 - half && before > 0 ? -1 : 0
}

export interface FanState {
  raised: boolean
  /** The card being looked at, counted from the first one showing. */
  hot: number | null
  /** The card a finger is on, or was last on. It stays in focus after the finger has gone. */
  focus?: string | null
  /** The hand has sunk back down, and only the card in focus stays up. */
  sunk?: boolean
}
export const LOW: FanState = { raised: false, hot: null }

export interface Point {
  x: number
  y: number
}

/** Where a point falls on a resting card: from its middle line, and up from its bottom edge, along its own lean. */
function onCard({ size, cards, shown }: Fanned, index: number, raised: boolean, { x, y }: Point) {
  const angle = lean(size, cards, index)
  const right = x - Math.sin(angle) * size.radius
  const above = y - (topOf(size, cards, index, shown[index], raised) - heightOf(size, shown[index]))
  return { across: right * Math.cos(angle) - above * Math.sin(angle), along: right * Math.sin(angle) + above * Math.cos(angle) }
}

/** The card on top at a point, going by the cards' slanted edges. If there is none, the one whose place it is. */
function nearestCard(fan: Fanned, raised: boolean, point: Point): number {
  const { size, cards, shown } = fan
  let nearest = -1
  for (let index = cards.count - 1; index >= 0; index--) {
    const { across, along } = onCard(fan, index, raised, point)
    if (across < -size.card / 2) continue
    if (across <= size.card / 2 && along >= 0 && along <= heightOf(size, shown[index])) return index
    if (nearest < 0) nearest = index
  }
  return Math.max(0, nearest)
}

/** Whether a point is between the outer edges of the first and last card, which lean outward. */
export function betweenEnds(fan: Fanned, raised: boolean, point: Point): boolean {
  const edge = fan.size.card / 2 + 0.6
  return onCard(fan, 0, raised, point).across >= -edge && onCard(fan, fan.cards.count - 1, raised, point).across <= edge
}

/**
 * The card resting under a point, counted along the raised fan. `low` is the fan at rest and `high` is the raised one.
 * Always the one under it once the fan is raised, so raising it does not change the answer.
 */
export function cardAt(low: Fanned, high: Fanned, state: FanState, point: Point): number | null {
  if (high.cards.count === 0) return null
  // A spot that raises the fan must also keep it raised, though the lower half of a raised card is further in.
  const caught = point.y <= low.size.rest + 1 && betweenEnds(low, false, point)
  if (!caught && !(state.raised && betweenEnds(high, true, point))) return null
  if (!state.raised) {
    const index = nearestCard(low, false, point)
    return point.y > topOf(low.size, low.cards, index, low.shown[index], false) + 1 ? null : nearestCard(high, true, point)
  }
  // Once raised it lets go a little later than it caught, so the edge of the fan is not jumpy.
  const index = nearestCard(high, true, point)
  const margin = (state.hot === null ? 1.4 : 3) * (high.size.card / low.size.card)
  return point.y > topOf(high.size, high.cards, index, high.shown[index], true) + margin ? null : index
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
  // Upright the first and third stand over the corner of the hand, and the arrows lie low beside it.
  if (shape === 'upright') return { top: row === 1 ? 7 : button.top - row * 3.15, out: screenWidth / 2 - button.size - 0.8 }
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
