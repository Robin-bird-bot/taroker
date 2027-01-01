import { isHidden, mark } from './cards'
import { changedBy, perksOf } from './numbers'
import { PERKS } from './perks'
import { first, withLane, type Lane, type Task, type WarotState } from './state'
import type { Seat } from '../../engine/turns'

/** A card was put in play in this lane: whatever its perks do at that moment, to itself and then to others. */
export function arrive(state: WarotState, seat: Seat, lane: Lane, isOpening = false): WarotState {
  const player = state.players[seat]
  const held = player.lanes[lane]!
  const changed = changedBy(player, held, 'enters')
  // In tall grass it stays hidden, whatever happens to it.
  const next = withLane(state, seat, lane, player.ground === 'grassy' && !isHidden(changed) ? mark(changed, { hidden: true, grass: true }) : changed)
  // Opening cards wait until both sides have put down all of theirs.
  return isOpening ? next : first(next, ...arrivals(next, seat, lane))
}
export function arrivals(state: WarotState, seat: Seat, lane: Lane): Task[] {
  const player = state.players[seat]
  const held = player.lanes[lane]!
  return perksOf(player, held).flatMap((perk): Task[] => {
    const { arrives } = PERKS[perk.id]
    return arrives ? [{ do: arrives, seat, key: held.key, perk }] : []
  })
}
