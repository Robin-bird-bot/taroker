import type { Screen, Shape } from '../../table/screen'

/*
 * Where everything at the altar lies, in units. The same numbers are used to draw it and to animate it.
 * See "At the altar" in docs/TABLES.md. The stone is a picture of 216 by 96 pixels.
 */

const STONE = { wide: 216, high: 96 }
/** Which of the three places are open, counted from the left: the middle one first. */
const OPEN = [[], [1], [0, 1], [0, 1, 2]]
export const openPlaces = (count: number) => OPEN[Math.max(0, Math.min(3, count))]
/** The place that opens when there is room for one more. */
export const newPlace = (count: number) => openPlaces(count).find((place) => !openPlaces(count - 1).includes(place))!
/** In pixels of that picture: the middle of each place and how far down its items stand, and the tips of the candles. */
const PLACES = [50, 108, 166]
const FLOOR = 42
const CANDLES = [[21, 17], [79, 22], [137, 20], [195, 15]]
const FLAME = { wide: 11, high: 16, left: 5, up: 13 }

interface Sizes {
  /** How large each Ritual you can choose is, and where they start. */
  item: number
  top: number
  /** How wide the stone is. */
  stone: number
  /** How large an item on the stone is. */
  placed: number
}
const FEW: Record<Shape, Sizes> = {
  computer: { item: 15.5, top: 5.4, stone: 76, placed: 14.5 },
  sideways: { item: 8.6, top: 2.6, stone: 64, placed: 10 },
  upright: { item: 10, top: 4, stone: 50.5, placed: 11.6 },
}
/** More than this many need more room, and get smaller. */
const FEW_ARE: Record<Shape, number> = { computer: 4, sideways: 3, upright: 3 }
const MANY: Record<Shape, Partial<Sizes>> = { computer: { item: 13.5 }, sideways: { item: 7.4, top: 2.3, stone: 52, placed: 8.6 }, upright: {} }
/** From this many on they stand in rows with their words beside them: two rows on a computer, and as many as it takes on a sideways phone, which scrolls. */
const LOTS = 7
const ROWS = { computer: { item: 11, top: 5.4, high: 20 }, sideways: { item: 6.4, top: 1.4, high: 8.6 } }
const PER_ROW = 4
/** Two rows get all the room there is on a sideways phone. With more, the next one peeps out below them. */
const TWO = 9.3
/** The lowest a row of the list can be, for a finger. */
const LOWEST_ROW = 6.1
/** The widest column. */
const COLUMN = { computer: 30, sideways: 38 }

export interface Box {
  x: number
  y: number
  wide: number
  high: number
}
export interface AltarLayout {
  item: number
  /** The room for the Rituals to choose from. Side by side in columns, or below each other on an upright phone. */
  held: Box & { column: number | null; row: number | null }
  isMany: boolean
  /** How many of them stand in each row, when there is more than one row. */
  perRow: number | null
  stone: Box
  /** The three places. Each box is the item that stands there. */
  places: Box[]
  flames: Box[]
  /** Where the Constellation is carved. */
  carved: Box
  begin: Box
}

export function altarLayout({ shape, width, height }: Pick<Screen, 'shape' | 'width' | 'height'>, count: number): AltarLayout {
  const isMany = count > FEW_ARE[shape]
  const { item, top, stone: wide, placed } = { ...FEW[shape], ...(isMany && MANY[shape]) }
  const c = wide / STONE.wide
  const high = STONE.high * c
  const left = (width - wide) / 2
  const y = shape === 'computer' ? 46 : shape === 'sideways' ? (isMany ? height - 30 : 15) : height - 14 - high
  const floor = y + FLOOR * c
  const begin = { computer: { wide: 22, high: 6.4, down: 66 }, sideways: { wide: 18, high: 5.2, down: 64 }, upright: { wide: 18, high: 5.6, down: 62 } }[shape]
  const isUpright = shape === 'upright'
  // Upright, the Constellation stands above the stone, and the Rituals end above that.
  const listed = floor - placed - 10 - top
  // With more than fit, the last one shows only half. So everyone sees that the list goes on.
  const row = isUpright && count * LOWEST_ROW > listed ? listed / (Math.floor(listed / LOWEST_ROW - 0.5) + 0.5) : null
  const lots = count >= LOTS && !isUpright ? ROWS[shape as 'computer'] : null
  if (lots) {
    const perRow = shape === 'computer' ? Math.ceil(count / 2) : PER_ROW
    const across = width - (shape === 'computer' ? 4 : 3)
    const rows = Math.ceil(count / perRow)
    const row = shape === 'sideways' && rows === 2 ? TWO : lots.high
    return {
      ...altarLayout({ shape, width, height }, LOTS - 1),
      item: lots.item,
      held: { x: (width - across) / 2, y: lots.top, wide: across, high: Math.min(rows * row, y - lots.top), column: across / perRow, row },
      perRow,
    }
  }
  const column = isUpright ? null : Math.min(COLUMN[shape as 'computer'], (width - (shape === 'computer' ? 4 : 3)) / Math.max(1, count))
  return {
    item: isUpright && isMany ? Math.min(8.4, (row ?? listed / count) - 1.2) : item,
    held: { x: isUpright ? 1.5 : (width - column! * count) / 2, y: top, wide: isUpright ? width - 3 : column! * count, high: isUpright ? listed : y - top, column, row },
    isMany,
    perRow: null,
    stone: { x: left, y, wide, high },
    places: PLACES.map((x) => ({ x: left + x * c - placed / 2, y: floor - placed, wide: placed, high: placed })),
    flames: CANDLES.map(([x, up]) => ({ x: left + (x - FLAME.left) * c, y: y + (up - FLAME.up) * c, wide: FLAME.wide * c, high: FLAME.high * c })),
    carved: isUpright ? { x: 2, y: floor - placed - 8.5, wide: width - 4, high: 7 } : { x: left, y: y + 50 * c, wide, high: 8.4 * c },
    begin: { x: (width - begin.wide) / 2, y: y + begin.down * c, wide: begin.wide, high: begin.high },
  }
}
