import { SUITS } from '../../../engine/cards'
import { randomBelow } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { note, withPlayer, type BurdenNote, type TarokerState } from '../state'
import type { Theme } from '../themes'
import { burdenOf, openEyes } from '.'

/* How Burdens come and go. */

const say = (state: TarokerState, seat: Seat, burden: Theme, did: BurdenNote['did'], what: Partial<BurdenNote> = {}): TarokerState =>
  note(state, { type: 'burden', round: state.round, seat, burden, did, ...what })

/** A Tarot promises its player a Burden. It comes when the round is over. */
export const owe = (state: TarokerState, seat: Seat, id: Theme, stacks: number): TarokerState =>
  withPlayer(state, seat, ({ owed }) => ({
    owed: owed.some((burden) => burden.id === id) ? owed.map((burden) => (burden.id === id ? { id, stacks: burden.stacks + stacks } : burden)) : [...owed, { id, stacks }],
  }))

/** Someone gets a Burden, or more of one they have. */
export function receive(state: TarokerState, seat: Seat, id: Theme, stacks: number): TarokerState {
  const old = burdenOf(state.players[seat].burdens, id)
  let { seed } = state
  let suit = old?.suit
  // It keeps the suit it began with for as long as it lasts.
  if (id === 'corrupted' && !suit) {
    let at: number
    ;[at, seed] = randomBelow(SUITS.length, seed)
    suit = SUITS[at]
  }
  const burden = { id, stacks: (old?.stacks ?? 0) + stacks, ...(suit && { suit }) }
  const next = withPlayer({ ...state, seed }, seat, ({ burdens }) => ({ burdens: old ? burdens.map((each) => (each === old ? burden : each)) : [...burdens, burden] }))
  return say(next, seat, id, 'got', { stacks, ...(suit && { suit }) })
}

/** Someone is rid of a Burden: it ran out, or something cured it. */
export function endBurden(state: TarokerState, seat: Seat, id: Theme, did: 'ended' | 'cured'): TarokerState {
  if (!burdenOf(state.players[seat].burdens, id)) return state
  const next = say(withPlayer(state, seat, ({ burdens }) => ({ burdens: burdens.filter((burden) => burden.id !== id) })), seat, id, did)
  return id === 'celestial' ? openEyes(next, seat) : next
}

/** Corrupted Temperance on one of their hands: they are rid of every Burden when the round is over. */
const cures = ({ players }: TarokerState, seat: Seat) => players[seat].played.some(({ tarots }) => tarots.some(({ tarot }) => tarot === 'corrupted-temperance'))

/** After a round: every Burden loses a stack, and then the new ones arrive for everyone together. Those keep all of theirs. */
export function turnOver(state: TarokerState): TarokerState {
  state.players.forEach(({ burdens }, seat) => {
    const isCured = cures(state, seat)
    for (const { id, stacks } of burdens) {
      state = isCured
        ? endBurden(state, seat, id, 'cured')
        : stacks === 1
          ? endBurden(state, seat, id, 'ended')
          : say(withPlayer(state, seat, (player) => ({ burdens: player.burdens.map((each) => (each.id === id ? { ...each, stacks: stacks - 1 } : each)) })), seat, id, 'faded')
    }
  })
  state.players.forEach(({ owed }, seat) => {
    for (const { id, stacks } of owed) state = receive(state, seat, id, stacks)
    state = withPlayer(state, seat, () => ({ owed: [] }))
  })
  return state
}
