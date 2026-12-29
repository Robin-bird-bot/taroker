import { useSyncExternalStore } from 'react'
import { chooseMove } from '../../games/taroker/bots'
import { createGame, taroker, type TarokerAction } from '../../games/taroker/rules'
import type { TarokerState } from '../../games/taroker/state'
import { clearSave, readSave, writeSave } from '../saves'
import { isTarot } from './picks'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0
const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
export const opponentNames = (count: number) => NAMES.slice(1, count + 1)

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved {
  state: TarokerState
  /** How you keep your hand, as card keys and Tarot ids. Only how it is shown, so it is not part of the game. */
  order: string[]
}
const SAVE_VERSION = 4

interface Table extends Saved {
  /** Another game gets another number. */
  id: number
  /** Just begun, so the first deal is still to be seen. */
  isNew: boolean
}

const saved = readSave<Saved>('taroker', SAVE_VERSION, ({ state, order }) => {
  taroker.viewFor(state, YOU)
  taroker.waitingFor(state)
  if (!Array.isArray(order)) throw new Error('No order')
})
let table: Table | null = saved && { ...saved, id: 0, isNew: false }
let games = 0

const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  if (!table || table.state.phase === 'gameOver') clearSave('taroker')
  else writeSave('taroker', SAVE_VERSION, { state: table.state, order: table.order } satisfies Saved)
  listeners.forEach((listener) => listener())
}

export const newGame = (opponents: number, seed = Math.floor(Math.random() * 2 ** 32)) =>
  set({ state: createGame(NAMES.slice(0, opponents + 1), seed), order: [], id: ++games, isNew: true })

export const leaveGame = () => set(null)

export function arrangeHand(order: string[]) {
  if (table) set({ ...table, order })
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: TarokerAction): boolean {
  if (!table) return false
  const result = taroker.applyAction(table.state, action)
  if (!result.ok) return false
  // Every round and tiebreak deals a fresh hand, and a fresh hand has no order yet. Tarots stay as you had them.
  const isSame = result.state.round === table.state.round && result.state.tiebreak === table.state.tiebreak
  set({ ...table, state: result.state, order: isSame ? table.order : table.order.filter(isTarot), isNew: false })
  return true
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
  if (table) set({ ...table, state: change(table.state), isNew: false })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTaroker = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
