import { betweenEnds, FAN, raisedSize, tallness, type Fanned, type FanSize, type FanState, type Place, type Point, type Shown } from './fanLayout'
import type { Shape } from './screen'

/*
 * The other way to hold your hand: laid out straight, where no card covers another. It is one row while the cards
 * stay a good size, and then two or more. Also the row of picked cards that a finger has taken out of the hand.
 * Measured like the fan: in u, from the middle of the screen's bottom edge.
 */

/** How much room the rows get, and how wide a card should stay before another row is better. */
const ROOM: Record<Shape, { widest: number; highest: number; good: number }> = {
  computer: { widest: 74, highest: 34, good: 9 },
  sideways: { widest: 57, highest: 26, good: 7.4 },
  upright: { widest: 50, highest: 29, good: 9 },
}
/** Between two cards. */
const SPACE = 0.7
const MOST_ROWS = 4
/** How far the cards part around the place a dragged card would go. */
const PART = 0.45

export interface Row {
  /** The first card in it, and how many there are. */
  from: number
  count: number
  /** Its bottom edge, and its left end. */
  low: number
  left: number
}
export interface Rows {
  card: number
  /** From the top one down. */
  rows: Row[]
  /** The highest edge, and from the middle to the widest row's end. */
  high: number
  half: number
  shown: Shown[]
}

export function rowsFor(shape: Shape, scale: number, shown: Shown[], screenHeight: number): Rows {
  const { widest, highest, good } = ROOM[shape]
  const most = raisedSize(shape, scale).card
  const k = most / FAN[shape].card
  if (shown.length === 0) return { card: most, rows: [], high: FAN[shape].raised, half: most / 2, shown }
  const tallest = Math.min(screenHeight * 0.62, highest * k)
  const heightOf = (row: Shown[]) => Math.max(...row.map(tallness))
  let best: { card: number; split: Shown[][] } | null = null
  for (let count = 1; count <= Math.min(MOST_ROWS, shown.length); count++) {
    const per = Math.ceil(shown.length / count)
    const split = Array.from({ length: count }, (_, row) => shown.slice(row * per, (row + 1) * per)).filter((row) => row.length > 0)
    const high = split.reduce((sum, row) => sum + heightOf(row), 0)
    const card = Math.min(most, (widest - (per - 1) * SPACE) / per, (tallest - 1 - (split.length - 1) * SPACE) / high)
    // One more row has to be worth it.
    if (!best || card > best.card * 1.04) best = { card, split }
    if (best.card >= good * Math.min(k, 1.25)) break
  }
  const { card, split } = best!
  const rows: Row[] = []
  let low = 1
  let from = shown.length
  for (const row of [...split].reverse()) {
    from -= row.length
    rows.unshift({ from, count: row.length, low, left: -(row.length * (card + SPACE) - SPACE) / 2 })
    low += card * heightOf(row) + SPACE
  }
  return { card, rows, high: low - SPACE, half: Math.max(...rows.map(({ left }) => -left)), shown }
}

/** The hand at rest while it is laid out straight: one flat row, with every card in it. */
export const flat = (size: FanSize): FanSize => ({ ...size, radius: 1e6, closest: 0 })

/** The raised hand's outer sizes, for everything around it: the round buttons, and how far up a card is taken out. */
export const aroundRows = (shape: Shape, { card, high }: Rows): FanSize => {
  const { button } = FAN[shape]
  return { ...flat(FAN[shape]), card, raised: high, button: shape === 'upright' ? { ...button, top: button.top + liftOf(shape, high) } : button }
}
/** How much higher the raised hand reaches than usual. What stands above it upright moves up by this. */
export const liftOf = (shape: Shape, high: number) => Math.max(0, high + (shape === 'upright' ? 2.6 : 0) - FAN[shape].raised)

const rowOf = ({ rows }: Rows, index: number) => rows.find(({ from, count }) => index >= from && index < from + count) ?? rows.at(-1)!
/** The row a height falls in. Above the top one is still the top one. */
const rowAt = ({ rows }: Rows, y: number) => rows.find(({ low }) => y >= low - SPACE / 2) ?? rows.at(-1)!

