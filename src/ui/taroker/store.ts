import { useSyncExternalStore } from 'react'
import { chooseMove, chooseThemes, tidyUp } from '../../games/taroker/bots'
import { createGame, taroker, type TarokerAction } from '../../games/taroker/rules'
import { settingsProblem, STANDARD, type GameSettings } from '../../games/taroker/settings'
import type { RitualId, TarokerState } from '../../games/taroker/state'
import { whenTimeIsUp } from '../../games/taroker/timeUp'
import { clearSave, readSave, writeSave } from '../saves'
import { nameOf } from '../../engine/people'
import { personAt, seatComputers } from '../table/people'
import { keepUp, orderFor, stillHeld, type Kept } from './handOrder'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved extends Kept {
  state: TarokerState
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
  seatComputers('taroker')
  // The table writes everyone's name itself. In the rules a seat only needs one.
  let state = createGame(Array.from({ length: opponents + 1 }, (_, i) => nameOf(personAt(i))), seed, settings)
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
  const result = taroker.applyAction(table.state, { type: 'arrange', seat: YOU, order: orderFor(yours(table.state), order) })
  set({ ...table, state: result.ok ? result.state : table.state, order: stillHeld(yours(table.state), order) })
}
const yours = (state: TarokerState) => taroker.viewFor(state, YOU)
export function turnOver(ritual: RitualId) {
  if (table) set({ ...table, closed: table.closed.filter((id) => id !== ritual) })
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: TarokerAction): boolean {
  if (!table) return false
  const result = taroker.applyAction(table.state, action)
  if (!result.ok) return false
  // The computer players sort their cards while the others play, like anyone would.
  const bots = result.state.players.flatMap((_, seat) => (seat === YOU ? [] : [seat]))
  set({
    ...table,
    state: tidyUp(result.state, bots),
    ...keepUp(table, yours(table.state), yours(result.state)),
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
  set({ ...table, state, closed: keepUp(table, yours(table.state), yours(state)).closed })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTaroker = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
