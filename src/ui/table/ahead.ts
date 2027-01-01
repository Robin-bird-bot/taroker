import type { Game } from '../../data'
import type { Seat } from '../../engine/turns'
import { ONLINE, type Moves } from '../../online/games'
import type { Answer, Question } from './ahead.worker'

/*
 * The computer players of this device begin to think when their time begins, in a worker, so that nothing on the screen
 * stutters, on a slow phone either. When their time is up, the move is there. If it is not, or there are no workers, they
 * think it up at that moment. Nobody can tell how long it really took.
 */

interface Thought {
  id: number
  /** What they went by, and what they knew. If that is different now, the thought is of no use any more. */
  about: string
  moves: Moves | null
}
const thoughts = new Map<string, Thought>()
let count = 0
/** Null when this device has none. */
let worker: Worker | null | undefined

function hire(): Worker | null {
  if (typeof Worker === 'undefined') return null
  try {
    const one = new Worker(new URL('./ahead.worker.ts', import.meta.url), { type: 'module' })
    one.onmessage = ({ data: { id, ...moves } }: MessageEvent<Answer>) => {
      for (const thought of thoughts.values()) if (thought.id === id) thought.moves = moves
    }
    one.onerror = () => {
      one.terminate()
      worker = null
    }
    return one
  } catch {
    return null
  }
}
const wholeOf = (game: Game, state: unknown, seat: Seat, memory: unknown) => JSON.stringify([ONLINE[game].sees(state, seat), memory])

/** Somebody has a move to make soon. `table`: two games on one device never mix up their players. */
export function thinkAhead(table: string, game: Game, state: unknown, seat: Seat, memory: unknown) {
  worker ??= worker === undefined ? hire() : null
  if (!worker) return
  const key = `${table} ${seat}`
  const about = wholeOf(game, state, seat, memory)
  if (thoughts.get(key)?.about === about) return
  const id = ++count
  thoughts.set(key, { id, about, moves: null })
  worker.postMessage({ id, game, state, seat, memory } satisfies Question)
}
/** Their time is up: what they have thought up, or what comes to their mind now. */
export function thoughtUp<Memory>(table: string, game: Game, state: unknown, seat: Seat, memory: Memory): Moves<Memory> {
  const key = `${table} ${seat}`
  const thought = thoughts.get(key)
  thoughts.delete(key)
  return thought?.moves && thought.about === wholeOf(game, state, seat, memory) ? (thought.moves as Moves<Memory>) : ONLINE[game].moves(state, seat, memory, 0)
}
