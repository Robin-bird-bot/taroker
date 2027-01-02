import type { Game } from '../data'
import { forTaroker, forWarot, type Cards } from '../profile/brings'
import type { Brain } from '../engine/brains'
import type { Outcome } from '../engine/game'
import { COMPUTER_COLORS } from '../engine/people'
import { random, type Seed } from '../engine/random'
import type { Feeling } from '../engine/reactions'
import { bidding, browsing, choosing, placing, placingBeside, pondering, thinking } from '../engine/thinking'
import { WATCHER, type Seat } from '../engine/turns'
import { freePlaces } from '../games/taroker/altar'
import { withDecks } from '../games/taroker/decks'
import * as tarokerBots from '../games/taroker/bots'
import * as tarokerMind from '../games/taroker/bots/mind'
import { feelingsAbout as tarokerFeelings } from '../games/taroker/feelings'
import { createGame as createTaroker, MAX_PLAYERS, MIN_PLAYERS, taroker, type TarokerAction } from '../games/taroker/rules'
import { readSettings, type GameSettings } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import type { TarokerView } from '../games/taroker/view'
import { timeFor, whenTimeIsUp } from '../games/taroker/timeUp'
import * as warotBots from '../games/warot/bots'
import { feelingsAbout as warotFeelings } from '../games/warot/feelings'
import { createGame as createWarot, timeFor as timeForPlacing, warot, type WarotAction } from '../games/warot/rules'
import { withDecks as withWarotDecks } from '../games/warot/decks'
import { readSettings as readWarotSettings } from '../games/warot/settings'
import { goodsOf } from '../games/warot/goods'
import type { Auction, WarotState } from '../games/warot/state'
import { createTournament, duelOf, FEWEST, hallOf, MOST, reaperSeat, tournament, watchedBy, type TournamentAction, type TournamentState } from '../games/warot/tournament'
import * as tournamentBots from '../games/warot/tournamentBots'

/*
 * What a room has to know about each game, so that `room.ts` itself knows neither of them.
 */

/** A move as a device sent it. Only the seat is certain: the room fills that in. */
export interface SentAction {
  type: string
  seat: Seat
}
export interface Thought {
  /** While this stays the same, the computer player goes on thinking about the same thing. */
  about: string
  /** At once, because a pause would give something away. */
  isQuick?: true
  /** How long it takes, in milliseconds. `luck` is a number from 0 to 1. */
  time(luck: number): number
}
/** What a computer player does, and what it remembers then. */
export interface Moves<Memory = unknown> {
  actions: SentAction[]
  memory: Memory
}
const AT_ONCE = { isQuick: true, time: () => 0 } as const

export interface OnlineGame<State, Memory> {
  /** The least and the most who play. */
  seats: readonly [least: number, most: number]
  /** How many computer players sit at a new table, before anybody comes. */
  computers: number
  /** The colour of a new computer player, out of those that no other one wants. `luck` is a number from 0 to 1. */
  computerColor(free: number[], luck: number): number
  readSettings(from: unknown): unknown
  /** `decks`: what each of them brings, when everyone has a deck of their own. */
  create(names: string[], seed: Seed, settings: unknown, decks?: Cards[]): State
  apply(state: State, action: SentAction): Outcome<State>
  /** `seat` can be `WATCHER`. `watched` is the round of a tournament that this person looks into, if they may. */
  viewFor(state: State, seat: Seat, watched: number | null): { log: unknown[] }
  /** Whose cards somebody sees who has nothing to do right now but looks on. Empty when they do not. */
  watches(state: State, seat: Seat, watched: number | null): Seat[]
  /** What only goes on after a round, and anybody at the table can do. Null when there is no such thing right now. */
  next(state: State): SentAction | null
  /** Seats of players the game itself brings along, behind those of the table. Nobody can sit there, and the computer plays them. */
  extras(state: State): Seat[]
  waitingFor(state: State): Seat[]
  isOver(state: State): boolean
  /**
   * What a player acts on. While it stays the same, a move they made a moment ago still counts, even if somebody else
   * has done something in the meantime: everyone chooses at the same time.
   */
  moment(state: State, seat: Seat): string
  /** Who is in the same round as this player, themselves included. The others go on without waiting for what is shown here. */
  together(state: State, seat: Seat): Seat[]
  /**
   * Whether nothing goes on before everybody has said that they are ready, and the move that comes then, if there is one.
   * The room asks once for each `moment`.
   */
  meets(state: State): { then: SentAction | null } | null
  /** How many cards somebody holds whose places the others may see raised right now: only in their own turn. */
  raisable(state: State, seat: Seat): number
  /** Moves that can be made at any time, and twice without harm. */
  anytime: readonly string[]

