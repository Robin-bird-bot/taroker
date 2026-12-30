import type { Screen, Shape } from '../../table/screen'
import type { Box } from './altarPlaces'

/*
 * How large the played hands are. Each player has a column under their portrait. All numbers are in u.
 * On a computer three hands always fit in a column. On a phone they are small, and the table scrolls.
 */

/** Where the hands can go: how far the table's inside is from the top and bottom of the screen. */
export const AREA: Record<Shape, { top: number; bottom: number }> = {
  computer: { top: 19.6, bottom: 21.6 },
  sideways: { top: 12, bottom: 12.6 },
  upright: { top: 21.5, bottom: 36.8 },
}
/**
 * The players share `across`. A hand is never wider than `widest`, and keeps `spare` free beside it.
 * `apart` is how far apart its cards are if there is room, as a share of a card.
 */
const COLUMN: Record<Shape, { left: number; across: number; widest: number; spare: number; card: number; apart: number }> = {
  computer: { left: 7.6, across: 129.4, widest: 33.5, spare: 4.6, card: 0, apart: 0.8 },
  sideways: { left: 7, across: 94.4, widest: 25.5, spare: 3, card: 5.6, apart: 0.62 },
  upright: { left: 1.3, across: 49.4, widest: 18, spare: 1.3, card: 4.7, apart: 0.62 },
}
/** On a computer: how many hands fit, and the height of a hand's name and the space around it. */
const ROWS = 3
const LABEL = 4.3

export interface Columns {
  left: number
  width: number
  /** How wide a card is. */
  card: number
  /** From one card to the next in a hand of this many. */
  step: (cards: number) => number
}

/** Points that belong to no hand stand under a player's last one. On a computer that takes some of the hands' room. */
const GAINS = 4

export function columnsFor({ shape, height }: Screen, players: number, mostHands: number, hasGains = false): Columns {
  const { left, across, widest, spare, card: small, apart } = COLUMN[shape]
  const { top, bottom } = AREA[shape]
  const width = across / players
  // The same size from the first hand on. Only a player with more than three makes them smaller.
  const card = shape === 'computer' ? ((height - top - bottom - (hasGains ? GAINS : 0)) / Math.max(ROWS, mostHands) - LABEL) / 1.4 : small
  const room = Math.min(width, widest) - spare
  return { left, width, card, step: (cards) => (cards < 2 ? 0 : Math.min(card * apart, (room - card) / (cards - 1))) }
}

// ---------- Cards laid out over the middle of the table, to pick from or in a show ----------

/** All these need to know about the screen, in units. */
type Size = Pick<Screen, 'shape' | 'width' | 'height'>

/** The table's own edge, from the top and bottom of the screen. The same numbers are in taroker-table.css. */
export const EDGE: Record<Shape, { side: number; top: number; bottom: number }> = {
  computer: { side: 2, top: 16.8, bottom: 20 },
  sideways: { side: 0.6, top: 10, bottom: 11.2 },
  upright: { side: 0.4, top: 19.4, bottom: 35.3 },
}
const ROW: Record<Shape, { card: number; across: number; up: number }> = {
  computer: { card: 13, across: 92, up: 1 },
  sideways: { card: 8.6, across: 84, up: 1 },
  upright: { card: 10.4, across: 49, up: 2 },
}
/** How high a playing card is for its width. */
const TALL = 1.4

export interface Rows {
  /** How wide a card is. */
  card: number
  /** The middle of each card, in reading order. */
  at: { x: number; y: number }[]
  /** Where the last row ends. */
  bottom: number
}
/** The spot shows are centred on: a little above the middle of the table. */
export function centerOf({ shape, width, height }: Size) {
  const { top, bottom } = EDGE[shape]
  return { x: width / 2, y: top + (height - bottom - top) * 0.46 }
}
const MOST_ROWS = 3
const WINDOW_ROOM = { computer: 14, sideways: 0, upright: 12.4 }
/** Places for this many cards, in as many rows as they need. Too many for the screen make them all smaller. */
export function rowsFor(screen: Size, count: number, perRow = Infinity, size = 1): Rows {
  const { card: whole, across, up } = ROW[screen.shape]
  const card = whole * size
  const gap = card * 0.12
  const per = Math.max(1, Math.min(count, perRow, Math.floor((across + gap) / (card + gap))))
  const lines = Math.ceil(count / per)
  if (lines > MOST_ROWS && perRow === Infinity) return rowsFor(screen, count, perRow, size * 0.94)
  const middle = centerOf(screen)
  const high = card * TALL + gap
  // On a computer and on a low upright phone, three rows leave room above them for the window that says what this is about.
  if (screen.shape !== 'sideways' && lines === MOST_ROWS && perRow === Infinity && middle.y - up - (lines * high) / 2 < WINDOW_ROOM[screen.shape]) return rowsFor(screen, count, perRow, size * 0.94)
  // A phone's edge is close. Many rows still start on the screen.
  const y = Math.max(middle.y - up, ((lines - 1) / 2) * high + (card * TALL) / 2 + 1)
  const at = Array.from({ length: count }, (_, i) => {
    const line = Math.floor(i / per)
    const inLine = line === lines - 1 ? count - line * per : per
    return { x: middle.x + ((i % per) - (inLine - 1) / 2) * (card + gap), y: y + (line - (lines - 1) / 2) * high }
  })
  return { card, at, bottom: y + (lines * high) / 2 }
}

