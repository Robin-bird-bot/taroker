import { useSyncExternalStore } from 'react'
import { STAND_IN, type Brain } from '../../engine/brains'
import { chooseThemes, tidied } from '../../games/taroker/bots'
import { hardness, newMemory, watch, type Memory } from '../../games/taroker/bots/mind'
import { withDecks } from '../../games/taroker/decks'
import { createGame, taroker, type TarokerAction } from '../../games/taroker/rules'
import { settingsProblem, STANDARD, type GameSettings } from '../../games/taroker/settings'
import type { RitualId, TarokerState } from '../../games/taroker/state'
import { whenTimeIsUp } from '../../games/taroker/timeUp'
import type { SentAction } from '../../online/games'
import { began, keptMove, moved, type BotMove, type History } from '../../online/history'
import { momentIn } from '../../online/reports'
import { forTaroker } from '../../profile/brings'
import { countAlone, startCount } from '../profile/alone'
import { decksAlone } from '../profile/store'
import { clearSave, readSave, writeSave } from '../saves'
import { nameOf } from '../../engine/people'
import { thinkAhead, thoughtUp } from '../table/ahead'
import { settleBots, wordsFor } from '../table/bots'
import { personAt, seatComputers, setBrains } from '../table/people'
import { feel } from '../table/reacting'
import { thinkingTime } from '../table/think'
import { keepUp, orderFor, stillHeld, type Kept } from './handOrder'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved extends Kept {
  state: TarokerState
  /** What the computer players remember, by seat, yours left empty. Never in the game, so no view can leak it. Games from before they had any have none. */
  minds?: (Memory | null)[]
  /** How it came to where it is, for a report. Games from before there were reports begin with where they were then. */
  history?: History
}
const SAVE_VERSION = 10

interface Table extends Saved {
  /** Another game gets another number. */
  id: number
  minds: (Memory | null)[]
  history: History
}

const anySeed = () => Math.floor(Math.random() * 2 ** 32)
/** One for everybody but you. What they are like is shown when the game is over. */
function mindsFor(brains: Brain[]): (Memory | null)[] {
  setBrains('taroker', brains.map((brain) => wordsFor('taroker', brain)))
  return [null, ...brains.map((brain) => newMemory(anySeed(), brain))]
}
const saved = readSave<Saved>('taroker', SAVE_VERSION, ({ state, order, closed }) => {
  const problem = settingsProblem(state.settings)
  if (problem) throw new Error(problem)
  taroker.viewFor(state, YOU)
  taroker.waitingFor(state)
  if (!Array.isArray(order) || !Array.isArray(closed)) throw new Error('No order')
})
let table: Table | null = saved && { ...saved, id: 0, history: saved.history ?? began(saved.state), minds: saved.minds ?? mindsFor(settleBots('taroker', saved.state.players.length - 1, anySeed())) }
if (table) setBrains('taroker', table.minds.flatMap((mind) => (mind ? [wordsFor('taroker', mind.brain)] : [])))
let games = 0

const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  if (!table || table.state.phase === 'gameOver') clearSave('taroker')
  else writeSave('taroker', SAVE_VERSION, { state: table.state, order: table.order, closed: table.closed, minds: table.minds, history: table.history } satisfies Saved)
  if (table) countAlone('taroker', table.state, YOU, (seat) => table?.minds[seat]?.brain ?? STAND_IN)
  listeners.forEach((listener) => listener())
}

/** With `isDecks` everyone brings a deck of their own, and the computer players one that fits the way they play. */
export function newGame(opponents: number, settings: GameSettings = STANDARD, seed = anySeed(), isDecks = false) {
  seatComputers('taroker', opponents)
  const brains = settleBots('taroker', opponents, seed)
  const decks = isDecks ? decksAlone('taroker', brains).map(forTaroker) : []
  // The table writes everyone's name itself. In the rules a seat only needs one.
  let state = createGame(Array.from({ length: opponents + 1 }, (_, i) => nameOf(personAt(i))), seed, isDecks ? withDecks(settings) : settings, [], decks)
  // The others choose their themes at once. What they chose stays theirs to know.
  for (let seat = 1; !isDecks && seat <= opponents; seat++) {
    const result = taroker.applyAction(state, { type: 'themes', seat, themes: chooseThemes(anySeed()) })
    if (result.ok) state = result.state
  }
  unseen = ++games
  startCount('taroker')
  set({ state, order: [], closed: state.players[YOU].rituals, id: games, minds: notice(state, mindsFor(brains)), history: began(state) })
}
/** The game that has begun but has not been on the table yet. Its first round still has to be dealt there. */
let unseen: number | null = null
export const isUnseen = (id: number) => unseen === id
export const seen = () => void (unseen = null)