  /** What a computer player is thinking about, or null while it waits for someone. `isAlone`: there is no person in its round. */
  thought(state: State, seat: Seat, memory: Memory, isAlone: boolean): Thought | null
  /** What it does then. It can be several moves that nobody sees one by one. */
  moves(state: State, seat: Seat, memory: Memory, luck: Seed): Moves<Memory>
  /** What a computer player goes by. While it stays the same, moves that were thought up before can still be made. */
  sees(state: State, seat: Seat): unknown
  /** The moves it thinks best right now, the best first, and what they are worth to it. */
  best(state: State, seat: Seat, memory: Memory): { action: SentAction; worth: number }[]
  /** What somebody might feel about what has just happened, going by nothing but what everybody can see. `at`: their place in their round. */
  feels(before: State, after: State, seat: Seat): Feeling[]
  newMemory(state: State, seed: Seed, brain: Brain): Memory
  /** A computer player takes in how things stand now, and does what takes no time: `did`, if it was anything. */
  notice(state: State, seat: Seat, memory: Memory): { state: State; memory: Memory; did?: SentAction[] }

  /** Seconds for each turn, or 0. */
  timer(settings: unknown): number
  /** What someone's time runs for, or null when it does not. */
  timeFor(state: State, seat: Seat): string | null
  whenTimeIsUp(state: State, seat: Seat, wanted: SentAction | null): SentAction | null
}

/**
 * Nobody ever waits for a computer player that has lost its way. The next best thing is a simple move, and whatever went wrong
 * is written down for whoever looks for it.
 */
function surely<T>(...ways: (() => T)[]): T {
  for (const way of ways.slice(0, -1)) {
    try {
      return way()
    } catch (error) {
      console.error('A computer player lost its way.', error)
    }
  }
  return ways.at(-1)!()
}
const isAtAltar = ({ phase, pending }: TarokerState) => phase === 'rituals' && !pending
const levelOf = ({ brain }: { brain?: Brain }) => brain?.level ?? 'normal'
const mustBeAllowed = <State>(outcome: Outcome<State>): State => {
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome.state
}

