import { type Game } from '../data'
import type { RoundFacts } from '../engine/facts'
import type { Seat } from '../engine/turns'
import { roundFacts as tarokerFacts } from '../games/taroker/facts'
import type { TarokerState } from '../games/taroker/state'
import { roundFacts as warotFacts } from '../games/warot/facts'
import type { WarotState } from '../games/warot/state'
import { duelFacts, isOut, type TournamentState } from '../games/warot/tournament'
import { endAgainst, roundAgainst, type Played, type Who } from './played'

/*
 * Counts a game for one of its players while it goes on. A room does it for everybody at the table, and a device for whoever
 * plays alone. It looks at how things stand after every change, and can look as often as it likes: nothing is counted twice.
 */

export interface Tally {
  rounds: Played['rounds']
  /** The rounds that are in it, by name. */
  keys: string[]
  /** So many of them have been reported. */
  sent: number
  end?: Played['end']
}
export const NO_TALLY: Tally = { rounds: [], keys: [], sent: 0 }

type State = TarokerState | WarotState | TournamentState
const isTournament = (state: State): state is TournamentState => 'duels' in state
const isTaroker = (state: State): state is TarokerState => 'tiebreak' in state

const factsOf = (state: State, seat: Seat): RoundFacts | null => (isTournament(state) ? duelFacts(state, seat) : isTaroker(state) ? tarokerFacts(state, seat) : warotFacts(state, seat))
/** How the game has ended for somebody, and null while it goes on for them. In a tournament it is over for whoever is out. */
function endOf(state: State, seat: Seat): { won: boolean; others: Seat[] } | null {
  const others = (count: number) => Array.from({ length: count }, (_, each) => each).filter((each) => each !== seat)
  if (isTournament(state)) {
    return state.phase === 'over' || isOut(state, seat) ? { won: state.champion === seat, others: others(state.entrants.length) } : null
  }
  if (state.phase !== 'gameOver') return null
  return { won: isTaroker(state) ? state.champions.includes(seat) : state.champion === seat, others: others(state.players.length) }
}

/** Counts what is new. It stays the same object as long as there is nothing. */
export function tallied(tally: Tally, state: unknown, seat: Seat, who: Who): Tally {
  const now = state as State
  if (tally.end) return tally
  const facts = factsOf(now, seat)
  const isNew = facts !== null && !tally.keys.includes(facts.key)
  const end = endOf(now, seat)
  if (!isNew && !end) return tally
  const rounds = isNew ? [...tally.rounds, roundAgainst(facts, who)] : tally.rounds
  return {
    ...tally, rounds, keys: isNew ? [...tally.keys, facts.key] : tally.keys,
    ...(end && { end: endAgainst(end.won, end.others, who, rounds, isTournament(now)) }),
  }
}
/** What there is to report. Null if there is nothing new. `isLeft`: they did not stay until the end, so it is no finished game. */
export function toReport({ rounds, sent, end }: Tally, game: Game, day: number, isLeft = false): Played | null {
  const fresh = rounds.slice(sent)
  const ended = isLeft ? undefined : end
  return fresh.length > 0 || ended ? { game, rounds: fresh, day, ...(ended && { end: ended }) } : null
}
