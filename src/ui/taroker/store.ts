import { useSyncExternalStore } from 'react'
import { chooseMove, chooseThemes, tidyUp } from '../../games/taroker/bots'
import { createGame, taroker, type TarokerAction } from '../../games/taroker/rules'
import { keyOf } from '../../games/taroker/cards'
import { settingsProblem, STANDARD, type GameSettings } from '../../games/taroker/settings'
import type { RitualId, TarokerState } from '../../games/taroker/state'
import { whenTimeIsUp } from '../../games/taroker/timeUp'
import { clearSave, readSave, writeSave } from '../saves'
import { orderFor } from './handOrder'
import { isTarot } from './picks'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0
const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
export const opponentNames = (count: number) => NAMES.slice(1, count + 1)

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved {
  state: TarokerState
  /** How you keep your hand, as card keys and Tarot ids. The game knows the order of the cards too: see `handOrder.ts`. */
  order: string[]
  /** Rituals you have just drawn and not turned over yet. */
  closed: RitualId[]
}
const SAVE_VERSION = 10

interface Table extends Saved {
  /** Another game gets another number. */
  id: number
}

const saved = readSave<Saved>('taroker', SAVE_VERSION, ({ state, order, closed }) => {
  const problem = settingsProblem(state.settings)
  if (problem) throw new Error(problem)
  taroker.viewFor(state, YOU)
  taroker.waitingFor(state)
  if (!Array.isArray(order) || !Array.isArray(closed)) throw new Error('No order')
})
let table: Table | null = saved && { ...saved, id: 0 }
let games = 0

const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  if (!table || table.state.phase === 'gameOver') clearSave('taroker')
  else writeSave('taroker', SAVE_VERSION, { state: table.state, order: table.order, closed: table.closed } satisfies Saved)
  listeners.forEach((listener) => listener())
}

const anySeed = () => Math.floor(Math.random() * 2 ** 32)
export function newGame(opponents: number, settings: GameSettings = STANDARD, seed = anySeed()) {
  let state = createGame(NAMES.slice(0, opponents + 1), seed, settings)
  // The others choose their themes at once. What they chose stays theirs to know.
  for (let seat = 1; seat <= opponents; seat++) {
    const result = taroker.applyAction(state, { type: 'themes', seat, themes: chooseThemes(anySeed()) })
    if (result.ok) state = result.state
  }
  unseen = ++games
  set({ state, order: [], closed: state.players[YOU].rituals, id: games })
}
/** The game that has begun but has not been on the table yet. Its first round still has to be dealt there. */
let unseen: number | null = null
export const isUnseen = (id: number) => unseen === id
export const seen = () => void (unseen = null)

export function arrangeHand(order: string[]) {
  if (!table) return
  const result = taroker.applyAction(table.state, { type: 'arrange', seat: YOU, order: orderFor(table.state, YOU, order) })
  set({ ...table, state: result.ok ? result.state : table.state, order: stillHeld(table.state, order) })
}
/** Without the cards that have left your hand. One that comes back later is a new card. */
function stillHeld({ players }: TarokerState, order: string[]): string[] {
  const held = players[YOU].hand.map(keyOf)
  return order.filter((id) => isTarot(id) || held.includes(id))
}

/** The Rituals that come with a new round are drawn face down. */
function closedIn(state: TarokerState, { state: before, closed }: Table): RitualId[] {
  if (state.round === before.round && state.tiebreak === before.tiebreak) return closed
  return state.players[YOU].rituals.filter((id) => !before.players[YOU].rituals.includes(id))
}
export function turnOver(ritual: RitualId) {
  if (table) set({ ...table, closed: table.closed.filter((id) => id !== ritual) })
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: TarokerAction): boolean {
  if (!table) return false
  const result = taroker.applyAction(table.state, action)
  if (!result.ok) return false
  // Every round and tiebreak deals a fresh hand, and a fresh hand has no order yet. Tarots stay as you had them.
  const isSame = result.state.round === table.state.round && result.state.tiebreak === table.state.tiebreak
  // The computer players sort their cards while the others play, like anyone would.
  const bots = result.state.players.flatMap((_, seat) => (seat === YOU ? [] : [seat]))
  set({
    ...table,
    state: tidyUp(result.state, bots),
    order: isSame ? stillHeld(result.state, table.order) : table.order.filter(isTarot),
    closed: closedIn(result.state, table),
  })
  return true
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
  while (state.players[seat].choosing?.isReady === false) {
    const result = taroker.applyAction(state, chooseMove(taroker.viewFor(state, seat)))
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  set({ ...table, state })
}

/** For the Test panel only: puts the game into another position without a move. */
export function tryOut(change: (state: TarokerState) => TarokerState) {
  if (!table) return
  const state = change(table.state)
  set({ ...table, state, closed: closedIn(state, table) })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTaroker = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