const tarokerOnline: OnlineGame<TarokerState, tarokerMind.Memory> = {
  seats: [MIN_PLAYERS, MAX_PLAYERS],
  computers: MAX_PLAYERS - 1,
  computerColor: (free) => COMPUTER_COLORS.find((color) => free.includes(color)) ?? COMPUTER_COLORS[0],
  readSettings,
  create: (names, seed, settings, decks) =>
    decks ? createTaroker(names, seed, withDecks(settings as GameSettings), [], decks.map(forTaroker)) : createTaroker(names, seed, settings as GameSettings),
  apply: (state, action) => taroker.applyAction(state, action as TarokerAction),
  viewFor: (state, seat) => taroker.viewFor(state, seat),
  watches: ({ players }, seat) => (seat === WATCHER ? players.map((_, i) => i) : []),
  next: ({ phase }) => (phase === 'roundEnd' ? { type: 'nextRound', seat: 0 } : null),
  extras: () => [],
  waitingFor: taroker.waitingFor,
  isOver: ({ phase }) => phase === 'gameOver',
  moment: (state) =>
    state.phase === 'themes' || isAtAltar(state)
      ? [state.phase, state.round, state.tiebreak].join()
      : [state.phase, state.round, state.tiebreak, state.turn, state.log.length, state.pending?.seat, state.pending?.type].join(),
  together: ({ players }) => players.map((_, seat) => seat),
  meets: () => null,
  raisable: ({ phase, turn, pending, players }, seat) => (phase === 'playing' && turn === seat && !pending ? players[seat].hand.length : 0),
  anytime: ['arrange'],

  thought(state, seat, memory) {
    if (state.phase === 'themes') return { about: 'themes', ...AT_ONCE }
    const view = taroker.viewFor(state, seat)
    if (isAtAltar(state)) return { about: `altar ${state.round} ${state.tiebreak}`, time: (luck) => choosing(Math.max(0, freePlaces(view)), luck) }
    return { about: JSON.stringify([state.log.length, state.pending, state.soFar]), time: (luck) => thinking(pondering(levelOf(memory), tarokerMind.hardness(view, memory), luck), luck) }
  },
  moves(state, seat, memory, luck) {
    if (state.phase === 'themes') return { actions: [{ type: 'themes', seat, themes: tarokerBots.chooseThemes(luck) } as SentAction], memory }
    const all = (choose: (view: TarokerView, memory: tarokerMind.Memory) => { action: TarokerAction; memory: tarokerMind.Memory }) => {
      let [now, knows] = [state, memory]
      const actions: SentAction[] = []
      do {
        const chosen = choose(taroker.viewFor(now, seat), knows)
        now = mustBeAllowed(taroker.applyAction(now, chosen.action))
        knows = chosen.memory
        actions.push(chosen.action as SentAction)
        // Everything at the altar in one go, ending with Begin.
      } while (isAtAltar(now) && now.players[seat].choosing?.isReady === false)
      return { actions, memory: knows }
    }
    return surely(() => all(tarokerMind.think), () => all((view) => ({ action: tarokerBots.chooseMove(view), memory: tarokerMind.newMemory(memory.seed + 1, memory.brain) })))
  },
  sees: (state, seat) => taroker.viewFor(state, seat),
  feels: (before, after, seat) => tarokerFeelings(taroker.viewFor(before, WATCHER), taroker.viewFor(after, WATCHER), seat),
  // As the best of them sees it, whoever made the move: the others get this wrong on purpose.
  best: (state, seat, memory) => tarokerMind.bestMoves(taroker.viewFor(state, seat), { ...memory, brain: { level: 'hard', archetype: 'tactical' } }).map(({ action, worth }) => ({ action: action as SentAction, worth })),
  newMemory: (_, seed, brain) => tarokerMind.newMemory(seed, brain),
  // They sort their cards while the others play, like anyone would.
  notice(before, seat, memory) {
    const { state, moves } = tarokerBots.tidied(before, [seat])
    return { state, did: moves as SentAction[], memory: surely(() => tarokerMind.watch(memory, taroker.viewFor(state, seat)), () => tarokerMind.newMemory(memory.seed + 1, memory.brain)) }
  },

  timer: (settings) => (settings as GameSettings).timer,
  timeFor: (state, seat) => timeFor(taroker.viewFor(state, seat)),
  whenTimeIsUp: (state, seat, wanted) => whenTimeIsUp(state, seat, wanted as TarokerAction | null) as SentAction | null,
}

/** A computer player that knows nothing of this round any more, but is who it was. */
const forgot = ({ seed, brain, habit, traits }: warotBots.Memory, read: number): warotBots.Memory => ({ ...warotBots.newMemory(seed + 1, brain), habit, ...(traits && { traits }), read })
const placed = (state: WarotState, seat: Seat) => state.players[seat].lanes.filter(Boolean).length
/** What is done for somebody whose time is up. */
const placeRest = (seat: Seat): SentAction => ({ type: 'placeRest', seat })
/** Both look at the same cards, or a perk asks the computer something. It answers at once, or you would know that it could have used one. */
const isQuick = ({ pending }: WarotState, seat: Seat) =>
  (pending?.type === 'choice' && pending.seat === seat) || (pending?.type === 'look' && pending.seats.length > 1 && pending.seats.includes(seat))

/** Before the bell and after the result everybody does things at the same time. In between it goes in turns. */
const auctionMoment = (auction: Auction | undefined) =>
  auction?.stage === 'bidding' ? [auction.turn, auction.lots.reduce((sum, { bids }) => sum + bids.length, 0), auction.bidders.filter(({ out }) => out).length].join() : auction?.stage

