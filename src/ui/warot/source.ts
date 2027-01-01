import type { WarotAction } from '../../games/warot/rules'
import type { Other } from './pieces/Doing'
import type { WarotScene } from './tableData'

/**
 * Where a table gets its game from: this device, or a room. The table does not know which. It draws what it is given,
 * and hands back what its player does.
 */
export interface WarotSource {
  view: WarotScene
  /** How you keep your hand, as card keys. Only how it is shown. */
  order: string[]
  /** False if it is not allowed, or cannot be done right now. */
  act: (action: WarotAction) => boolean
  arrange: (order: string[]) => void
  /** What is left of your time to put down your cards, in milliseconds, when it was running before the table was there. */
  left?: number | null
  /** Whether the game stands still while something covers the table. In a room the others do not wait for that. */
  waits: boolean
  /** On from the end of the game. In a tournament, from the end of every round: the board comes then, and not the head to head. */
  next: () => void
  isTournament?: true
  /** In a tournament: what everybody else is doing while you choose. Left out in a game for two, where that is in the view. */
  others?: Other[]
  /** Who is ready to go on from the head to head, by seat. Null while the game does not wait for that. */
  ready: boolean[] | null
  /** You are. */
  goOn: () => void
  /** Null where only the whole room can begin another one. */
  newGame: (() => void) | null
  /** For whoever only watches: what the one button they have says. It does `leave`, and `next` comes by itself once a round is over. */
  wayOut?: 'Back' | 'Leave'
  leave: () => void
}
