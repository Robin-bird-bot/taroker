import { useSyncExternalStore } from 'react'
import { createGame, taroker, type TarokerAction, type TarokerState } from '../../games/taroker/rules'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0
const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
export const opponentNames = (count: number) => NAMES.slice(1, count + 1)

// Kept only while the page is open. Saving games comes in a later phase.
let game: TarokerState | null = null
const listeners = new Set<() => void>()

function set(next: TarokerState | null) {
  game = next
  listeners.forEach((listener) => listener())
}

export const newGame = (opponents: number, seed = Math.floor(Math.random() * 2 ** 32)) =>
  set(createGame(NAMES.slice(0, opponents + 1), seed))

export const leaveGame = () => set(null)

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: TarokerAction): boolean {
  if (!game) return false
  const result = taroker.applyAction(game, action)
  if (result.ok) set(result.state)
  return result.ok
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTaroker = () => useSyncExternalStore(subscribe, () => game)