/** The same for a game for two and for a tournament. */
const ANY_WAR = {
  seats: [2, MOST] as const,
  computers: 1,
  computerColor: (free, luck) => free[Math.floor(luck * free.length)] ?? 0,
  readSettings: readWarotSettings,
  // The head to head comes in between, and a tournament has a board.
  next: () => null,
  raisable: () => 0,
  anytime: ['askDraw'],
  timer: (settings) => readWarotSettings(settings).ptime,
} satisfies Partial<OnlineGame<unknown, unknown>>

/** The settings, and the decks everyone has brought if they have. */
const warWith = (settings: unknown, decks?: Cards[]) => {
  const read = readWarotSettings(settings)
  return [decks ? withWarotDecks(read) : read, decks?.map(forWarot)] as const
}
/** A game for two. */
const warForTwo: OnlineGame<WarotState, warotBots.Memory> = {
  ...ANY_WAR,
  create: ([one, two], seed, settings, decks) => createWarot([one, two], seed, ...warWith(settings, decks)),
  apply: (state, action) => warot.applyAction(state, action as WarotAction),
  viewFor: (state, seat) => warot.viewFor(state, seat),
  watches: (_, seat) => (seat === WATCHER ? [0, 1] : []),
  extras: () => [],
  waitingFor: warot.waitingFor,
  isOver: ({ phase }) => phase === 'gameOver',
  moment: ({ phase, round, turns, log, pending, auction }) =>
    phase === 'between' ? [phase, round, auctionMoment(auction)].join() : phase === 'placing' || phase === 'arming' ? [phase, round].join() : [phase, round, turns, log.length, pending?.type, pending && 'seat' in pending ? pending.seat : ''].join(),
  together: () => [0, 1],
  // Before the first Tarots are picked, and after every round but the last.
  meets(state) {
    const { phase, round, players } = state
    const next: SentAction = { type: 'nextRound', seat: 0 }
    if (phase === 'roundEnd') return { then: next }
    if (phase !== 'between' || round > 0 || players.some(({ tarots }) => tarots.length > 0)) return null
    return { then: warot.waitingFor(state).length > 0 ? null : next }
  },

  thought(state, seat, memory, isAlone) {
    const { phase, round, opening, log, auction } = state
    if (isQuick(state, seat)) return { about: 'answer', ...AT_ONCE }
    if (phase === 'between' && auction) {
      const [step] = state.players[seat].todo
      const about = JSON.stringify([round, auctionMoment(auction), step, goodsOf(state.players[seat]).spoils.length, auction.laid])
      if (auction.stage !== 'over') return { about, time: auction.stage === 'bidding' ? (luck) => bidding(auction.laid, luck) : browsing }
      // How it ended is for people to look at.
      if (step?.type === 'settled') return { about, ...AT_ONCE }
    }
    if (phase === 'arming') return { about: `arming ${round}`, time: isAlone ? placing : browsing }
    const other = 1 - seat
    // It waits for nobody with its opening cards, but takes its time while a person still has some to put down.
    if (phase === 'placing' && !isAlone && placed(state, other) < opening[other]) return { about: `beside ${round} ${placed(state, seat)}`, time: placingBeside }
    if (phase !== 'playing') return { about: JSON.stringify([phase, round, placed(state, seat), state.players[seat].todo]), time: placing }
    return { about: JSON.stringify([log.length, state.turns, state.pending]), time: (luck) => thinking(pondering(levelOf(memory), warotBots.hardness(warot.viewFor(state, seat), memory), luck), luck) }
  },
  moves(state, seat, memory) {
    const view = warot.viewFor(state, seat)
    if (isQuick(state, seat) && state.pending?.type === 'look') return { actions: [{ type: 'seen', seat }], memory }
    const check = ({ action, memory: knows }: { action: WarotAction; memory: warotBots.Memory }) => {
      mustBeAllowed(warot.applyAction(state, action))
      return { actions: [action as SentAction], memory: knows }
    }
    const fresh = () => forgot(memory, view.log.length)
    return surely(() => check(warotBots.chooseMove(view, memory)), () => check(warotBots.chooseMove(view, fresh(), warotBots.quickly(1))), () => check({ action: view.actions[0], memory: fresh() }))
  },
  sees: (state, seat) => warot.viewFor(state, seat),
  feels(before, after, seat) {
    const [was, now] = [before, after].map((state) => warot.viewFor(state, WATCHER).log)
    return warotFeelings(now.slice(now.length < was.length ? 0 : was.length), seat)
  },
  best: (state, seat, memory) => warotBots.bestMoves(warot.viewFor(state, seat), memory).map(({ action, worth }) => ({ action: action as SentAction, worth })),
  timeFor: timeForPlacing,
  whenTimeIsUp: (state, seat) => (timeForPlacing(state, seat) ? placeRest(seat) : null),
  newMemory: (_, seed, brain) => warotBots.newMemory(seed, brain),
  notice(state, seat, memory) {
    const view = warot.viewFor(state, seat)
    return { state, memory: surely(() => warotBots.watch(memory, view), () => forgot(memory, view.log.length)) }
  },
}

