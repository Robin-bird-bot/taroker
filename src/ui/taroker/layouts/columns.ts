import type { Screen, Shape } from '../../table/screen'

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
  computer: { left: 5, across: 134, widest: 33.5, spare: 4.6, card: 0, apart: 0.8 },
  sideways: { left: 3, across: 102, widest: 25.5, spare: 3, card: 5.6, apart: 0.62 },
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

export function columnsFor({ shape, height }: Screen, players: number, mostHands: number): Columns {
  const { left, across, widest, spare, card: small, apart } = COLUMN[shape]
  const { top, bottom } = AREA[shape]
  const width = across / players
  // The same size from the first hand on. Only a player with more than three makes them smaller.
  const card = shape === 'computer' ? ((height - top - bottom) / Math.max(ROWS, mostHands) - LABEL) / 1.4 : small
  const room = Math.min(width, widest) - spare
  return { left, width, card, step: (cards) => (cards < 2 ? 0 : Math.min(card * apart, (room - card) / (cards - 1))) }
}
