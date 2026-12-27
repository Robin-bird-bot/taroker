import { useSyncExternalStore } from 'react'
import { chooseMove, newMemory, watch, type Memory } from '../../games/warot/bots'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { clearSave, readSave, writeSave } from '../saves'

/** The person at this device, and the bot across the table. */
export const YOU = 0
export const RIVAL = 1

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved {
  state: WarotState
  /** What the bot remembers. Kept beside the game, never in it, so no view can leak it. */
  memory: Memory
  /** How you keep your hand, as card keys. Only how it is shown. */
  order: string[]
}
const SAVE_VERSION = 1

interface Table extends Saved {
  /** Another game gets another number. */
  id: number
  /** Just begun, so the first deal is still to be seen. */
  isNew: boolean
}

const saved = readSave<Saved>('warot', SAVE_VERSION, ({ state, memory, order }) => {
  warot.viewFor(state, YOU)
  watch(memory, warot.viewFor(state, RIVAL))
  if (!Array.isArray(order)) throw new Error('No order')
})
let table: Table | null = saved && { ...saved, id: 0, isNew: false }
let games = 0

const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  if (!table || table.state.phase === 'gameOver') clearSave('warot')
  else writeSave('warot', SAVE_VERSION, { state: table.state, memory: table.memory, order: table.order } satisfies Saved)
  listeners.forEach((listener) => listener())
}

export const newGame = (seed = Math.floor(Math.random() * 2 ** 32)) =>
  set({ state: createGame(['You', 'Ash'], seed), memory: newMemory(seed ^ 0x5eed), order: [], id: ++games, isNew: true })
export const leaveGame = () => set(null)
export function arrangeHand(order: string[]) {
  if (table) set({ ...table, order })
}

/** The bot takes in the new state. Cards shown to both players need no thinking about: it has seen them at once. */
function settle(state: WarotState, memory: Memory): { state: WarotState; memory: Memory } {
  const next = watch(memory, warot.viewFor(state, RIVAL))
  if (state.pending?.type === 'look' && state.pending.seats.length > 1) {
    const seen = warot.applyAction(state, { type: 'seen', seat: RIVAL })
    if (seen.ok) return { state: seen.state, memory: next }
  }
  return { state, memory: next }
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: WarotAction): boolean {
  if (!table) return false
  const result = warot.applyAction(table.state, action)
  if (!result.ok) return false
  const { round } = table.state
  const settled = settle(result.state, table.memory)
  set({ ...table, ...settled, order: settled.state.round === round ? table.order : [], isNew: false })
  return true
}

/** The bot makes one move. */
export function botMove() {
  if (!table || !warot.waitingFor(table.state).includes(RIVAL)) return
  const { action, memory } = chooseMove(warot.viewFor(table.state, RIVAL), table.memory)
  table = { ...table, memory }
  act(action)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useWarot = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
