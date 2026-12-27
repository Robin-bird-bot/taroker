import type { Screen, Shape } from '../../table/screen'

/*
 * How large the played hands are. Each player has a column under their portrait. All numbers are in u.
 * On a computer, hands start large and shrink together as more are played. On a phone they are always small.
 */

/** Where the hands can go: how far the table's inside is from the top and bottom of the screen. */
export const AREA: Record<Shape, { top: number; bottom: number }> = {
  computer: { top: 21.2, bottom: 23.8 },
  sideways: { top: 12.7, bottom: 13.5 },
  upright: { top: 22.2, bottom: 37.7 },
}
/** With four players. `spare` is what a column keeps free at its sides, `apart` how far cards spread if they can. */
const COLUMN: Record<Shape, { left: number; width: number; card: number; spare: number; apart: number }> = {
  computer: { left: 5, width: 33.5, card: 13.5, spare: 4.6, apart: 0.8 },
  sideways: { left: 3, width: 25.5, card: 5.6, spare: 3, apart: 0.62 },
  upright: { left: 1.3, width: 12.35, card: 4.7, spare: 1.3, apart: 0.62 },
}
/** Height of a hand's name, outline and the space under it, on a computer. */
const LABEL = 4.6

export interface Columns {
  left: number
  width: number
  /** How wide a card is. */
  card: number
  /** From one card to the next in a hand of this many. */
  step: (cards: number) => number
}

export function columnsFor({ shape, width: screenWidth, height }: Screen, players: number, mostHands: number): Columns {
  const four = COLUMN[shape]
  // Fewer players get wider columns, so their cards overlap less.
  const width = Math.min((four.width * 4) / players, four.width * 1.35)
  const { top, bottom } = AREA[shape]
  const card = shape === 'computer' ? Math.min(four.card, ((height - top - bottom) / Math.max(1, mostHands) - LABEL) / 1.4) : four.card
  return {
    left: players === 4 ? four.left : (screenWidth - width * players) / 2,
    width,
    card,
    step: (cards) => (cards < 2 ? 0 : Math.min(card * four.apart, (width - four.spare - card) / (cards - 1))),
  }
}
