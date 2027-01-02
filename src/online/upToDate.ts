import { newMemory } from '../games/taroker/bots/mind'
import type { Step, WarotState } from '../games/warot/state'
import type { TournamentState } from '../games/warot/tournament'
import type { Room } from './room'

/**
 * A room as it was stored, in the form it has now. A game can still be going on while a new version is put online.
 * - Until 30 December 2026 there was one time for the whole table, and in Warot taking a card and placing perks were two steps.
 * - The version of 30 December had somebody rest in a tournament, and counted no losses. Nobody could watch.
 * - Until 1 January 2027 Taroker's computer players remembered nothing. They go on as plain ones.
 */
export function upToDate(older: Room): Room {
  const stored = (older.watchers as unknown) ? older : { ...older, watchers: [] }
  const { play } = stored
  if (!play) return stored
  // Until 2 January 2027 whole positions were kept for whoever looked for bad moves.
  if ('kept' in play) delete play.kept
  let { state, movedAt, memories } = play
  if (memories.some((each) => each && each.memory === null)) memories = memories.map((each) => each && { memory: each.memory ?? newMemory(play.luck) })
  if (!Array.isArray(movedAt)) {
    movedAt = stored.seats.map(() => play.movedAt as unknown as number)
    if (stored.game === 'warot') state = withOneStep(state as WarotState)
  }
  if ('rests' in (state as object)) state = withLosses(state as TournamentState & { rests: unknown })
  return state === play.state && movedAt === play.movedAt && memories === play.memories ? stored : { ...stored, play: { ...play, state, movedAt, memories } }
}
/** Whoever rests in the round that is going on waits it out. How many rounds everybody had lost before is not known any more. */
function withLosses({ rests, ...state }: TournamentState & { rests: unknown }): TournamentState {
  const entrants = state.entrants.map((entrant) => {
    const { rested, ...rest } = entrant as typeof entrant & { rested: number }
    return { ...rest, losses: 0, faced: rested }
  })
  return { ...state, entrants }
}
function withOneStep(state: WarotState): WarotState {
  const together = (todo: Step[]) =>
    todo.flatMap((step, i): Step[] => {
      if (step.type === 'pick' && todo[i + 1]?.type === 'arrange') return []
      if (step.type !== 'arrange') return [step]
      const before = todo[i - 1]
      return [{ ...step, options: before?.type === 'pick' ? before.options : null }]
    })
  return { ...state, players: state.players.map((player) => ({ ...player, todo: together(player.todo) })) as WarotState['players'] }
}
