import type { Step, WarotState } from '../games/warot/state'
import type { Room } from './room'

/**
 * A room as it was stored, in the form it has now. A game can still be going on while a new version is put online.
 * Until 30 December 2026 there was one time for the whole table, and in Warot taking a card and placing perks were two steps.
 */
export function upToDate(stored: Room): Room {
  const { play } = stored
  if (!play || Array.isArray(play.movedAt)) return stored
  const state = stored.game === 'warot' ? withOneStep(play.state as WarotState) : play.state
  return { ...stored, play: { ...play, state, movedAt: stored.seats.map(() => play.movedAt as unknown as number) } }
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
