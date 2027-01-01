import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { randomBelow, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { LogEntry } from './log'
import { pairKey, pairUp, type Pair, type Pairs } from './pairs'
import { firstTarots, newTarot } from './picks'
import { newReaper } from './reaper'
import { betweenRounds, busyBetween, cardsLeft, deal } from './rounds'
import { newPlayer, warot, type WarotAction } from './rules'
import { NORMAL, settingsOf, startsWithTarot, type WarotSettings } from './settings'
import { withPlayer, type Doing, type Offer, type OwnedTarot, type Player, type WarotState } from './state'
import type { WarotView } from './view'

/*
 * A tournament of Warot, for three to eight players. Every round is an ordinary round between two of them, played by the
 * ordinary rules. Here is only what lies around it: who meets whom, what everybody takes along from one opponent to the
 * next, and what the board says. The rules are in docs/rules/WAROT.md, "Tournament".
 *
 * With an odd number of players the Reaper plays the one who is left over. He is no player of the tournament: he has no
 * entry in `entrants`, only a seat number behind the last of them, for as long as his round lasts.
 */

export const FEWEST = 3
export const MOST = 8
/** More rounds than there can ever be at the same time. */
const AT_ONCE = 4

export interface Entrant {
  /** What is theirs, as long as they are not in a round. During one it is in there. */
  player: Player
  /** The Tarots to pick one from before the first round. Null once that is done. */
  options: Offer[] | null
  /** Rounds won and lost. One that nobody won counts for neither. */
  wins: number
  losses: number
  /** They lost the last round they played, or nobody won it. */
  lost: boolean
  /** How often they have faced the Reaper. */
  faced: number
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
  /** What was chosen before it began. Use `settingsOf`. */
  settings?: WarotSettings
  /** tarots: everyone picks their first one. */
  phase: 'tarots' | 'rounds' | 'over'
  /** 0 before the first. */
  round: number
  entrants: Entrant[]
  duels: Duel[]
  /** How often two of them have met. */
  met: Record<string, number>
  /** Who won. Null while it goes on, and if it was a draw. */
  champion: Seat | null
}

/** The same moves as in an ordinary game, by the seat in the tournament. `meet`: on from the head to head. */
export type TournamentAction = Exclude<WarotAction, { type: 'nextRound' }> | { type: 'meet'; seat: Seat } | { type: 'nextRound'; seat: Seat }

export function createTournament(names: string[], seed: Seed, settings = NORMAL): TournamentState {
  const entrants = names.map((name, seat): Entrant => {
    let player: Player
    let options: Offer[] | null = null
    ;[player, seed] = newPlayer(name, seat, seed, settings)
    if (startsWithTarot(settings)) [options, seed] = firstTarots(settings, player, seed)
    return { player, options, wins: 0, losses: 0, lost: false, faced: 0 }
  })
  const state: TournamentState = { seed, settings, phase: 'tarots', round: 0, entrants, duels: [], met: {}, champion: null }
  return waitingFor(state).length > 0 ? state : nextRound(state)
}

/** The seat of the Reaper, whenever he is there. */
export const reaperSeat = ({ entrants }: Pick<TournamentState, 'entrants'>): Seat => entrants.length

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

/** Everyone who still has cards meets somebody. */
function nextRound(state: TournamentState): TournamentState {
  const { duels, met } = state
  const reaper = reaperSeat(state)
  let { seed } = state
  const round = state.round + 1
  const entrants = state.entrants.map((entrant, seat) => ({ ...entrant, player: { ...playerOf(state, seat), todo: [] } }))
  const alive = entrants.flatMap(({ player }, seat) => (cardsLeft(player) > 0 ? [seat] : []))
  const last = duels.map(({ seats }) => seats)
  const { pairs, odd }: Pairs = pairUp(alive, {
    met, faced: entrants.map(({ faced }) => faced),
    last: { pairs: last.filter(([, two]) => two !== reaper), odd: last.find(([, two]) => two === reaper)?.[0] ?? null },
  })
  const all: Pair[] = odd === null ? pairs : [...pairs, [odd, reaper]]
  const next = all.map((seats, i): Duel => {
    let coin: number
    let own: Seed
    let guest: Player | null = null
    if (seats[1] === reaper) [guest, seed] = newReaper(entrants[seats[0]].player, reaper, seed, settingsOf(state))
    ;[coin, seed] = randomBelow(2, seed)
    ;[own, seed] = randomBelow(2 ** 31, seed)
    // Whoever lost their last round picks who goes first. If both did, or neither, it is the coin.
    const picks = seats.filter((seat) => entrants[seat]?.lost)
    const players = seats.map((seat): Player => ({ ...(guest && seat === reaper ? guest : entrants[seat].player), todo: picks.length === 1 && picks[0] === seat ? [{ type: 'first' }] : [] }))
    const game: WarotState = {
      seed: own, settings: state.settings, players, round: state.round, phase: 'between', opening: [0, 0], turn: coin, turns: 0,
      // No two perks may have the same key, and these two may meet the other two later.
      made: roundId(round, i) * 1000,
      pending: null, tasks: [], quiet: 0, winner: null, champion: null, had: [0, 0], wins: seats.map((seat) => entrants[seat]?.wins ?? 0), inTournament: true, log: [],
    }
    // He is always ready.
    return { seats, game, ready: seats.map((seat) => seat === reaper), end: null }
  })
  return {
    ...state, seed, phase: 'rounds', round, duels: next,
    entrants: entrants.map((entrant, seat) => (seat === odd ? { ...entrant, faced: entrant.faced + 1 } : entrant)),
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
    if (me < 0) return entrant
    const { winner } = game
    // For who goes first next, a round nobody won was lost by both, unless they agreed on that.
    return { ...entrant, wins: entrant.wins + (winner === me ? 1 : 0), losses: entrant.losses + (winner === 1 - me ? 1 : 0), lost: winner !== me && !isAgreed }
  })
  const alive = entrants.flatMap((_, seat) => (cardsLeft(playerOf(state, seat)) > 0 ? [seat] : []))
  // The last one with cards may still be fighting the Reaper, and that round counts as well.
  const isOver = alive.length < 2 && state.duels.every(({ end }, i) => end !== null || i === at)
  const champion = isOver ? (alive[0] ?? null) : null
  // If it was won by somebody who only looked on, this was an ordinary round for these two.
  const isFinal = isOver && (champion === null || seats.includes(champion))
  const end: WarotState = isFinal ? { ...game, phase: 'gameOver', champion: champion === null ? null : seats.indexOf(champion) } : game
  // The Reaper has nothing to look at and nothing to pick.
  const isHe = seats.map((seat) => seat === reaperSeat(state))
  const after = isOver ? game : betweenRounds(game)
  const duel: Duel = { ...state.duels[at], game: isHe[1] ? withPlayer(after, 1, { todo: [] }) : after, end: { game: end, looking: isHe.map((he) => !he) } }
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
  losses: number
  cards: number
  /** With the perks on them. What somebody chooses after a round is only here once the next one is known. */
  tarots: OwnedTarot[]
  /** Choosing: their round is over, and they still have something to do after it. */
  doing: Doing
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
  /** By seat. One behind the last of `rows` is the Reaper. */
  pairs: Pair[]
  champion: Seat | null
  /** Your first Tarots to pick from. */
  options: Offer[] | null
  /** Who are the two players of `duel`, by seat. */
  seats: Pair | null
  /** Who of those two is ready to begin. Null when nobody is asked. */
  ready: boolean[] | null
  /** Your own round, as in a game for two, or the one you look into, with `watching`. Its log is in `log`. */
  duel: Omit<WarotView, 'log'> | null
  log: LogEntry[]
}