/** The auction of a tournament that somebody is at right now. */
const atAuction = (state: TournamentState, seat: Seat) => (state.phase === 'auction' ? hallOf(state, seat) : null)

/**
 * Three to eight players. Who is ready for a head to head is part of the tournament itself: it is asked of two of them at a
 * time, while the others can be somewhere else.
 */
const warTournament: OnlineGame<TournamentState, tournamentBots.Memory> = {
  ...ANY_WAR,
  create: (names, seed, settings, decks) => createTournament(names, seed, ...warWith(settings, decks)),
  apply: (state, action) => tournament.applyAction(state, action as TournamentAction),
  viewFor: tournament.viewFor,
  // Only the rounds can be looked into, not the auctions.
  watches: (state, seat, watched) => (state.phase === 'auction' ? [] : (watchedBy(state, seat, watched)?.seats ?? [])),
  extras: (state) => (duelOf(state, reaperSeat(state)) ? [reaperSeat(state)] : []),
  waitingFor: tournament.waitingFor,
  isOver: ({ phase }) => phase === 'over',
  moment(state, seat) {
    const { phase, round } = state
    const there = atAuction(state, seat)
    if (there) return warForTwo.moment(there.hall.game, there.me)
    const mine = duelOf(state, seat)
    if (!mine) return [phase, round].join()
    const { ready, end, game } = mine.duel
    return [phase, round, ready.every(Boolean), end === null, warForTwo.moment(game, mine.me)].join()
  },
  together(state, seat) {
    if (state.phase === 'tarots') return state.entrants.map((_, i) => i)
    return atAuction(state, seat)?.hall.seats ?? duelOf(state, seat)?.duel.seats ?? [seat]
  },
  meets: () => null,

  thought(state, seat, memory, isAlone) {
    const there = atAuction(state, seat)
    if (there) return warForTwo.thought(there.hall.game, there.me, memory.duel, isAlone)
    const mine = duelOf(state, seat)
    if (!mine) return { about: 'tarots', time: placing }
    const { ready, end, game } = mine.duel
    // It is always ready, and does not look at how a round ended.
    if (!ready.every(Boolean) || end?.looking[mine.me]) return { about: `${state.round} ${end === null}`, ...AT_ONCE }
    const thought = warForTwo.thought(game, mine.me, memory.duel, isAlone)
    return thought && { ...thought, about: `${state.round} ${thought.about}` }
  },
  moves(state, seat, memory) {
    const view = tournament.viewFor(state, seat)
    const mine = atAuction(state, seat) ? null : duelOf(state, seat)
    if (mine?.duel.game.pending?.type === 'look' && isQuick(mine.duel.game, mine.me)) return { actions: [{ type: 'seen', seat }], memory }
    const check = ({ action, memory: knows }: { action: TournamentAction; memory: tournamentBots.Memory }) => {
      mustBeAllowed(tournament.applyAction(state, action))
      return { actions: [action as SentAction], memory: knows }
    }
    const fresh = () => ({ ...memory, duel: forgot(memory.duel, view.log.length) })
    return surely(
      () => check(tournamentBots.chooseMove(view, memory)),
      () => check(tournamentBots.chooseMove(view, fresh(), warotBots.quickly(1))),
      () => check({ action: { ...(view.hall?.game ?? view.duel)!.actions[0], seat } as TournamentAction, memory: fresh() }),
    )
  },
  sees: (state, seat) => tournament.viewFor(state, seat),
  feels(before, after, seat) {
    const [was, now] = [duelOf(before, seat), duelOf(after, seat)]
    if (!was || !now || before.round !== after.round || before.phase !== 'rounds' || after.phase !== 'rounds' || was.duel.end) return []
    return warForTwo.feels(was.duel.game, now.duel.game, now.me)
  },
  best: (state, seat, memory) => tournamentBots.bestMoves(tournament.viewFor(state, seat), memory),
  timeFor(state, seat) {
    const mine = duelOf(state, seat)
    return mine && state.phase === 'rounds' && !mine.duel.end && mine.duel.ready.every(Boolean) ? timeForPlacing(mine.duel.game, mine.me) : null
  },
  whenTimeIsUp: (state, seat) => (warTournament.timeFor(state, seat) ? placeRest(seat) : null),
  newMemory: (_, seed, brain) => tournamentBots.newMemory(seed, brain),
  notice(state, seat, memory) {
    const view = tournament.viewFor(state, seat)
    return { state, memory: surely(() => tournamentBots.watch(memory, view), () => ({ ...memory, round: view.round, duel: forgot(memory.duel, view.log.length) })) }
  },
}

