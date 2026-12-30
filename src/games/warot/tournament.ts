import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { randomBelow, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { LogEntry } from './log'
import { pairKey, pairUp, type Pair, type Pairs } from './pairs'
import { firstTarots, newTarot } from './picks'
import { betweenRounds, busyBetween, cardsLeft, deal } from './rounds'
import { newPlayer, warot, type WarotAction } from './rules'
import type { Offer, Player, TarotId, WarotState } from './state'
import type { WarotView } from './view'

/*
 * A tournament of Warot, for three or four players. Every round is an ordinary round between two of them, played by the
 * ordinary rules. Here is only what lies around it: who meets whom, what everybody takes along from one opponent to the
 * next, and what the board says. The rules are in docs/rules/WAROT.md, "Tournament".
 */

export const FEWEST = 3
export const MOST = 4

export interface Entrant {
  /** What is theirs, as long as they are not in a round. During one it is in there. */
  player: Player
  /** The Tarots to pick one from before the first round. Null once that is done. */
  options: Offer[] | null
  /** Rounds won. */
  wins: number
  /** They lost the last round they played. */
  lost: boolean
  rested: number
}
/** Two of them against each other, for one round. */
export interface Duel {
  /** Who is player 0 and who is player 1 in `game`. */
  seats: Pair
  game: WarotState
  /** Who has come on from the head to head. The round begins once both have. */
  ready: boolean[]
  /** How it ended, and who of the two is still looking at that. Null before. `game` has gone on to what comes after a round. */
  end: { game: WarotState; looking: boolean[] } | null
}
export interface TournamentState {
  seed: Seed
  /** tarots: everyone picks their first one. */
  phase: 'tarots' | 'rounds' | 'over'
  /** 0 before the first. */
  round: number
  entrants: Entrant[]
  duels: Duel[]
  rests: Seat | null
  /** How often two of them have met. */
  met: Record<string, number>
  /** Who won. Null while it goes on, and if it was a draw. */
  champion: Seat | null
}

/** The same moves as in an ordinary game, by the seat in the tournament. `meet`: on from the head to head. */
export type TournamentAction = Exclude<WarotAction, { type: 'nextRound' }> | { type: 'meet'; seat: Seat } | { type: 'nextRound'; seat: Seat }

export function createTournament(names: string[], seed: Seed): TournamentState {
  const entrants = names.map((name, seat): Entrant => {
    let player: Player
    let options: Offer[]
    ;[player, seed] = newPlayer(name, seat, seed)
    ;[options, seed] = firstTarots(player, seed)
    return { player, options, wins: 0, lost: false, rested: 0 }
  })
  return { seed, phase: 'tarots', round: 0, entrants, duels: [], rests: null, met: {}, champion: null }
}

/** The round somebody is in, and which of the two they are. */
export function duelOf({ duels }: TournamentState, seat: Seat): { duel: Duel; at: number; me: 0 | 1 } | null {
  const at = duels.findIndex(({ seats }) => seats.includes(seat))
  return at < 0 ? null : { duel: duels[at], at, me: duels[at].seats[0] === seat ? 0 : 1 }
}
function playerOf(state: TournamentState, seat: Seat): Player {
  const mine = duelOf(state, seat)
  return mine ? mine.duel.game.players[mine.me] : state.entrants[seat].player
}
const hasBegun = ({ ready }: Duel) => ready.every(Boolean)

/** Who of the two still has something to do before the next round can come. */
function busyIn({ game, ready, end }: Duel): Seat[] {
  if (!ready.every(Boolean)) return [0, 1].filter((me) => !ready[me])
  if (!end) return warot.waitingFor(game)
  const busy = busyBetween(game)
  return [0, 1].filter((me) => end.looking[me] || busy.includes(me))
}

function waitingFor(state: TournamentState): Seat[] {
  if (state.phase === 'over') return []
  if (state.phase === 'tarots') return state.entrants.flatMap(({ options }, seat) => (options ? [seat] : []))
  return state.duels.flatMap((duel) => busyIn(duel).map((me) => duel.seats[me])).sort((a, b) => a - b)
}

/** Everyone who still has cards meets somebody, or rests. */
function nextRound(state: TournamentState): TournamentState {
  const { duels, rests: rested, met } = state
  let { seed } = state
  const round = state.round + 1
  const entrants = state.entrants.map((entrant, seat) => ({ ...entrant, player: { ...playerOf(state, seat), todo: [] } }))
  const alive = entrants.flatMap(({ player }, seat) => (cardsLeft(player) > 0 ? [seat] : []))
  const { pairs, rests }: Pairs = pairUp(alive, { met, rested: entrants.map(({ rested }) => rested), last: { pairs: duels.map(({ seats }) => seats), rests: rested } })
  const next = pairs.map((seats, i): Duel => {
    let coin: number
    let own: Seed
    ;[coin, seed] = randomBelow(2, seed)
    ;[own, seed] = randomBelow(2 ** 31, seed)
    // Whoever lost their last round picks who goes first. If both did, or neither, it is the coin.
    const picks = seats.filter((seat) => entrants[seat].lost)
    const players = seats.map((seat): Player => ({ ...entrants[seat].player, todo: picks.length === 1 && picks[0] === seat ? [{ type: 'first' }] : [] }))
    const game: WarotState = {
      seed: own, players, round: state.round, phase: 'between', opening: [0, 0], turn: coin, turns: 0,
      // No two perks may have the same key, and these two may meet the other two later.
      made: (round * MOST + i) * 1000,
      pending: null, tasks: [], quiet: 0, winner: null, champion: null, had: [0, 0], wins: seats.map((seat) => entrants[seat].wins), inTournament: true, log: [],
    }
    return { seats, game, ready: [false, false], end: null }
  })
  return {
    ...state, seed, phase: 'rounds', round, duels: next, rests,
    entrants: entrants.map((entrant, seat) => (seat === rests ? { ...entrant, rested: entrant.rested + 1 } : entrant)),
    met: pairs.map(pairKey).reduce((sum, key) => ({ ...sum, [key]: (sum[key] ?? 0) + 1 }), met),
  }
}

/** A round has just ended. The tournament may be over with it. */
function roundOver(state: TournamentState, at: number): TournamentState {
  const { seats, game } = state.duels[at]
  const last = game.log.findLast((entry) => entry.type === 'roundEnd')
  const isAgreed = last?.type === 'roundEnd' && last.draw === 'asked'
  const entrants = state.entrants.map((entrant, seat): Entrant => {
    const me = seats.indexOf(seat)
    // A round nobody won was lost by both, unless they agreed on that.
    return me < 0 ? entrant : { ...entrant, wins: entrant.wins + (game.winner === me ? 1 : 0), lost: game.winner !== me && !isAgreed }
  })
  const alive = entrants.flatMap((_, seat) => (cardsLeft(playerOf(state, seat)) > 0 ? [seat] : []))
  const isOver = alive.length < 2
  const champion = isOver ? (alive[0] ?? null) : null
  // If it was won by somebody who only looked on, this was an ordinary round for these two.
  const isFinal = isOver && (champion === null || seats.includes(champion))
  const end: WarotState = isFinal ? { ...game, phase: 'gameOver', champion: champion === null ? null : seats.indexOf(champion) } : game
  const duel: Duel = { ...state.duels[at], game: isOver ? game : betweenRounds(game), end: { game: end, looking: [true, true] } }
  return { ...state, phase: isOver ? 'over' : state.phase, entrants, champion, duels: state.duels.with(at, duel) }
}

/** What somebody does in the round they are in. */
function inDuel(duel: Duel, me: 0 | 1, action: TournamentAction): Outcome<Duel> {
  const { game, ready, end } = duel
  if (!hasBegun(duel)) {
    if (action.type !== 'meet' || ready[me]) return refused('Not everyone is ready.')
    const now = { ...duel, ready: ready.with(me, true) }
    return allowed(hasBegun(now) && busyBetween(game).length === 0 ? { ...now, game: deal(game) } : now)
  }
  if (action.type === 'meet') return refused('You have met already.')
  if (end?.looking[me]) return action.type === 'nextRound' ? allowed({ ...duel, end: { ...end, looking: end.looking.with(me, false) } }) : refused('The round is over.')
  if (action.type === 'nextRound') return refused('The round is not over.')
  const result = warot.applyAction(game, { ...action, seat: me })
  return result.ok ? allowed({ ...duel, game: result.state }) : result
}

function applyAction(state: TournamentState, action: TournamentAction): Outcome<TournamentState> {
  const { seat } = action
  if (state.phase === 'over') return refused('The tournament is over.')
  if (state.phase === 'tarots') {
    const { options, player } = state.entrants[seat]
    if (action.type !== 'pick' || !options) return refused('Not everyone has a Tarot yet.')
    const offer = options[action.option]
    if (!offer || !('tarot' in offer)) return refused('Pick one of the cards.')
    const next = { ...state, entrants: state.entrants.with(seat, { ...state.entrants[seat], options: null, player: { ...player, tarots: [newTarot(offer.tarot)] } }) }
    return allowed(waitingFor(next).length > 0 ? next : nextRound(next))
  }
  const mine = duelOf(state, seat)
  if (!mine) return refused('You are not in this round.')
  const result = inDuel(mine.duel, mine.me, action)
  if (!result.ok) return result
  let next: TournamentState = { ...state, duels: state.duels.with(mine.at, result.state) }
  if (result.state.game.phase === 'roundEnd') next = roundOver(next, mine.at)
  return allowed(next.phase === 'rounds' && waitingFor(next).length === 0 ? nextRound(next) : next)
}

// ---------- What somebody sees ----------

/** One line of the board. It is all that anybody learns about a round they are not in. */
export interface BoardRow {
  wins: number
  cards: number
  tarots: TarotId[]
  /** Their round is not over yet, or they still have something to do after it. */
  isBusy: boolean
}
export interface TournamentView {
  you: Seat
  phase: 'tournament' | 'gameOver'
  round: number
  /**
   * What you are doing: picking your first Tarot, standing head to head with somebody, playing a round with everything
   * that comes after it, or waiting for the others.
   */
  stage: 'tarot' | 'meeting' | 'round' | 'waiting' | 'over'
  rows: BoardRow[]
  pairs: Pair[]
  rests: Seat | null
  champion: Seat | null
  /** Your first Tarots to pick from. */
  options: Offer[] | null
  /** Who are the two players of `duel`, by seat. */
  seats: Pair | null
  /** Who of those two is ready to begin. Null when nobody is asked. */
  ready: boolean[] | null
  /** Your own round, as in a game for two. Its log is in `log`. */
  duel: Omit<WarotView, 'log'> | null
  log: LogEntry[]
}

export function viewFor(state: TournamentState, you: Seat): TournamentView {
  const { phase, round, entrants, duels, rests, champion } = state
  const busy = waitingFor(state)
  const inProgress = duels.flatMap((duel) => (duel.end ? [] : duel.seats))
  const mine = duelOf(state, you)
  const isLooking = mine?.duel.end?.looking[mine.me] === true
  const isMeeting = mine !== null && !hasBegun(mine.duel)
  const isDone = !mine || (mine.duel.end !== null && !isLooking && mine.duel.game.players[mine.me].todo.length === 0)
  const stage = phase === 'over' ? 'over' : phase === 'tarots' ? (entrants[you].options ? 'tarot' : 'waiting') : isMeeting ? 'meeting' : isDone ? 'waiting' : 'round'
  // How the last round ended can still be looked at when everything is over.
  const game = isLooking ? mine.duel.end!.game : stage === 'meeting' || stage === 'round' ? mine!.duel.game : null
  const { log, ...duel } = game ? warot.viewFor(game, mine!.me) : { log: [] }
  return {
    you,
    phase: phase === 'over' ? 'gameOver' : 'tournament',
    round,
    stage,
    rows: entrants.map(({ wins }, seat) => {
      const player = playerOf(state, seat)
      return { wins, cards: cardsLeft(player), tarots: player.tarots.map(({ id }) => id), isBusy: phase !== 'over' && (inProgress.includes(seat) || busy.includes(seat)) }
    }),
    pairs: duels.map(({ seats }) => seats),
    rests,
    champion,
    options: entrants[you].options,
    seats: game ? mine!.duel.seats : null,
    ready: isMeeting ? mine.duel.ready : null,
    duel: game ? (duel as Omit<WarotView, 'log'>) : null,
    log,
  }
}

export const tournament: GameRules<TournamentState, TournamentAction, TournamentView> = { applyAction, waitingFor, viewFor }
