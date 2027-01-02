import type { OwnDeck } from '../decks'
import { typeOf } from '../rituals'
import type { TarokerState } from '../state'
import { nameOf, newClock, playGame, type Clock, type Who } from './play'

/* Matches: the same cards are played several times, and the players change places, so that luck cancels out. */

export interface Stats {
  name: string
  games: number
  wins: number
  /** Squares, for the margin of error. Counted for each set of games with the same cards. */
  sets: number
  sum: number
  squares: number
  rounds: number
  points: number
  roundWins: number
  /** How they play: what they did, in all. */
  did: Record<string, number>
  clock: Clock
}
export const noStats = (name: string): Stats => ({ name, games: 0, wins: 0, sets: 0, sum: 0, squares: 0, rounds: 0, points: 0, roundWins: 0, did: {}, clock: newClock() })
export function addStats(a: Stats | undefined, b: Stats): Stats {
  if (!a) return b
  const did = { ...a.did }
  for (const [what, count] of Object.entries(b.did)) did[what] = (did[what] ?? 0) + count
  return {
    name: a.name, games: a.games + b.games, wins: a.wins + b.wins, sets: a.sets + b.sets, sum: a.sum + b.sum, squares: a.squares + b.squares,
    rounds: a.rounds + b.rounds, points: a.points + b.points, roundWins: a.roundWins + b.roundWins, did,
    clock: { moves: a.clock.moves + b.clock.moves, total: a.clock.total + b.clock.total, most: Math.max(a.clock.most, b.clock.most) },
  }
}
/** Won games in percent, and how far off that may be (95%). */
export function share({ sets, sum, squares }: Stats): { percent: number; error: number } {
  const mean = sum / Math.max(1, sets)
  const spread = Math.sqrt(Math.max(0, squares / Math.max(1, sets) - mean * mean) / Math.max(1, sets - 1))
  return { percent: mean * 100, error: spread * 196 }
}

/** Plays the same cards once for every way to seat them, and adds up what each of them did. `decks`: what each of them brings, if they do. */
export function playSet(who: Who[], luck: number, decks?: readonly OwnDeck[]): Record<string, Stats> {
  const all: Record<string, Stats> = {}
  const own = who.map(() => 0)
  for (let turn = 0; turn < who.length; turn++) {
    const seats = who.map((_, seat) => (seat + turn) % who.length)
    const clocks = who.map(newClock)
    const did = who.map((): Record<string, number> => ({}))
    const tell = (seat: number, what: string, count = 1) => (did[seat][what] = (did[seat][what] ?? 0) + count)
    const points = who.map(() => 0)
    const roundWins = who.map(() => 0)
    let rounds = 0
    const end = playGame(seats.map((each) => who[each]), luck, undefined, clocks, (state, action) => {
      if (action.type === 'nextRound') return
      const { seat } = action
      if (action.type === 'tarot') {
        tell(seat, 'tarots')
        if (action.at !== undefined || (action.on && action.on.seat !== seat)) tell(seat, 'attacks')
      } else if (action.type === 'play') {
        tell(seat, 'plays')
        if (action.tarots) tell(seat, 'tarots', action.tarots.length)
      } else if (action.type === 'discard') {
        tell(seat, 'discards')
        tell(seat, 'thrown', action.cards.length)
      } else if (action.type === 'place') {
        tell(seat, 'rituals')
        if (typeOf(action.ritual) === 'sigil') tell(seat, 'sigils')
      } else if (action.type === 'throwAway') tell(seat, 'swapped')
      else if (action.type === 'power') tell(seat, 'powers')
      if (state.pending) tell(seat, 'asked')
    }, decks && seats.map((each) => decks[each]))
    forEachRound(end, (scores, winners) => {
      rounds++
      scores.forEach((score, seat) => (points[seat] += score))
      winners.forEach((seat) => roundWins[seat]++)
    })
    for (const entry of end.log) if (entry.type === 'play') tell(entry.seat, entry.hand.hand)
    seats.forEach((each, seat) => {
      const won = end.champions.includes(seat) ? 1 / end.champions.length : 0
      own[each] += won
      const name = nameOf(who[each])
      all[name] = addStats(all[name], { name, games: 1, wins: won, sets: 0, sum: 0, squares: 0, rounds, points: points[seat], roundWins: roundWins[seat], did: did[seat], clock: clocks[seat] })
    })
  }
  who.forEach((each, i) => {
    const mean = own[i] / who.length
    all[nameOf(each)] = addStats(all[nameOf(each)], { ...noStats(nameOf(each)), sets: 1, sum: mean, squares: mean * mean })
  })
  return all
}
/** The scores and winners of every round of a finished game. Scores are what the hands were worth when they were played, and all that Tarots did later. */
function forEachRound({ log, players }: TarokerState, tell: (scores: number[], winners: number[]) => void) {
  let scores = players.map(() => 0)
  for (const entry of log) {
    if (entry.type === 'round') scores = players.map(() => 0)
    else if (entry.type === 'play') scores[entry.seat] += entry.hand.total
    else if (entry.type === 'tarot' && entry.on) scores[entry.on.seat] += entry.on.change
    else if (entry.type === 'ritual' && entry.did === 'gave' && entry.points) scores[entry.seat] += entry.points
    else if (entry.type === 'sky' && entry.points && !entry.on) scores[entry.seat] += entry.did === 'took' ? -entry.points : entry.points
    else if (entry.type === 'roundEnd') tell(scores, entry.winners)
  }
}
