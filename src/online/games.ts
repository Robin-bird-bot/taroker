import type { Game } from '../data'
import type { Outcome } from '../engine/game'
import { random, type Seed } from '../engine/random'
import { choosing, placing, thinking } from '../engine/thinking'
import type { Seat } from '../engine/turns'
import { freePlaces } from '../games/taroker/altar'
import * as tarokerBots from '../games/taroker/bots'
import { createGame as createTaroker, MAX_PLAYERS, MIN_PLAYERS, taroker, type TarokerAction } from '../games/taroker/rules'
import { readSettings, type GameSettings } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import { timeFor, whenTimeIsUp } from '../games/taroker/timeUp'
import * as warotBots from '../games/warot/bots'
import { createGame as createWarot, warot, type WarotAction } from '../games/warot/rules'
import type { WarotState } from '../games/warot/state'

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
  /** In milliseconds. 0: at once, because a pause would give something away. */
  time: number
}

export interface OnlineGame<State, Memory> {
  /** The least and the most who play. */
  seats: readonly [least: number, most: number]
  readSettings(from: unknown): unknown
  create(names: string[], seed: Seed, settings: unknown): State
  apply(state: State, action: SentAction): Outcome<State>
  viewFor(state: State, seat: Seat): { log: unknown[] }
  waitingFor(state: State): Seat[]
  isOver(state: State): boolean
  /**
   * What a player acts on. While it stays the same, a move they made a moment ago still counts, even if somebody else
   * has done something in the meantime: everyone chooses at the same time.
   */
  moment(state: State): string
  /**
   * Whether nothing goes on before everybody has said that they are ready, and the move that comes then, if there is one.
   * The room asks once for each `moment`.
   */
  meets(state: State): { then: SentAction | null } | null
  /** How many cards somebody holds whose places the others may see raised right now: only in their own turn. */
  raisable(state: State, seat: Seat): number
  /** Moves that can be made at any time, and twice without harm. */
  anytime: readonly string[]

  /** What a computer player is thinking about, or null while it waits for someone. */
  thought(state: State, seat: Seat, luck: number): Thought | null
  /** What it does then. It can be several moves that nobody sees one by one. */
  play(state: State, seat: Seat, memory: Memory, luck: Seed): { state: State; memory: Memory }
  newMemory(seed: Seed): Memory
  /** A computer player takes in how things stand now, and does what takes no time. */
  notice(state: State, seat: Seat, memory: Memory): { state: State; memory: Memory }

  /** Seconds for each turn, or 0. */
  timer(settings: unknown): number
  /** What someone's time runs for, or null when it does not. */
  timeFor(state: State, seat: Seat): string | null
  whenTimeIsUp(state: State, seat: Seat, wanted: SentAction | null): SentAction | null
}

const isAtAltar = ({ phase, pending }: TarokerState) => phase === 'rituals' && !pending
const mustBeAllowed = <State>(outcome: Outcome<State>): State => {
  if (!outcome.ok) throw new Error(outcome.reason)
  return outcome.state
}

