import type { Screen } from '../../table/screen'
import { edgesOf } from '../layouts/places'

/*
 * Where everything of an auction goes. All numbers are in u, from the top left corner of the whole screen. At your own table
 * the cloth covers exactly the table you have just fought on: the lots and what is written about them lie on it, and the mat
 * with your gems in front of it, where your hand was. In the War Tent there is only the mat. From design/feel/warot-auction.js.
 */

export interface Area {
  x: number
  y: number
  w: number
  h: number
}
export interface AuctionPlaces {
  isTent: boolean
  /** The size of the whole screen. */
  wide: number
  tall: number
  /** The cloth, the mat, and what is written about a lot. */
  cloth: Area
  mat: Area
  caption: Area
  /** How wide the picture of somebody at the table is, and the room between two of them. */
  person: number
  between: number
  /** Where the table's far edge is, and everyone behind it. */
  edge: number
  /** The lots: how many next to each other, how wide each is, where the first row is, and how high one is with its bids. */
  columns: number
  rows: number
  lot: number
  gap: number
  rowGap: number
  bids: number
  top: number
  lotTall: number
  /** Bids lie over the lower part of the cards. */
  isTight: boolean
}
/** A lot narrower than this on a phone held upright needs more room, and how much is left for the bids then. */
const [SMALL, OVER] = [10, 3.4]
/** How much the button for the menu takes from the right on a phone held sideways. */
const MENU = 10.6
/** How high somebody at the table is, for their width. */
const TALL = 88 / 102

/** `people` at it, and so many `lots`. */
export function auctionPlaces({ shape, width, height: tall, full: wide }: Screen, { people, lots, isTent, hasFalse }: { people: number; lots: number; isTent: boolean; hasFalse: boolean }): AuctionPlaces {
  const [isComputer, isSideways, isUpright] = [shape === 'computer', shape === 'sideways', shape === 'upright']
  const gap = isComputer ? (lots > 7 ? 1.7 : 2.6) : isSideways ? (lots > 7 ? 1.1 : 1.6) : lots > 8 ? 1.1 : 1.7
  const rowGap = isComputer ? 1.4 : 2.6
  const room = isSideways ? 3.2 : people > 3 ? 9.4 : isUpright && people < 3 ? 4.8 : 6.4
  const size = { isTent, wide, tall, gap, rowGap }
  /** As wide as they fit, across and from top to bottom. */
  const fit = (across: number, top: number, bottom: number) => {
    const inRows = (rows: number, bids: number) => {
      const columns = Math.max(1, Math.ceil(lots / rows))
      const lot = Math.min(isComputer ? 18.4 : isSideways ? 14.4 : lots === 4 ? 15 : 14.6, (across - gap * (columns - 1)) / columns, ((bottom - top - rowGap * (rows - 1)) / rows - bids) / 1.4)
      return { top, lot, rows, columns, bids, isTight: bids < room, lotTall: lot * 1.4 + bids }
    }
    if (!isUpright) return inRows(1, room)
    const best = (bids: number) => [1, 2, 3].map((rows) => inRows(rows, bids)).reduce((one, other) => (other.lot > one.lot + 0.3 ? other : one))
    const roomy = best(room)
    // On a short screen what has been bid lies over the lower part of a card instead of below it.
    return roomy.lot < SMALL && room > OVER ? best(OVER) : roomy
  }
  if (isTent) {
    const h = isComputer ? 17 : isSideways ? 14.6 : 25
    const w = isComputer ? 92 : isSideways ? 72 : wide - 2.4
    const mat = { x: isSideways ? wide - w - 2.6 : (wide - w) / 2, y: tall - 1.4 - h, w, h }
    const caption = isSideways ? { x: 2, y: mat.y, w: mat.x - 4.4, h } : { x: 2, y: mat.y - 10.4, w: wide - 4, h: 8 }
    const top = isComputer ? 25.4 : isSideways ? 9.8 : 23.4
    const bottom = (isSideways ? mat.y - 1.8 : caption.y) - 0.4
    return {
      ...size, mat, caption, cloth: { x: 0, y: top - 4, w: wide, h: mat.y - top }, edge: top - 4, person: 10, between: 2,
      ...fit(Math.min(wide - (isComputer ? 14 : isSideways ? 5 : 2.4), isComputer ? 132 : 200), top, bottom),
    }
  }
  const edges = edgesOf(shape)
  const over = 1.1
  const cloth = { x: (wide - width) / 2 + edges.side - over, y: edges.top - over, w: width - 2 * edges.side + 2 * over, h: tall - edges.top - edges.bottom + 2 * over }
  const end = cloth.y + cloth.h
  const [w, y, h] = isComputer
    ? [hasFalse ? 79 : 72, end + 3.2, Math.min(15.2, tall - end - 3.8)]
    : isSideways
      ? [hasFalse ? 82 : 72, tall - 8.3, 7.8]
      : [cloth.w - 1, end + 2.2, Math.min(24.4, tall - end - 2.8)]
  // The menu is in the corner beside it.
  const mat = { x: Math.min(cloth.x + (cloth.w - w) / 2, isSideways ? wide - MENU - w : Infinity), y, w, h }
  const caption = isSideways
    ? { x: 1.4, y: cloth.y + 1.4, w: cloth.x - 3, h: cloth.h - 3 }
    : { x: cloth.x + 5, y: end - (isComputer ? 12.4 : 10.4), w: cloth.w - 10, h: isComputer ? 9.6 : 8.4 }
  const top = cloth.y + (isComputer ? 10.8 : isSideways ? 4.2 : 10.4)
  const bottom = (isSideways ? Math.min(end, mat.y) - 1.2 : caption.y) - 0.4
  const between = people > 3 ? (isComputer ? 3 : isSideways ? 0 : 1) : isComputer ? 6 : isSideways ? 2 : 3
  // Held sideways the names stand beside them.
  const name = isSideways ? SIGN : 0
  const edge = cloth.y + 0.7
  const person = Math.min((edge - 0.6) / TALL, isComputer ? (people > 3 ? 15 : 19.4) : isSideways ? (people > 2 ? 9.8 : 11.5) : people > 2 ? 13 : 13.8, (wide - 3) / people - between - name)
  return { ...size, cloth, mat, caption, edge, person, between, ...fit(cloth.w - (isComputer ? 9 : isSideways ? 5 : 3.4), top, bottom) }
}
/** How wide the sign with somebody's name is, where it stands beside them. */
export const SIGN = 11.4
