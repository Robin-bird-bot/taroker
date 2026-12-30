import type { Seat } from '../../engine/turns'
import { chooseMove } from './bots'
import { handsNow } from './bots/judge'
import { keyOf } from './cards'
import { costOf } from './playing'
import { canPlayMore, playAction, taroker, type TarokerAction } from './rules'
import type { TarokerState } from './state'
import type { TarokerView } from './view'

/*
 * The turn timer. Whoever counts the seconds, a table on a screen or later a server, asks here what happens when they
 * are over. There is always an answer, so a game never waits for somebody who has gone.
 */

/** The simplest answer to a question: as few of the options as may be picked, the first ones first. */
function answers(view: TarokerView, seat: Seat): TarokerAction[] {
  const { pending } = view
  switch (pending?.type) {
    case 'pick':
      return Array.from({ length: pending.max - pending.min + 1 }, (_, more) => ({ type: 'choose', seat, picks: pending.options.slice(0, pending.min + more) }))
    case 'rank':
      return view.hand.flatMap((card) => ('rank' in card ? [{ type: 'choose', seat, rank: card.rank } as const] : []))
    case 'cards':
      return [[], ...(pending.cards ?? []).map((card) => [keyOf(card)])].map((cards) => ({ type: 'choose', seat, cards }))
    case undefined:
      return []
  }
}

/** What to try, the best first. */
function* tries(view: TarokerView, seat: Seat, wanted: TarokerAction | null): Generator<TarokerAction> {
  if (view.pending) yield* answers(view, seat)
  // The altar is left as it is.
  else if (view.phase === 'rituals') yield { type: 'begin', seat }
  else {
    // What they have picked, if it makes a hand. If not, their best single card.
    if (wanted?.type === 'play') yield wanted
    // A free hand in the same turn is only an offer. One that has to be played is not.
    if (view.soFar.hands > 0 && canPlayMore(view) && costOf(view) === 0) yield { type: 'done', seat }
    const hands = handsNow(view)
    for (const { cards, hand } of [...hands.filter(({ cards: { length } }) => length === 1), ...hands]) yield playAction(seat, cards.map(({ card }) => card), hand)
  }
  yield chooseMove(view)
}

/** What a player does when their time is up. `wanted` is the hand they had picked, if any. Null when nobody is waiting for them. */
export function whenTimeIsUp(state: TarokerState, seat: Seat, wanted: TarokerAction | null = null): TarokerAction | null {
  if (state.phase === 'themes' || !taroker.waitingFor(state).includes(seat)) return null
  for (const action of tries(taroker.viewFor(state, seat), seat, wanted)) {
    if (taroker.applyAction(state, action).ok) return action
  }
  return null
}

/** What a player's time is running for: the altar, this step of their turn, or a question that comes at another time. */
export function timeFor({ you, players, round, tiebreak, phase, pending, turn, log }: Pick<TarokerView, 'you' | 'players' | 'round' | 'tiebreak' | 'phase' | 'pending' | 'turn' | 'log'>): string | null {
  const { isChoosing, played, handsLeft, discardsLeft } = players[you]
  const isMine = phase === 'playing' && turn === you
  if (pending ? pending.seat === you && !isMine : false) return `asked ${round} ${tiebreak} ${log.length}`
  if (phase === 'rituals' && !pending) return isChoosing ? `altar ${round} ${tiebreak}` : null
  return isMine && (!pending || pending.seat === you) ? `turn ${round} ${tiebreak} ${played.length} ${handsLeft} ${discardsLeft}` : null
}
