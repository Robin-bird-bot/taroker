import { random } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { goodsOf, withGoods } from '../goods'
import { createGame } from '../rules'
import { deal } from '../rounds'
import { STANDARD, type WarotSettings } from '../settings'
import type { Goods, WarotState } from '../state'
import { playOn } from './play'

/** Somewhere in a usual game: two players with the cards, Tarots, perks and spells they have by then. */
export interface Situation {
  seed: number
  /** Just before the cards of a round are dealt. */
  state: WarotState
}
/** Situations come from rounds like these, and the later ones are not as common. */
const ROUNDS = [1, 2, 2, 3, 3, 4, 4, 5, 6, 7]

const roundFor = (seed: number) => ROUNDS[Math.floor(random(seed)[0] * ROUNDS.length)]
const seedFor = (i: number) => i * 15_485_863 + 77

/** The i-th situation is always the same one. Null if that game was over sooner. */
export function situation(i: number, settings: WarotSettings = STANDARD): Situation | null {
  const seed = seedFor(i)
  const isThere = (state: WarotState) => state.round >= roundFor(seed) && (state.phase === 'arming' || state.phase === 'placing')
  const dealt = playOn(createGame(['A', 'B'], seed, settings), seed, 1, isThere)
  return isThere(dealt) ? { seed, state: undealt(dealt) } : null
}
/** The same at the beginning of an auction: everybody looks at the lots. */
export function auctionDay(i: number, settings: WarotSettings = STANDARD): Situation | null {
  const seed = seedFor(i)
  const isThere = (state: WarotState) => state.round >= roundFor(seed) && state.auction?.stage === 'viewing' && state.players.every(({ todo }) => todo[0]?.type === 'auction')
  const state = playOn(createGame(['A', 'B'], seed, settings), seed, 1, isThere)
  return isThere(state) ? { seed, state: { ...state, log: [] } } : null
}
/** Takes the cards back that were just dealt. */
function undealt(state: WarotState): WarotState {
  // A banner has one round less to hang as soon as cards are dealt.
  const before = [0, 1].reduce((now, seat) => withGoods(now, seat, { banners: goodsOf(now.players[seat]).banners.map(({ id, rounds }) => ({ id, rounds: rounds + 1 })) }), state)
  const players = before.players.map((player) => ({
    ...player, deck: [...player.hand, ...player.deck], hand: [], slots: undefined, chosen: undefined, plans: undefined, ground: undefined, asleep: undefined,
    lanes: player.lanes.map(() => null), tower: null,
  }))
  return { ...state, players, round: state.round - 1, phase: 'between', log: [] }
}

/** Only what is being measured should make the difference, so nobody has War items, spoils or gems of their own. */
const PLAIN: Partial<Goods> = { items: [], spoils: [], gems: [], owed: [], draws: 0 }
const NO_AUCTIONS: Partial<WarotSettings> = { auc: 0 }
export function plainStart({ state }: Situation): WarotState {
  const quiet = [0, 1].reduce((now, seat) => withGoods(now, seat, { ...PLAIN, banners: goodsOf(now.players[seat]).banners }), state)
  return { ...quiet, settings: { ...STANDARD, ...state.settings, ...NO_AUCTIONS } }
}
/** Deals the round, with these spells in the slots of one player, whatever would have been there. */
export function dealt(state: WarotState, seat: Seat, slots?: (string | null)[]): WarotState {
  const next = deal(state, true)
  return slots ? { ...next, players: next.players.map((player, at) => (at === seat ? { ...player, slots } : player)) } : next
}
