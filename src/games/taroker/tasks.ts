import { firstAble, leftOf, type Seat } from '../../engine/turns'
import { goBlind, openEyes, strikeAll } from './burdens'
import { keyOf, nameOf, type TableCard } from './cards'
import { drawCards, handSizeOf, worksFor } from './drawing'
import { having, RITUALS } from './rituals'
import { closeRound, endRound } from './rounds'
import { NEW_TURN, withPlayer, type RitualId, type TarokerState } from './state'

/*
 * What still has to happen before anyone can act again. Each step may ask a player something, and the rest waits in
 * `state.todo` until that is answered. So a game can be saved and loaded in the middle of anything.
 */
export type Task =
  /** A Ritual starts to work. */
  | { do: 'enter'; seat: Seat; ritual: RitualId; isAgain: boolean }
  /** A Ritual does the other thing it does, `late` in its entry. */
  | { do: 'late'; seat: Seat; ritual: RitualId; count: number }
  /** What a player chose at the altar can start to work. */
  | { do: 'start'; seat: Seat }
  /** All Rituals have done what they do at the start, so the first turn begins. */
  | { do: 'firstTurn' }
  /** Draws back up at the end of a turn. */
  | { do: 'drawUp'; seat: Seat }
  /** The rest of that, card by card: how many are left, and which cards were in the hand before. */
  | { do: 'drawRest'; seat: Seat; left: number; had: string[]; hasSpare: boolean; fromPile: boolean }
  | { do: 'nextTurn'; seat: Seat }
  | { do: 'closeRound' }

/** Does these after everything else that is waiting. */
export const later = (state: TarokerState, ...tasks: Task[]): TarokerState => ({ ...state, todo: [...state.todo, ...tasks] })
/** Does these before anything else that is waiting. */
export const soon = (state: TarokerState, ...tasks: Task[]): TarokerState => ({ ...state, todo: [...tasks, ...state.todo] })

/** Does everything that is waiting, until a player has to pick something. */
export function goOn(state: TarokerState): TarokerState {
  while (state.pending === null && state.todo.length > 0) {
    const [task, ...todo] = state.todo
    state = run({ ...state, todo }, task)
  }
  return state
}

function run(state: TarokerState, task: Task): TarokerState {
  switch (task.do) {
    case 'enter':
      return RITUALS[task.ritual].enters?.(state, task.seat, task.isAgain) ?? state
    case 'late':
      return RITUALS[task.ritual].late!(state, task.seat, task.count)
    case 'start':
      return withPlayer(state, task.seat, ({ active }) => ({ active: active.map(({ waits: _, ...each }) => each) }))
    case 'firstTurn':
      return startTurn({ ...state, phase: 'playing' }, firstOf(state))
    case 'drawUp':
      return drawUp(state, task.seat)
    case 'drawRest':
      return drawRest(state, task)
    case 'nextTurn': {
      const turn = firstAble(leftOf(task.seat, state.players.length), state.players.length, (seat) => state.players[seat].handsLeft > 0)
      return turn === null ? endRound(state) : startTurn(state, turn)
    }
    case 'closeRound':
      return closeRound(state)
  }
}

/** The first player of this round, going left from the dealer. */
export const firstOf = ({ dealer, players, inRound }: TarokerState): Seat => firstAble(dealer, players.length, (seat) => inRound.includes(seat))!
/** Everyone in this round, in the order they take their turns. */
export const turnOrder = ({ dealer, players, inRound }: TarokerState): Seat[] =>
  players.map((_, i) => (dealer + i) % players.length).filter((seat) => inRound.includes(seat))

function startTurn(state: TarokerState, seat: Seat): TarokerState {
  const { discards, extraDraws } = state.players[seat]
  let next: TarokerState = { ...state, turn: seat, soFar: { ...NEW_TURN, discards: discards.length } }
  next = drawCards(withPlayer(next, seat, ({ turns }) => ({ turns: turns + 1, extraDraws: 0 })), seat, extraDraws)
  next = strikeAll(next, seat)
  for (const { id } of having(worksFor(next, seat), 'turnStarts')) next = RITUALS[id].turnStarts!(next, seat)
  return next
}

/** Gets everything ready that comes after a turn: drawing back up, and then the next player. */
export const endTurn = (state: TarokerState, seat: Seat) => closeTurn(later(state, { do: 'drawUp', seat }), seat, null)
/** The same, once drawing back up is waiting already. `threw` are the cards of a discard turn, or null. */
export function closeTurn(state: TarokerState, seat: Seat, threw: TableCard[] | null): TarokerState {
  for (const { id } of having(worksFor(state, seat), 'turnEnds')) state = RITUALS[id].turnEnds!(state, seat, threw)
  return later(state, { do: 'nextTurn', seat })
}

/** Which Ritual lets this player do something while drawing back up. */
const helper = (state: TarokerState, seat: Seat, part: 'offersDiscards' | 'drawsSpare') => having(worksFor(state, seat), part)[0]?.id

function drawUp(before: TarokerState, seat: Seat): TarokerState {
  // The turn is over, so they can see everything again. For the next one, other cards may go blind.
  const state = goBlind(openEyes(before, seat), seat, () => true, true)
  const { hand, draw } = state.players[seat]
  const need = handSizeOf(state.players[seat], state.constellation) - hand.length
  if (need <= 0) return state
  const old = helper(state, seat, 'offersDiscards') === undefined ? 0 : state.soFar.discards
  const hasSpare = helper(state, seat, 'drawsSpare') !== undefined && draw.length + old > need
  return soon(state, { do: 'drawRest', seat, left: need + (hasSpare ? 1 : 0), had: hand.map(keyOf), hasSpare, fromPile: false })
}
function drawRest(state: TarokerState, task: Extract<Task, { do: 'drawRest' }>): TarokerState {
  const { seat, left, had, hasSpare, fromPile } = task
  const digger = helper(state, seat, 'offersDiscards')
  if (left > 0 && !fromPile && digger !== undefined && state.soFar.discards > 0) {
    return { ...soon(state, task), pending: { type: 'pick', ritual: digger, seat, of: 'pile', options: ['discards', 'draw'], min: 1, max: 1 } }
  }
  const held = state.players[seat].hand.map(nameOf)
  const next = goBlind(drawCards(state, seat, left), seat, (card) => !held.includes(nameOf(card)), false)
  if (!hasSpare) return next
  const drew = next.players[seat].hand.map(keyOf).filter((key) => !had.includes(key))
  return drew.length < 2 ? next : { ...next, pending: { type: 'pick', ritual: helper(next, seat, 'drawsSpare')!, seat, of: 'hand', options: drew, min: 1, max: 1 } }
}