export function arrangeHand(order: string[]) {
  if (!table) return
  const move: TarokerAction = { type: 'arrange', seat: YOU, order: orderFor(yours(table.state), order) }
  const result = taroker.applyAction(table.state, move)
  const isOther = result.ok && JSON.stringify(result.state.players[YOU].hand) !== JSON.stringify(table.state.players[YOU].hand)
  set({ ...table, ...(isOther && { state: result.state, history: moved(table.history, [move as SentAction]) }), order: stillHeld(yours(table.state), order) })
}
const yours = (state: TarokerState) => taroker.viewFor(state, YOU)
export function turnOver(ritual: RitualId) {
  if (table) set({ ...table, closed: table.closed.filter((id) => id !== ritual) })
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. `bot`: a computer player makes it, and remembered this before. */
export function act(action: TarokerAction, bot?: Pick<BotMove, 'seat' | 'memory'>): boolean {
  if (!table) return false
  const result = taroker.applyAction(table.state, action)
  if (!result.ok) return false
  // The computer players sort their cards while the others play, like anyone would.
  const bots = result.state.players.flatMap((_, seat) => (seat === YOU ? [] : [seat]))
  const { state, moves } = tidied(result.state, bots)
  const history = moved(table.history, [action as SentAction], bot && { ...bot, from: table.state.log.length, to: result.state.log.length })
  feel('taroker', table.state, state, table.minds.map((mind) => mind?.brain))
  set({
    ...table,
    state,
    history: moved(history, moves as SentAction[]),
    minds: notice(state, table.minds),
    ...keepUp(table, yours(table.state), yours(result.state)),
  })
  return true
}

/** The computer players take in how things stand now. */
const notice = (state: TarokerState, minds: (Memory | null)[]) => minds.map((mind, seat) => mind && watch(mind, taroker.viewFor(state, seat)))
/** A computer player begins to think about what it has to do now. */
export const beginToThink = (seat: number) => void (table && thinkAhead('taroker', 'taroker', table.state, seat, table.minds[seat]))
/** What it does now. It remembers what it was thinking. */
function thought(state: TarokerState, seat: number, minds: (Memory | null)[]) {
  const { actions, memory } = thoughtUp('taroker', 'taroker', state, seat, minds[seat]!)
  return { actions, minds: minds.with(seat, memory) }
}
/** How long a computer player takes for the move that it has to make now. */
export const hesitation = (seat: number) => (table ? thinkingTime(table.minds[seat]!.brain.level, hardness(taroker.viewFor(table.state, seat), table.minds[seat]!)) : 0)
/** A computer player makes its move. */
export function botMove(seat: number) {
  if (!table) return
  const { state, minds: knew } = table
  const { actions: [action], minds } = thought(state, seat, knew)
  table = { ...table, minds }
  act(action as TarokerAction, { seat, memory: knew[seat] })
}

/** Your time is up. The rules say what happens then: `wanted` is the hand you had picked, if it was one. */
export function runOut(wanted: TarokerAction | null) {
  const action = table && whenTimeIsUp(table.state, YOU, wanted)
  if (action) act(action)
}

/** Everything a computer player does at their altar, all at once, ending with Begin. Nobody sees any of it. */
export function chooseRituals(seat: number) {
  if (!table) return
  let { state } = table
  if (state.players[seat].choosing?.isReady !== false) return
  const { actions, minds } = thought(state, seat, table.minds)
  for (const action of actions) {
    const result = taroker.applyAction(state, action as TarokerAction)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  set({ ...table, state, minds: notice(state, minds), history: moved(table.history, actions) })
}

/** For the Test panel only: puts the game into another position without a move. */
export function tryOut(change: (state: TarokerState) => TarokerState) {
  if (!table) return
  const state = change(table.state)
  set({ ...table, state, closed: keepUp(table, yours(table.state), yours(state)).closed, history: began(state) })
}

/** For a report: what the computer players did last, the newest first, and how everything stands. `move`: which of these it is about. */
export const lastMoves = () => (table?.history.lately ?? []).map(keptMove).reverse()
export const momentNow = (move: number | null) => table && momentIn('taroker', table.state, table.history, YOU, null, table.history.lately.find(({ id }) => id === move) ?? null)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTaroker = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
