import { useSyncExternalStore } from 'react'
import { chooseMove, newMemory, watch, type Memory } from '../../games/warot/bots'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'

/** The person at this device, and the bot across the table. */
export const YOU = 0
export const RIVAL = 1

interface Table {
  state: WarotState
  /** What the bot remembers. Kept beside the game, never in it, so no view can leak it. */
  memory: Memory
  /** How you keep your hand, as card keys. Only how it is shown. */
  order: string[]
}

let table: Table | null = null
const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  listeners.forEach((listener) => listener())
}

export const newGame = (seed = Math.floor(Math.random() * 2 ** 32)) =>
  set({ state: createGame(['You', 'Ash'], seed), memory: newMemory(seed ^ 0x5eed), order: [] })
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
  set({ ...settled, order: settled.state.round === round ? table.order : [] })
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
export const useWarot = () => useSyncExternalStore(subscribe, () => table)
