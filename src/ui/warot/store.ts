import { useSyncExternalStore } from 'react'
import { hardness, newMemory, watch, type Memory } from '../../games/warot/bots'
import { withDecks } from '../../games/warot/decks'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { ONLINE, type Moves } from '../../online/games'
import { STAND_IN } from '../../engine/brains'
import { nameOf, type Person } from '../../engine/people'
import { forWarot } from '../../profile/brings'
import { countAlone, startCount } from '../profile/alone'
import { decksAlone } from '../profile/store'
import { clearSave, readSave, writeSave } from '../saves'
import { settleBots, wordsFor } from '../table/bots'
import { personAt, seatComputers, setBrains } from '../table/people'
import { thinkAhead, thoughtUp } from '../table/ahead'
import { feel } from '../table/reacting'
import { keepMove } from '../table/testing'
import { thinkingTime } from '../table/think'
import { chosen } from './setup/chosen'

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
  /** The two have stood head to head before the game. */
  haveMet: boolean
}
const SAVE_VERSION = 4

interface Table extends Saved {
  /** Another game gets another number. */
  id: number
}

const saved = readSave<Saved>('warot', SAVE_VERSION, ({ state, memory, order }) => {
  warot.viewFor(state, YOU)
  watch(memory, warot.viewFor(state, RIVAL))
  if (!Array.isArray(order)) throw new Error('No order')
})
/** Everyone at the table will know at the end what kind of player the computer was. */
const reveal = ({ brain }: Memory) => brain && setBrains('warot', [wordsFor('warot', brain)])
let table: Table | null = saved && { ...saved, id: 0 }
if (table) reveal(table.memory)
let games = 0

const listeners = new Set<() => void>()
function set(next: Table | null) {
  table = next
  if (!table || table.state.phase === 'gameOver') clearSave('warot')
  else writeSave('warot', SAVE_VERSION, { state: table.state, memory: table.memory, order: table.order, haveMet: table.haveMet } satisfies Saved)
  if (table) countAlone('warot', table.state, YOU, () => table?.memory.brain ?? STAND_IN)
  else startCount('warot')
  listeners.forEach((listener) => listener())
}

/** Against the one who sits at the table, or against somebody new. With `isDecks` both bring a deck of their own. */
export function newGame(seed = Math.floor(Math.random() * 2 ** 32), opponents?: Person[], isDecks = false) {
  seatComputers('warot', opponents)
  startCount('warot')
  const brains = settleBots('warot', 1, seed)
  const memory = newMemory(seed ^ 0x5eed, brains[0])
  const decks = isDecks ? decksAlone('warot', brains).map(forWarot) : undefined
  reveal(memory)
  set({ state: createGame([nameOf(personAt(YOU)), nameOf(personAt(RIVAL))], seed, decks ? withDecks(chosen()) : chosen(), decks), memory, order: [], haveMet: false, id: ++games })
}
/** On from the head to head: to the first Tarots, or to what comes after a round. */
export function goOn() {
  if (table?.state.phase === 'roundEnd') act({ type: 'nextRound' })
  else if (table) {
    set({ ...table, haveMet: true })
    // Without Tarots nobody has anything to choose before the first round.
    act({ type: 'nextRound' })
  }
}
export const leaveGame = () => set(null)
export function arrangeHand(order: string[]) {
  if (table) set({ ...table, order })
}

/**
 * The bot takes in the new state. Cards shown to both players need no thinking about: it has seen them at once.
 * What a perk asks it is answered at once as well. If it took time, you would know that it could have used one.
 */
function settle(state: WarotState, memory: Memory): { state: WarotState; memory: Memory } {
  const { pending } = state
  const view = warot.viewFor(state, RIVAL)
  const known = watch(memory, view)
  const isAsked = pending?.type === 'choice' && pending.seat === RIVAL
  if (!isAsked && !(pending?.type === 'look' && pending.seats.length > 1 && pending.seats.includes(RIVAL))) return { state, memory: known }
  const answer = ONLINE.warot.moves(state, RIVAL, known, 0) as Moves<Memory>
  const next = warot.applyAction(state, answer.actions[0] as WarotAction)
  return next.ok ? settle(next.state, answer.memory) : { state, memory: answer.memory }
}

/** Every move goes through the rules, whoever makes it. A refused move changes nothing. */
export function act(action: WarotAction): boolean {
  if (!table) return false
  const result = warot.applyAction(table.state, action)
  if (!result.ok) return false
  const { round } = table.state
  const settled = settle(result.state, table.memory)
  const before = table.state
  set({ ...table, ...settled, order: settled.state.round === round ? table.order : [] })
  feel('warot', before, settled.state, [null, settled.memory.brain])
  return true
}

/** The bot begins to think about the move that it has to make now. */
export const beginToThink = () => void (table && thinkAhead('warot', 'warot', table.state, RIVAL, table.memory))
/** How long it takes for that. */
export const hesitation = () => (table ? thinkingTime(table.memory.brain?.level ?? 'normal', hardness(warot.viewFor(table.state, RIVAL), table.memory)) : 0)
/** The bot makes one move. If you cannot see any of it, it goes straight on: a pause would tell you that something happened. */
export function botMove() {
  if (!table || !warot.waitingFor(table.state).includes(RIVAL)) return
  const before = JSON.stringify(warot.viewFor(table.state, YOU))
  const { id, state, memory: knew } = table
  const { actions: [action], memory } = thoughtUp('warot', 'warot', state, RIVAL, knew)
  table = { ...table, memory }
  const isDone = act(action as WarotAction)
  if (isDone) keepMove(`warot ${id}`, { seat: RIVAL, state, memory: knew, action, from: state.log.length, to: table.state.log.length })
  if (isDone && JSON.stringify(warot.viewFor(table.state, YOU)) === before) botMove()
}

/** For the Test panel only: puts the game into another position without a move. */
export function tryOut(change: (state: WarotState) => WarotState) {
  if (!table) return
  const state = change(table.state)
  set({ ...table, state, memory: { ...table.memory, read: Math.min(table.memory.read, state.log.length) } })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useWarot = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is a game to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'gameOver'
