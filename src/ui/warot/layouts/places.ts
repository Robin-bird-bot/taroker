import type { Screen, Shape } from '../../table/screen'
import type { Side } from '../tableData'

/*
 * Where everything on Warot's table goes. All numbers are in u, from the top left corner.
 * The table holds only the battlefield. Portraits, piles, and later items and Tarots sit around it.
 */

interface Sizes {
  /** The table's edges, measured in from the screen's. */
  top: number
  bottom: number
  side: number
  /** From one lane to the next. */
  pitch: number
  /** Room between the table's edge and the cards, at the opponent's side and at yours. */
  above: number
  below: number
  /** The widest a card gets, and the least space between the two rows. */
  card: number
  between: number
  /** How much further in your own row sits, so a fan at rest never touches it. */
  lift: number
  /** The line across the middle. */
  line: number
  portrait: number
  /** A card in the opponent's hand. */
  back: number
  pile: number
}
const SIZES: Record<Shape, Sizes> = {
  computer: { top: 16, bottom: 20, side: 25, pitch: 18.6, above: 3.6, below: 3.6, card: 14, between: 9.6, lift: 4.6, line: 80, portrait: 14, back: 8, pile: 8.4 },
  sideways: { top: 9.8, bottom: 9.6, side: 20, pitch: 11.6, above: 2.1, below: 2.1, card: 9.4, between: 2.6, lift: 0, line: 58, portrait: 8.4, back: 5.4, pile: 5 },
  upright: { top: 16.4, bottom: 28, side: 0.4, pitch: 14.8, above: 2.6, below: 2.4, card: 13, between: 4, lift: 0, line: 44, portrait: 11, back: 5, pile: 5 },
}

export interface Box {
  left: number
  top: number
  width: number
  height?: number
}

export interface Places extends Sizes {
  /** How wide a card in play is. */
  width: number
  lane: (side: Side, lane: number) => Box
  /** One of the three shaded columns. */
  column: (lane: number) => Box
  /** How far down the middle between the two rows is. */
  middle: number
  /** Decks and lost cards, to the right of the table. Upright, only yours, below it. */
  pileAt: (side: Side, kind: 'deck' | 'lost') => Box | null
  /** A card in the opponent's hand, behind their portrait. Null upright, where only a number shows. */
  backAt: (index: number, count: number) => (Box & { angle: number }) | null
}

export function placesFor({ shape, width: across, height }: Screen): Places {
  const size = SIZES[shape]
  const { top, bottom, pitch, above, below, card, between, lift, portrait, back, pile } = size
  const middleX = across / 2
  const start = top + above
  const end = height - bottom - below
  const width = Math.min(card, (end - start - between) / 2.8)
  const rows = { them: start, you: end - width * 1.4 - lift }
  return {
    ...size,
    width,
    lane: (side, lane) => ({ left: middleX - width / 2 + (lane - 1) * pitch, top: rows[side], width, height: width * 1.4 }),
    column: (lane) => ({ left: middleX - pitch / 2 + (lane - 1) * pitch, top: top + 1.3, width: pitch, height: height - top - bottom - 2.6 }),
    middle: (rows.them + width * 1.4 + rows.you) / 2,
    pileAt: (side, kind) => {
      if (shape === 'upright' && side === 'them') return null
      const left = { computer: 121.4, sideways: 91.2, upright: 19.6 }[shape]
      const from = {
        computer: side === 'them' ? 22.6 : height - 41.4,
        sideways: side === 'them' ? 14.2 : height - 23.8,
        upright: height - 20.8,
      }[shape]
      return { left: left + (kind === 'lost' ? pile + 2.4 : 0), top: from, width: pile }
    },
    backAt: (index, count) => {
      if (shape === 'upright') return null
      const from = index - (count - 1) / 2
      // They leave room for the portrait in the middle.
      const beside = (Math.sign(from) * portrait) / 2
      return { left: middleX - back / 2 + from * back * 0.74 + beside, top: -back * 0.92 - Math.abs(from) * 0.4, width: back, angle: -from * 4 }
    },
  }
}

/** The most cards drawn in the opponent's hand. */
export const MOST_BACKS = 8