/** The name of a row stands over it on an upright phone, and takes this much. */
export const NAME_OVER = 2.8
/** Two rows of the same length, each with a name. */
export function twoRows(screen: Size, count: number): Rows {
  const rows = rowsFor(screen, count, count / 2)
  if (screen.shape !== 'upright') return rows
  return { ...rows, at: rows.at.map(({ x, y }, i) => ({ x, y: y + (i < count / 2 ? 0 : NAME_OVER) })), bottom: rows.bottom + NAME_OVER }
}

/** Where a card goes that the others are turned into, and where the arrow from it ends. Beside the row, or above it on an upright phone. */
export function besideRow(screen: Size): { card: number; x: number; y: number; to: { x: number; y: number } } {
  const { x, y } = centerOf(screen)
  if (screen.shape === 'upright') return { card: 10, x, y: y - 24, to: { x, y: y - 9 } }
  const isPhone = screen.shape === 'sideways'
  return { card: isPhone ? 8 : 10, x: x - (isPhone ? 30 : 38), y, to: { x: x - (isPhone ? 17 : 23), y } }
}

const SKY_WIDE: Record<Shape, number> = { computer: 22, sideways: 17, upright: 15 }
/** Places for Constellations to choose from, side by side. */
export function skiesFor(screen: Size, count: number) {
  const card = SKY_WIDE[screen.shape]
  const { x, y } = centerOf(screen)
  const at = Array.from({ length: count }, (_, i) => ({ x: x + (i - (count - 1) / 2) * card * 1.1, y }))
  // What it does is written below the card.
  const high = (card * SKY.height) / SKY.width
  return { card, at, boxes: at.map((each): Box => ({ x: each.x - card / 2, y: each.y - high * 0.58, wide: card, high: high * 1.03 + 6 })) }
}

/** The window that says which item is at work: how wide it is, and how far above the bottom of the screen its lowest place ends. */
const WINDOW: Record<Shape, { wide: number; low: number }> = {
  computer: { wide: 50, low: 27 },
  sideways: { wide: 52, low: 12 },
  upright: { wide: 48, low: 36 },
}
export const windowWidth = ({ shape }: Pick<Size, 'shape'>) => WINDOW[shape].wide
/** Its top edge: the place where it covers the least of what there is to choose from. Right above that if it can be. */
export function windowPlace({ shape, width, height }: Size, high: number, avoid: Box[]): number {
  const { wide, low } = WINDOW[shape]
  const left = (width - wide) / 2
  const covered = (top: number) =>
    avoid.reduce((sum, box) => sum + Math.max(0, Math.min(box.x + box.wide, left + wide) - Math.max(box.x, left)) * Math.max(0, Math.min(box.y + box.high, top + high) - Math.max(box.y, top)), 0)
  const above = Math.min(...avoid.map(({ y }) => y)) - high - 1.6
  const places = [above, 0.8, height - low - high, height * 0.42].filter((top) => top >= 0.4 && top + high <= height - 0.4)
  return places.sort((a, b) => covered(a) - covered(b))[0] ?? 0.6
}

/** The canvas every Constellation is drawn on. */
const SKY = { width: 137, height: 187 }
/** Where the table itself is on the screen, in units. */
export function feltPlace({ shape, width, height }: Size) {
  const { side, top, bottom } = EDGE[shape]
  return { left: side, top, width: width - side * 2, height: height - top - bottom }
}

/** Where a Constellation lies in the table. Each figure is as large as fits, by its height or its width. `box` is where the figure is on its canvas. */
export function skyPlace({ shape, width, height }: Size, [left, top, right, bottom]: number[]) {
  const edge = EDGE[shape]
  const high = height - edge.bottom - edge.top - 3.4
  const scale = Math.min(high / (bottom - top), (width * 0.88) / (right - left), (high / SKY.height) * 1.7)
  return {
    left: width / 2 - ((left + right) / 2) * scale,
    top: edge.top + 1.7 + high / 2 - ((top + bottom) / 2) * scale,
    width: SKY.width * scale,
    height: SKY.height * scale,
  }
}