/** Warot at a table: a game for two, or a tournament. Which one it is, is decided when it begins, and can be seen from the state. */
const warOf = (state: WarotState | TournamentState): OnlineGame<any, any> => ('entrants' in state ? warTournament : warForTwo)
const warotOnline: OnlineGame<WarotState | TournamentState, warotBots.Memory | tournamentBots.Memory> = {
  ...ANY_WAR,
  create: (names, seed, settings, decks) => (names.length < FEWEST ? warForTwo : warTournament).create(names, seed, settings, decks),
  apply: (state, action) => warOf(state).apply(state, action),
  viewFor: (state, seat, watched) => warOf(state).viewFor(state, seat, watched),
  watches: (state, seat, watched) => warOf(state).watches(state, seat, watched),
  extras: (state) => warOf(state).extras(state),
  waitingFor: (state) => warOf(state).waitingFor(state),
  isOver: (state) => warOf(state).isOver(state),
  moment: (state, seat) => warOf(state).moment(state, seat),
  together: (state, seat) => warOf(state).together(state, seat),
  meets: (state) => warOf(state).meets(state),
  thought: (state, seat, memory, isAlone) => warOf(state).thought(state, seat, memory, isAlone),
  moves: (state, seat, memory, luck) => warOf(state).moves(state, seat, memory, luck),
  sees: (state, seat) => warOf(state).sees(state, seat),
  best: (state, seat, memory) => warOf(state).best(state, seat, memory),
  feels: (before, after, seat) => warOf(after).feels(before, after, seat),
  newMemory: (state, seed, brain) => warOf(state).newMemory(state, seed, brain),
  notice: (state, seat, memory) => warOf(state).notice(state, seat, memory),
  timeFor: (state, seat) => warOf(state).timeFor(state, seat),
  whenTimeIsUp: (state, seat, wanted) => warOf(state).whenTimeIsUp(state, seat, wanted),
}

/** The room never looks inside a state, so it does not matter to it which game that belongs to. */
export const ONLINE: Record<Game, OnlineGame<any, any>> = { taroker: tarokerOnline, warot: warotOnline }

/** A computer player does what it has thought up, or what it thinks up now. */
export function play<State, Memory>(rules: OnlineGame<State, Memory>, before: State, seat: Seat, knew: Memory, luck: Seed, { actions, memory } = rules.moves(before, seat, knew, luck)) {
  return { state: actions.reduce((state, action) => mustBeAllowed(rules.apply(state, action)), before), memory, actions }
}

/** A number from 0 to 1, and the next seed. */
export const lucky = (seed: Seed) => random(seed)
