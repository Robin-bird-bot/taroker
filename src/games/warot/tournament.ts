import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import type { RoundFacts } from '../../engine/facts'
import { randomBelow, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { AUCTION_STEPS, gapOf, isAuctionDay, openAuction } from './auction'
import type { OwnDeck } from './decks'
import { boughtBy, roundFacts, type Bought } from './facts'
import { biddersOf, halls, sitTogether } from './halls'
import type { LogEntry } from './log'
import { pairKey, pairUp, type Pair, type Pairs } from './pairs'
import { firstTarots, newTarot } from './picks'
import { newReaper } from './reaper'
import { betweenRounds, busyBetween, cardsLeft, deal } from './rounds'
import { newPlayer, warot, withStart, type WarotAction } from './rules'
import { NORMAL, settingsOf, startsWithTarot, type WarotSettings } from './settings'
import type { Doing, Lot, Offer, OwnedTarot, Player, Ware, WarotState } from './state'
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
/** Some of them at an auction, and what comes after it. */
export interface Hall {
  /** Who is player 0, 1, 2 … in `game`. */
  seats: Seat[]
  game: WarotState
}
export interface TournamentState {
  seed: Seed
  /** What was chosen before it began. Use `settingsOf`. */
  settings?: WarotSettings
  /** tarots: everyone picks their first one. auction: after some rounds, for everybody who still has cards. */
  phase: 'tarots' | 'rounds' | 'auction' | 'over'
  /** 0 before the first. */
  round: number
  entrants: Entrant[]
  duels: Duel[]
  /** How often two of them have met. */
  met: Record<string, number>
  /** Who won. Null while it goes on, and if it was a draw. */
  champion: Seat | null
  /** During an auction: one of them, or two at the same time. Empty or missing otherwise. */
  halls?: Hall[]
  /** Lots that were tied, with the bids by seat in the tournament. */
  unsold?: Lot[]
  /** How often two of them have sat at the same auction, and who did the last time. */
  together?: Record<string, number>
  satWith?: Seat[][]
  /** What everybody got and did before this round, to count it. By seat. */
  bought?: (Bought | null)[]
}

/** The same moves as in an ordinary game, by the seat in the tournament. `meet`: on from the head to head. */
export type TournamentAction = Exclude<WarotAction, { type: 'nextRound' }> | { type: 'meet'; seat: Seat } | { type: 'nextRound'; seat: Seat }

export function createTournament(names: string[], seed: Seed, settings = NORMAL, decks?: readonly OwnDeck[]): TournamentState {
  const entrants = names.map((name, seat): Entrant => {
    let player: Player
    let options: Offer[] | null = null
    ;[player, seed] = newPlayer(name, seat, seed, settings, decks?.[seat])
    ;[player, seed] = withStart(player, seed, settings)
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
/** The auction somebody is at, and which player they are there. */
export function hallOf({ halls = [] }: TournamentState, seat: Seat): { hall: Hall; at: number; me: number } | null {
  const at = halls.findIndex(({ seats }) => seats.includes(seat))
  return at < 0 ? null : { hall: halls[at], at, me: halls[at].seats.indexOf(seat) }
}
function playerOf(state: TournamentState, seat: Seat): Player {
  const there = hallOf(state, seat)
  if (there) return there.hall.game.players[there.me]
  const mine = duelOf(state, seat)
  return mine ? mine.duel.game.players[mine.me] : state.entrants[seat].player
}
/** Whether somebody has lost their last card. They have nothing more to do, and can only look on. */
export function isOut(state: TournamentState, seat: Seat): boolean {
  const mine = duelOf(state, seat)
  return state.phase !== 'tarots' && (!mine || mine.duel.end !== null) && cardsLeft(playerOf(state, seat)) === 0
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
  if (state.phase === 'auction') return state.halls!.flatMap(({ seats, game }) => busyBetween(game).map((me) => seats[me])).sort((a, b) => a - b)
  return state.duels.flatMap((duel) => busyIn(duel).map((me) => duel.seats[me])).sort((a, b) => a - b)
}

/** A game for some of them: between two rounds, or before one. */
const newGame = ({ settings, entrants, round }: TournamentState, seats: Seat[], players: Player[], seed: Seed, made: number): WarotState => ({
  seed, settings, players, round, phase: 'between', opening: [0, 0], turn: 0, turns: 0, made,
  pending: null, tasks: [], quiet: 0, winner: null, champion: null, had: seats.map(() => 0), wins: seats.map((seat) => entrants[seat]?.wins ?? 0), inTournament: true, log: [],
})

/**
 * All of their rounds are over, and everybody has taken a card. On the day of an auction those who still have cards come
 * to it, and put perks on their Tarots after it. The Reaper is never there.
 */
function goOn(state: TournamentState): TournamentState {
  const settings = settingsOf(state)
  const { entrants, together = {}, satWith = [], round, duels } = state
  if (!isAuctionDay(settings, round, entrants.length)) return nextRound(state)
  const alive = entrants.flatMap((_, seat) => (cardsLeft(playerOf(state, seat)) > 0 ? [seat] : []))
  // Somebody who bid on a lot has to be there to go on bidding. With one of them out of the game it is gone.
  const tied = (state.unsold ?? []).filter((lot) => biddersOf(lot).every((seat) => alive.includes(seat)))
  let seed: Seed
  let all: Seat[][]
  ;[all, seed] = halls(alive, { together, last: satWith, tied }, state.seed)
  const isHere = (seats: Seat[]) => (lot: Lot) => biddersOf(lot).every((seat) => seats.includes(seat))
  const next = all.map((seats, i): Hall => {
    let own: Seed
    ;[own, seed] = randomBelow(2 ** 31, seed)
    const players = seats.map((seat): Player => ({ ...playerOf(state, seat), todo: [...AUCTION_STEPS, { type: 'arrange', options: null, attaching: null }] }))
    const before = seats.map((seat) => {
      const mine = duelOf(state, seat)!
      return mine.duel.game.before![mine.me]
    })
    const game = { ...newGame(state, seats, players, own, madeFrom(round, duels.length + i)), before, unsold: tied.filter(isHere(seats)).map((lot) => seatedBy(lot, (seat) => seats.indexOf(seat))) }
    return { seats, game: openAuction(game, gapOf(settings, entrants.length)) }
  })
  return { ...state, seed, phase: 'auction', halls: next, unsold: tied.filter((lot) => !all.some((seats) => isHere(seats)(lot))), together: sitTogether(together, all), satWith: all }
}
/** The same lot with other numbers for the seats. Who is not there, with -1, is forgotten. */
const seatedBy = (lot: Lot, seatOf: (seat: Seat) => Seat): Lot => ({
  ...lot, bids: lot.bids.map((bid) => ({ ...bid, by: seatOf(bid.by) })),
  ...(lot.theirs && { theirs: lot.theirs.reduce<(Ware | null)[]>((list, ware, seat) => {
    const at = seatOf(seat)
    while (list.length <= at) list.push(null)
    return at < 0 ? list : list.with(at, ware)
  }, []) }),
})
/** No two things may have the same key, and whoever is in this round may meet those of another one later. */
const madeFrom = (round: number, at: number) => (round * 2 * AT_ONCE + at) * 1000

/** Everyone who still has cards meets somebody. */
function nextRound(before: TournamentState): TournamentState {
  // Lots that were tied now belong to the whole tournament again.
  const unsold = [...(before.unsold ?? []), ...(before.halls ?? []).flatMap(({ seats, game }) => (game.unsold ?? []).map((lot) => seatedBy(lot, (me) => seats[me])))]
  const state = { ...before, unsold }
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
    if (seats[1] === reaper) [guest, seed] = newReaper(entrants[seats[0]].player, `${reaper}-${round}`, seed, settingsOf(state))
    ;[coin, seed] = randomBelow(2, seed)
    ;[own, seed] = randomBelow(2 ** 31, seed)
    // Whoever lost their last round picks who goes first. If both did, or neither, it is the coin.
    const picks = seats.filter((seat) => entrants[seat]?.lost)
    const players = seats.map((seat): Player => ({ ...(guest && seat === reaper ? guest : entrants[seat].player), todo: picks.length === 1 && picks[0] === seat ? [{ type: 'first' }] : [] }))
    // A Tarot on a lot that was tied is not offered to anybody.
    const game: WarotState = { ...newGame(state, seats, players, own, madeFrom(round, i)), turn: coin, ...(unsold.length > 0 && { unsold: unsold.map((lot) => seatedBy({ ...lot, bids: [] }, (seat) => seats.indexOf(seat))) }) }
    // He is always ready.
    return { seats, game, ready: seats.map((seat) => seat === reaper), end: null }
  })
  // What they did since their last round is in logs that end here.
  const bought = entrants.map((_, seat): Bought | null => {
    const [fought, hall] = [duelOf(before, seat), before.phase === 'auction' ? hallOf(before, seat) : null]
    const logs = [...(fought ? [{ log: fought.duel.game.log, me: fought.me }] : []), ...(hall ? [{ log: hall.hall.game.log, me: hall.me }] : [])]
    const each = logs.map(({ log, me }) => boughtBy(log.slice(log.findLastIndex(({ type }) => type === 'roundEnd') + 1), me))
    return { packs: each.flatMap(({ packs }) => packs), bids: each.flatMap(({ bids }) => bids), put: each.flatMap(({ put = [] }) => put) }
  })
  return {
    ...state, seed, phase: 'rounds', round, duels: next, halls: [], bought,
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
  const after = isOver ? game : betweenRounds(game, entrants.length, isHe[1] ? [0] : [0, 1])
  const duel: Duel = { ...state.duels[at], game: after, end: { game: end, looking: isHe.map((he) => !he) } }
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
  const there = hallOf(state, seat)
  if (state.phase === 'auction') {
    if (!there || action.type === 'meet' || action.type === 'nextRound') return refused('The auction is going on.')
    const result = warot.applyAction(there.hall.game, { ...action, seat: there.me })
    if (!result.ok) return result
    const next = { ...state, halls: state.halls!.with(there.at, { ...there.hall, game: result.state }) }
    return allowed(waitingFor(next).length === 0 ? nextRound(next) : next)
  }
  const mine = duelOf(state, seat)
  if (!mine) return refused('You are not in this round.')
  const result = inDuel(mine.duel, mine.me, action)
  if (!result.ok) return result
  let next: TournamentState = { ...state, duels: state.duels.with(mine.at, result.state) }
  if (result.state.game.phase === 'roundEnd') next = roundOver(next, mine.at)
  return allowed(next.phase === 'rounds' && waitingFor(next).length === 0 ? goOn(next) : next)
}

/** The round somebody has just finished. Null while it goes on, and for whoever had none. */
export function duelFacts(state: TournamentState, seat: Seat): RoundFacts | null {
  const mine = duelOf(state, seat)
  const facts = mine?.duel.end && roundFacts(mine.duel.end.game, mine.me, state.bought?.[seat] ?? { packs: [], bids: [] })
  const was = facts && state.entrants.length >= 4 ? [...facts.was, 'tournament4'] : facts?.was
  return facts ? { ...facts, was: was!, key: String(state.round), against: [mine!.duel.seats[1 - mine!.me]] } : null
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
   * that comes after it, being at an auction and putting perks on Tarots after it, or waiting for the others.
   */
  stage: 'tarot' | 'meeting' | 'round' | 'auction' | 'waiting' | 'over'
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
  /** Who sits at which auction. Empty when there is none. */
  halls: Seat[][]
  /** The auction you are at. Its players are in the order of `seats`, and `log` is its log. */
  hall: { seats: Seat[]; game: Omit<WarotView, 'log'> } | null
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
/** Whether somebody still has something to do at an auction, or after it. */
function isAtHall(state: TournamentState, seat: Seat): boolean {
  const there = hallOf(state, seat)
  return there !== null && there.hall.game.players[there.me].todo.length > 0
}
/** Whether somebody only waits: they are done with their round, or never had one. */
function isIdle(state: TournamentState, seat: Seat): boolean {
  if (state.entrants[seat]?.options) return false
  if (state.phase === 'auction') return !isAtHall(state, seat)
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
  const there = phase === 'auction' && isAtHall(state, you) ? hallOf(state, you) : null
  const stage = phase === 'over' ? 'over' : phase === 'tarots' ? (entrants[you]?.options ? 'tarot' : 'waiting') : there ? 'auction' : isMeeting ? 'meeting' : isIdle(state, you) ? 'waiting' : 'round'
  // How the last round ended can still be looked at when everything is over.
  const game = isLooking ? mine.duel.end!.game : stage === 'meeting' || stage === 'round' ? mine!.duel.game : null
  const other = there ? null : watchedBy(state, you, watched)
  const { log, ...duel } = there ? warot.viewFor(there.hall.game, there.me) : game ? warot.viewFor(game, mine!.me) : other ? warot.watch(other.end?.game ?? other.game) : { log: [] }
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
    halls: phase === 'auction' ? state.halls!.map(({ seats }) => seats) : [],
    hall: there && { seats: there.hall.seats, game: duel as Omit<WarotView, 'log'> },
    log,
  }
}

export const tournament: GameRules<TournamentState, TournamentAction, TournamentView> & { viewFor: typeof viewFor } = { applyAction, waitingFor, viewFor }
