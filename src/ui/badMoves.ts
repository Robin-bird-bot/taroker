import type { Game } from '../data'
import { say, useOnline } from './online'
import type { BadMoves } from './table/BadMove'
import { hearMoves, lastMoves, report, useAskedMoves } from './table/testing'

/** The last moves of the computer players at this table, wherever it is: in a room only the server knows them. */
export function useBadMoves(game: Game): BadMoves {
  const isOnline = Boolean(useOnline()?.table)
  const asked = useAskedMoves()
  if (!isOnline) return { moves: lastMoves(), ask: () => {}, send: (id, words) => report(game, id, words) }
  return {
    moves: asked,
    ask: () => {
      hearMoves(null)
      say({ type: 'moves' })
    },
    send: (id, words) => void say({ type: 'badMove', id, words }),
  }
}
