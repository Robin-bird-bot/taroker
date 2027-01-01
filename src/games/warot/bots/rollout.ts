import { isJoker } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { isWinded, type Held } from '../cards'
import { numbers } from '../numbers'
import { warot, type WarotAction } from '../rules'
import { inPlay, type WarotState } from '../state'
import type { Guess } from './imagine'
import { threats, worthOf } from './position'
import { settled } from './trying'

/*
 * Going on from a position for a while with quick and simple moves on both sides, to see what comes of something that works
 * slowly: a fire, ice, one more lane.
 */

/** What a card is worth in play at a glance. A 2 and a Joker are more use than their numbers say. */
export function appealOf(state: WarotState, seat: Seat, held: Held): number {
  if (isJoker(held.card)) return 6.5
  const { attack, defense } = numbers(state.players, seat, held, null)!
  const now = (Math.min(16, attack) + Math.min(16, defense)) / 2
  // An Ace beats every face card, whatever its numbers are.
  return held.card.rank === 'A' ? Math.max(now, 10) : held.card.rank === '2' ? Math.max(now, 7) : now
}

/** Puts the cards down that look best, for everybody who still has to. Null if something went wrong. */
export function placed(state: WarotState): WarotState | null {
  let now = state
  while (now.phase === 'placing') {
    const [seat] = warot.waitingFor(now)
    const { hand, lanes } = now.players[seat]
    const [best] = hand.filter((held) => !isWinded(held)).sort((a, b) => appealOf(now, seat, b) - appealOf(now, seat, a))
    const result = best && warot.applyAction(now, { type: 'play', seat, card: best.key, lane: lanes.indexOf(null) })
    if (!result?.ok) return null
    now = result.state
  }
  return now
}

/** The quickest sensible move: an attack that is likely to win, or else another card in play, or from the deck. */
function quickMove({ state, known }: Guess): WarotAction {
  const seat = state.turn
  const me = state.players[seat]
  const best = threats(state, seat, known)
  const attack: WarotAction | null = best && { type: 'attack', seat, lane: best.lane, target: best.target }
  if (attack && best!.chance > 0.55) return attack
  const lane = me.lanes.indexOf(null)
  const [card] = lane < 0 ? [] : me.hand.filter((held) => !isWinded(held)).sort((a, b) => appealOf(state, seat, b) - appealOf(state, seat, a))
  if (card && (inPlay(me).length < 3 || !attack)) return { type: 'play', seat, card: card.key, lane }
  if (me.deck.length > 0) return { type: 'draw', seat }
  return attack ?? (card ? { type: 'play', seat, card: card.key, lane } : { type: 'pass', seat })
}

/** Plays on for so many turns, or until the round is over, and says what came of it. */
export function goesOn(guess: Guess, turns: number): Guess {
  let now = guess
  for (let i = 0; i < turns && now.state.phase === 'playing'; i++) {
    let result = warot.applyAction(now.state, quickMove(now))
    // Something stands in the way, like a card that has to attack.
    if (!result.ok) {
      const seat = now.state.turn
      const [any] = warot.viewFor(now.state, seat).actions.filter(({ type }) => ['attack', 'crack', 'draw', 'play', 'pass'].includes(type))
      if (!any) return now
      result = warot.applyAction(now.state, any)
      if (!result.ok) return now
    }
    now = settled(result.state, now.known, 1)
  }
  return now
}
export const worthAfter = (guess: Guess, seat: Seat, turns: number) => {
  const { state, known } = goesOn(guess, turns)
  return worthOf(state, seat, known)
}