const tarokerOnline: OnlineGame<TarokerState, null> = {
  seats: [MIN_PLAYERS, MAX_PLAYERS],
  readSettings,
  create: (names, seed, settings) => createTaroker(names, seed, settings as GameSettings),
  apply: (state, action) => taroker.applyAction(state, action as TarokerAction),
  viewFor: taroker.viewFor,
  waitingFor: taroker.waitingFor,
  isOver: ({ phase }) => phase === 'gameOver',
  moment: (state) =>
    state.phase === 'themes' || isAtAltar(state)
      ? [state.phase, state.round, state.tiebreak].join()
      : [state.phase, state.round, state.tiebreak, state.turn, state.log.length, state.pending?.seat, state.pending?.type].join(),
  meets: () => null,
  raisable: ({ phase, turn, pending, players }, seat) => (phase === 'playing' && turn === seat && !pending ? players[seat].hand.length : 0),
  anytime: ['arrange'],

  thought(state, seat, luck) {
    if (state.phase === 'themes') return { about: 'themes', time: 0 }
    const view = taroker.viewFor(state, seat)
    if (isAtAltar(state)) return { about: `altar ${state.round} ${state.tiebreak}`, time: choosing(Math.max(0, freePlaces(view)), luck) }
    return { about: JSON.stringify([state.log.length, state.pending, state.soFar]), time: thinking(tarokerBots.difficulty(view), luck) }
  },
  play(state, seat, memory, luck) {
    if (state.phase === 'themes') return { state: mustBeAllowed(taroker.applyAction(state, { type: 'themes', seat, themes: tarokerBots.chooseThemes(luck) })), memory }
    // Everything at the altar in one go, ending with Begin.
    if (isAtAltar(state)) while (state.players[seat].choosing?.isReady === false) state = mustBeAllowed(taroker.applyAction(state, tarokerBots.chooseMove(taroker.viewFor(state, seat))))
    else state = mustBeAllowed(taroker.applyAction(state, tarokerBots.chooseMove(taroker.viewFor(state, seat))))
    return { state, memory }
  },
  newMemory: () => null,
  // They sort their cards while the others play, like anyone would.
  notice: (state, seat, memory) => ({ state: tarokerBots.tidyUp(state, [seat]), memory }),

  timer: (settings) => (settings as GameSettings).timer,
  timeFor: (state, seat) => timeFor(taroker.viewFor(state, seat)),
  whenTimeIsUp: (state, seat, wanted) => whenTimeIsUp(state, seat, wanted as TarokerAction | null) as SentAction | null,
}

const placed = (state: WarotState, seat: Seat) => state.players[seat].lanes.filter(Boolean).length
/** Both look at the same cards, or a perk asks the computer something. It answers at once, or you would know that it could have used one. */
const isQuick = ({ pending }: WarotState, seat: Seat) =>
  (pending?.type === 'choice' && pending.seat === seat) || (pending?.type === 'look' && pending.seats.length > 1 && pending.seats.includes(seat))

const warotOnline: OnlineGame<WarotState, warotBots.Memory> = {
  seats: [2, 2],
  readSettings: () => null,
  create: ([one, two], seed) => createWarot([one, two], seed),
  apply: (state, action) => warot.applyAction(state, action as WarotAction),
  viewFor: warot.viewFor,
  waitingFor: warot.waitingFor,
  isOver: ({ phase }) => phase === 'gameOver',
  moment: ({ phase, round, turns, log, pending }) =>
    phase === 'placing' || phase === 'between' ? [phase, round].join() : [phase, round, turns, log.length, pending?.type, pending && 'seat' in pending ? pending.seat : ''].join(),
  // Before the first Tarots are picked, and after every round but the last.
  meets: ({ phase, round, players }) =>
    phase === 'roundEnd' ? { then: { type: 'nextRound', seat: 0 } } : phase === 'between' && round === 0 && players.every(({ tarots }) => tarots.length === 0) ? { then: null } : null,
  raisable: () => 0,
  anytime: ['askDraw'],

  thought(state, seat, luck) {
    const { phase, round, opening, log } = state
    if (isQuick(state, seat)) return { about: 'answer', time: 0 }
    const other = 1 - seat
    // While opening cards go down it keeps one behind, until the other player is done.
    if (phase === 'placing' && placed(state, other) <= placed(state, seat) && placed(state, other) < opening[other]) return null
    if (phase !== 'playing') return { about: JSON.stringify([phase, round, placed(state, seat), state.players[seat].todo]), time: placing(luck) }
    return { about: JSON.stringify([log.length, state.turns, state.pending]), time: thinking(warot.viewFor(state, seat).actions.length / 30, luck) }
  },
  play(state, seat, memory) {
    const { action, memory: next } = warotBots.chooseMove(warot.viewFor(state, seat), memory)
    return { state: mustBeAllowed(warot.applyAction(state, isQuick(state, seat) && state.pending?.type === 'look' ? { type: 'seen', seat } : action)), memory: next }
  },
  newMemory: warotBots.newMemory,
  notice: (state, seat, memory) => ({ state, memory: warotBots.watch(memory, warot.viewFor(state, seat)) }),

  timer: () => 0,
  timeFor: () => null,
  whenTimeIsUp: () => null,
}

/** The room never looks inside a state, so it does not matter to it which game that belongs to. */
export const ONLINE: Record<Game, OnlineGame<any, any>> = { taroker: tarokerOnline, warot: warotOnline }

/** A number from 0 to 1, and the next seed. */
export const lucky = (seed: Seed) => random(seed)