export function placeInRow(all: Rows, shape: Shape, index: number, card: Shown & { hot: boolean }, screen: { width: number; height: number }): Place {
  const row = rowOf(all, index)
  const x = row.left + (index - row.from) * (all.card + SPACE) + all.card / 2
  if (!card.hot) return { x, down: -row.low - (card.picked ? all.card * 0.13 : 0), angle: 0, scale: 1 }
  // The card being looked at gets at least as large as in the fan, however small the others are.
  const { card: usual, growTall } = FAN[shape]
  const scale = Math.max(1.12, (usual * (card.tall ? growTall : 1)) / all.card)
  const height = all.card * tallness(card)
  const limit = screen.width / 2 - (all.card * scale) / 2
  const low = Math.max(0.6, Math.min(screen.height - 1 - height * scale, row.low - (height * (scale - 1)) / 2))
  return { x: Math.max(-limit, Math.min(limit, x)), down: -low, angle: 0, scale }
}

/** The card at a point, as `cardAt` does for the fan. */
export function cardInRows(low: Fanned, all: Rows, state: FanState, point: Point): number | null {
  if (all.rows.length === 0) return null
  const isCaught = point.y <= low.size.rest + 1 && betweenEnds(low, false, point)
  const isInside = point.y <= all.high + (state.hot === null ? 1 : 2) && Math.abs(point.x) <= all.half + 0.6
  if (!isCaught && !(state.raised && isInside)) return null
  const row = rowAt(all, point.y)
  return row.from + Math.max(0, Math.min(row.count - 1, Math.floor((point.x - row.left + SPACE / 2) / (all.card + SPACE))))
}

/** The gap a dragged card would go into, and in which row: the end of one is the start of the next. */
export function gapInRows(all: Rows, { x, y }: Point): { slot: number; row: number } | null {
  if (all.rows.length === 0 || y > all.high + 7) return null
  const row = rowAt(all, y)
  return { slot: row.from + Math.max(0, Math.min(row.count, Math.round((x - row.left + SPACE / 2) / (all.card + SPACE)))), row: all.rows.indexOf(row) }
}
/** The glowing line in a gap. */
export function glowInRows(all: Rows, slot: number, row: number) {
  const { left, from, low } = all.rows[row] ?? all.rows.at(-1)!
  return { x: left + (slot - from) * (all.card + SPACE) - SPACE / 2, down: -low, angle: 0, along: 0, height: all.card * 1.4 }
}
/** How far a card moves aside for the line. */
export const partInRows = (all: Rows, index: number, slot: number, row: number) => (rowOf(all, index) === all.rows[row] ? (index < slot ? -PART : PART) : 0)

// ---------- The row above the hand ----------

const ABOVE: Record<Shape, { card: number; widest: number }> = {
  computer: { card: 9.5, widest: 60 },
  sideways: { card: 7.6, widest: 46 },
  upright: { card: 8.8, widest: 49 },
}
export interface Above {
  card: number
  /** Its bottom edge. */
  low: number
  /** The middle of each card. */
  x: number[]
}
/**
 * Where picked cards stand that a finger has taken out. `high` is how high the hand reaches right now, and `lift` how
 * much more that is than usual.
 */
export function rowAbove(shape: Shape, count: number, isRaised: boolean, high: number, lift: number): Above {
  const { card, widest } = ABOVE[shape]
  const step = Math.min(card + 0.8, (widest - card) / Math.max(1, count - 1))
  const low = { computer: Math.max(26, high + 3), sideways: isRaised ? high + 2.4 : 9.6, upright: 33.8 + lift }[shape]
  return { card, low, x: Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step) }
}
/** Which of them is at a point. The ones further right lie on top. */
export function cardAbove({ card, low, x }: Above, shown: Shown[], point: Point): number | null {
  const index = x.findLastIndex((middle, i) => Math.abs(point.x - middle) <= card / 2 && point.y >= low && point.y <= low + card * tallness(shown[i]))
  return index < 0 ? null : index
}
