import type { TarokerAction } from '../../games/taroker/rules'
import type { RitualId } from '../../games/taroker/state'
import type { TarokerView } from '../../games/taroker/view'

/**
 * Where a table gets its game from: this device, or a room. The table does not know which. It draws what it is given,
 * and hands back what its player does.
 */
export interface TarokerSource {
  view: TarokerView
  /** How you keep your hand, as card keys and Tarot ids. */
  order: string[]
  /** Rituals you have just drawn and not turned over yet. */
  closed: RitualId[]
  /** The game begins now, so its first round is still to be dealt. */
  isNew: boolean
  /** What is left of your time, in milliseconds, when it was running before the table was there. */
  left: number | null
  /** False if it is not allowed, or cannot be done right now. */
  act: (action: TarokerAction) => boolean
  arrange: (order: string[]) => void
  turnOver: (ritual: RitualId) => void
  /** Your time is up. `wanted` is the hand you had picked, if it was one. */
  runOut: (wanted: TarokerAction | null) => void
  /** In a room: these places of your hand are raised. The others see which places, and nothing else. */
  raise?: (places: number[]) => void
  /** On from the end of a round or of the game. */
  next: () => void
  /** Null where only the whole room can begin another one. */
  newGame: (() => void) | null
  leave: () => void
}
