import { RANKS, type Rank } from '../../../engine/cards'
import { randomBelow } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { activeOf, changeActive, drawCards } from '../drawing'
import { noteRitual, type PickOf, type RitualId, type TarokerState } from '../state'
import type { RitualEffect } from './effect'

/** What several Rituals have in common. */

/** Asks its player to pick from a list. When there is not enough to pick from, nothing happens. */
export const ask = (state: TarokerState, seat: Seat, ritual: RitualId, of: PickOf, options: string[], [min, max]: [number, number] = [1, 1], from?: Seat): TarokerState =>
  options.length < Math.max(min, 1) ? state : { ...state, pending: { type: 'pick', ritual, seat, of, options, min, max, ...(from !== undefined && { from }) } }

export function oneOf<T>(list: readonly T[], seed: number): [T, number] {
  const [at, next] = randomBelow(list.length, seed)
  return [list[at], next]
}

/** Remembers the ranks that were picked, for everyone to see. */
export function setRanks(state: TarokerState, seat: Seat, ritual: RitualId, picks: string[]): TarokerState {
  const ranks = RANKS.filter((rank) => picks.includes(rank))
  return noteRitual(changeActive(state, seat, ritual, () => ({ ranks })), seat, ritual, 'chose', { ranks })
}
/** Asks for ranks once. An attached Tome keeps its first choice. Those that are gone for good cannot be picked again. */
export const asksRanks = (ritual: RitualId, count: number, ranks: readonly Rank[] = RANKS): Pick<RitualEffect, 'enters'> => ({
  enters: (state, seat) => (activeOf(state, seat, ritual)?.ranks ? state : ask(state, seat, ritual, 'ranks', ranks.filter((rank) => !state.players[seat].gone.ranks.includes(rank)), [count, count])),
})
/** Every round it gets another rank, by chance. */
export const randomRank = (ritual: RitualId): Pick<RitualEffect, 'enters'> => ({
  enters(state, seat) {
    const [rank, seed] = oneOf(RANKS, state.seed)
    return setRanks({ ...state, seed }, seat, ritual, [rank])
  },
})

/** Draws extra cards because of a Ritual. */
export function drawMore(state: TarokerState, seat: Seat, ritual: RitualId, count: number): TarokerState {
  const cards = Math.min(count, state.players[seat].draw.length)
  return cards > 0 ? drawCards(noteRitual(state, seat, ritual, 'gave', { cards }), seat, cards) : state
}
