import type { Game } from '../../data'
import type { Seat } from '../../engine/turns'
import { ONLINE, type Moves } from '../../online/games'

/* The computer players of this device think here, beside everything that is drawn. See ahead.ts. */

export interface Question {
  id: number
  game: Game
  state: unknown
  seat: Seat
  memory: unknown
}
export interface Answer extends Moves {
  id: number
}
addEventListener('message', ({ data: { id, game, state, seat, memory } }: MessageEvent<Question>) =>
  postMessage({ id, ...ONLINE[game].moves(state, seat, memory, 0) } satisfies Answer),
)
