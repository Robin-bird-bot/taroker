import { SUITS } from '../../../engine/cards'
import { randomBelow } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { constellation } from '../constellations'
import { worksFor } from '../drawing'
import { having, RITUALS, worksOf } from '../rituals'
import { note, withPlayer, type Burden, type BurdenNote, type RitualId, type TarokerState } from '../state'
import { THEMES, type Theme } from '../themes'
import { burdenOf, healAll, openEyes } from '.'

/* How Burdens come and go. */

const say = (state: TarokerState, seat: Seat, burden: Theme, did: BurdenNote['did'], what: Partial<BurdenNote> = {}): TarokerState =>
  note(state, { type: 'burden', round: state.round, seat, burden, did, ...what })

/** A Tarot promises its player a Burden. It comes when the round is over. */
export const owe = (state: TarokerState, seat: Seat, id: Theme, stacks: number): TarokerState =>
  withPlayer(state, seat, ({ owed }) => ({
    owed: owed.some((burden) => burden.id === id) ? owed.map((burden) => (burden.id === id ? { id, stacks: burden.stacks + stacks } : burden)) : [...owed, { id, stacks }],
  }))

/** Someone gets a Burden, or more of one they have, unless a Sigil keeps it away. */
export function receive(state: TarokerState, seat: Seat, id: Theme, stacks: number, by?: RitualId): TarokerState {
  const guard = worksFor(state, seat).find((work) => RITUALS[work.id].blocks === id)
  if (guard) return say(state, seat, id, 'blocked', { by: guard.id })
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
  return say(next, seat, id, 'got', { stacks, ...(suit && { suit }), ...(by !== undefined && { by }) })
}
/** The price of a themed Tarot. It waits for the end of the round, unless a Ritual makes it come at once. */
export function charge(state: TarokerState, seat: Seat, id: Theme, stacks: number): TarokerState {
  const [quick] = having(worksFor(state, seat), 'mends')
  return quick ? receive(state, seat, id, stacks, quick.id) : owe(state, seat, id, stacks)
}

/** Someone is rid of a Burden: it ran out, or something cured it. `paid` has to follow. */
function end(state: TarokerState, seat: Seat, { id, stacks, suit }: Burden, did: 'ended' | 'cured', by?: RitualId): TarokerState {
  const next = withPlayer(state, seat, ({ burdens }) => ({ burdens: burdens.filter((burden) => burden.id !== id) }))
  return say(id === 'celestial' ? openEyes(next, seat) : next, seat, id, did, { stacks, ...(suit && { suit }), ...(by !== undefined && { by }) })
}
/**
 * Whoever waits for Burdens to end is told how many did. Everything that was chosen for a round came into play at the
 * same moment, so this also counts for someone whose Rituals start to work after those of the player who was cured.
 */
function paid(state: TarokerState, count: number): TarokerState {
  if (count === 0 || constellation(state.constellation).noRituals) return state
  for (const seat of state.inRound) {
    const chosen = state.players[seat].active.map(({ waits: _, ...each }) => each)
    for (const { id } of having(worksOf(chosen), 'burdensEnded')) state = RITUALS[id].burdensEnded!(state, seat, count)
  }
  return state
}
/** A Ritual takes away these Burdens, or all of them, and heals the cards of whoever had them. */
export function cure(state: TarokerState, seat: Seat, by: RitualId, which: readonly Theme[] = THEMES): TarokerState {
  const cured = state.players[seat].burdens.filter(({ id }) => which.includes(id))
  if (cured.length === 0) return state
  const free = cured.reduce((next, burden) => end(next, seat, burden, 'cured', by), state)
  return paid(healAll(free, seat, cured.map(({ id }) => id)), cured.length)
}

/** Corrupted Temperance on one of their hands: they are rid of every Burden when the round is over. */
const hasTemperance = ({ players }: TarokerState, seat: Seat) => players[seat].played.some(({ tarots }) => tarots.some(({ tarot }) => tarot === 'corrupted-temperance'))

/** After a round: every Burden loses a stack, and then the new ones arrive for everyone together. Those keep all of theirs. */
export function turnOver(state: TarokerState): TarokerState {
  let ended = 0
  state.players.forEach(({ burdens }, seat) => {
    const [mender] = having(worksFor(state, seat), 'mends')
    const isCured = mender !== undefined || hasTemperance(state, seat)
    for (const burden of burdens) {
      const { id, stacks } = burden
      if (isCured || stacks === 1) {
        state = end(state, seat, burden, isCured ? 'cured' : 'ended', mender?.id)
        ended++
      } else state = say(withPlayer(state, seat, (player) => ({ burdens: player.burdens.map((each) => (each.id === id ? { ...each, stacks: stacks - 1 } : each)) })), seat, id, 'faded')
    }
  })
  state = paid(state, ended)
  state.players.forEach(({ owed }, seat) => {
    for (const { id, stacks } of owed) state = receive(state, seat, id, stacks)
    state = withPlayer(state, seat, () => ({ owed: [] }))
  })
  return state
}
