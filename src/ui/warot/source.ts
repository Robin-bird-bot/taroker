import type { WarotAction } from '../../games/warot/rules'
import type { WarotView } from '../../games/warot/view'

/**
 * Where a table gets its game from: this device, or a room. The table does not know which. It draws what it is given,
 * and hands back what its player does.
 */
export interface WarotSource {
  view: WarotView
  /** How you keep your hand, as card keys. Only how it is shown. */
  order: string[]
  /** False if it is not allowed, or cannot be done right now. */
  act: (action: WarotAction) => boolean
  arrange: (order: string[]) => void
  /** Whether the game stands still while something covers the table. In a room the others do not wait for that. */
  waits: boolean
  /** On from the end of a round or of the game. */
  next: () => void
  /** Null where only the whole room can begin another one. */
  newGame: (() => void) | null
  leave: () => void
}
