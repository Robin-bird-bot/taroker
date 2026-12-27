import { useSyncExternalStore } from 'react'
import { createGame, taroker, type TarokerAction, type TarokerState } from '../../games/taroker/rules'

/** The person at this device. Everyone else at the table is a bot for now. */
export const YOU = 0
const NAMES = ['You', 'Ash', 'Vesper', 'Rook']
export const opponentNames = (count: number) => NAMES.slice(1, count + 1)

// Kept only while the page is open. Saving games comes in a later phase.
let game: TarokerState | null = null
/** How you keep your hand, as card ids. Only how it is shown, so it is not part of the game. */
let order: string[] = []
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())

function set(next: TarokerState | null) {
  // Every round and tiebreak deals a fresh hand, and a fresh hand has no order yet.
  if (!next || !game || next.round !== game.round || next.tiebreak !== game.tiebreak) order = []
  game = next
  tell()
}

export const newGame = (opponents: number, seed = Math.floor(Math.random() * 2 ** 32)) => {
  leaveGame()
  set(createGame(NAMES.slice(0, opponents + 1), seed))
}

export const leaveGame = () => set(null)

export function arrangeHand(ids: string[]) {
  order = ids
  tell()
}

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
export const useHandOrder = () => useSyncExternalStore(subscribe, () => order)
