import { nameOf } from '../../engine/people'
import { personAt } from '../table/people'
import type { DuelInfo } from './Duel'
import type { WarotScene } from './tableData'

/** The two head to head, over the table as it is meanwhile. */
export interface Meeting extends DuelInfo {
  view: WarotScene
}
/** Everything it shows is known already: cards left when the round began and now, and the rounds won. */
export function meetingOf(view: WarotScene): Meeting {
  const { you, players, had, wins, winner, phase } = view
  // Before a round, against somebody new. Otherwise a round has just ended.
  const isFirst = phase === 'between'
  const both = <T,>(of: (seat: number) => T): [T, T] => [of(you), of(1 - you)]
  return {
    view,
    isFirst,
    people: both(personAt),
    names: both((seat) => nameOf(personAt(seat))),
    from: both((seat) => (isFirst ? 0 : had[seat])),
    to: both((seat) => players[seat].cardsInDeck + players[seat].cardsInHand),
    was: both((seat) => wins[seat] - (!isFirst && seat === winner ? 1 : 0)),
    now: both((seat) => wins[seat]),
  }
}