const NOTHING_YET = { tarots: [] }

/** What the round of a pair is called for whoever wants to watch it: another one each time. */
export const roundId = (round: number, at: number) => round * AT_ONCE + at
/** The round with this name, if somebody may look into it: it is not their own, and they have nothing to do themselves. */
export function watchedBy(state: TournamentState, you: Seat, id: number | null): Duel | null {
  const duel = state.duels.find((_, at) => roundId(state.round, at) === id)
  return duel && !duel.seats.includes(you) && isIdle(state, you) ? duel : null
}
/** Whether somebody only waits: they are done with their round, or never had one. */
function isIdle(state: TournamentState, seat: Seat): boolean {
  if (state.entrants[seat]?.options) return false
  const mine = duelOf(state, seat)
  if (!mine) return true
  const { end, game } = mine.duel
  return end !== null && !end.looking[mine.me] && game.players[mine.me].todo.length === 0
}

/** Everything somebody can see. `WATCHER` has no seat. `watched` is the round they want to look into, by its `roundId`. */
export function viewFor(state: TournamentState, you: Seat, watched: number | null = null): TournamentView {
  const { phase, round, entrants, duels, champion } = state
  const busy = waitingFor(state)
  const inProgress = duels.flatMap((duel) => (duel.end ? [] : duel.seats))
  const mine = duelOf(state, you)
  const isLooking = mine?.duel.end?.looking[mine.me] === true
  const isMeeting = mine !== null && !hasBegun(mine.duel)
  const stage = phase === 'over' ? 'over' : phase === 'tarots' ? (entrants[you]?.options ? 'tarot' : 'waiting') : isMeeting ? 'meeting' : isIdle(state, you) ? 'waiting' : 'round'
  // How the last round ended can still be looked at when everything is over.
  const game = isLooking ? mine.duel.end!.game : stage === 'meeting' || stage === 'round' ? mine!.duel.game : null
  const other = watchedBy(state, you, watched)
  const { log, ...duel } = game ? warot.viewFor(game, mine!.me) : other ? warot.watch(other.end?.game ?? other.game) : { log: [] }
  return {
    you,
    phase: phase === 'over' ? 'gameOver' : 'tournament',
    round,
    stage,
    rows: entrants.map(({ wins, losses }, seat) => {
      const player = playerOf(state, seat)
      const theirs = duelOf(state, seat)
      const { tarots } = seat === you ? player : phase === 'tarots' ? NOTHING_YET : (theirs?.duel.game.before?.[theirs.me] ?? player)
      return { wins, losses, cards: cardsLeft(player), tarots, doing: inProgress.includes(seat) ? 'fighting' : busy.includes(seat) ? 'choosing' : 'ready' }
    }),
    pairs: duels.map(({ seats }) => seats),
    champion,
    options: entrants[you]?.options ?? null,
    seats: game ? mine!.duel.seats : (other?.seats ?? null),
    ready: isMeeting ? mine.duel.ready : null,
    duel: game || other ? (duel as Omit<WarotView, 'log'>) : null,
    log,
  }
}

export const tournament: GameRules<TournamentState, TournamentAction, TournamentView> & { viewFor: typeof viewFor } = { applyAction, waitingFor, viewFor }
