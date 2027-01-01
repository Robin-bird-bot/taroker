import { firstAble, leftOf, type Seat } from '../../engine/turns'
import { feast, goBlind, openEyes, strikeAll } from './burdens'
import { keyOf, nameOf, type TableCard } from './cards'
import { constellation } from './constellations'
import { drawCards, dropCards, handSizeOf, worksFor } from './drawing'
import type { HandId } from './hands'
import { afterHand, playMore } from './playing'
import { having, RITUALS } from './rituals'
import { askAtEnd, closeRound, endRound } from './rounds'
import { NEW_TURN, tarotOf, withPlayer, type RitualId, type TarokerState, type TarotId } from './state'
import { TAROTS } from './tarots'
import type { Landed } from './tarots/effect'
import { find } from './tarots/onHand'
import { seeFirst, seesMore, sift, skyDrew, skyEnds, skyStarts, unlend, unstick } from './underSky'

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
  /** All Rituals have done what they do at the start, so the first turn begins. Before that, some Constellations show everyone more cards. */
  | { do: 'firstTurn'; hasSeen?: true }
  /** A Tarot does what it does on the hand it has landed on, or after the last turn of the round. */
  | { do: 'land' | 'lateTarot'; at: Landed }
  /** What comes after a hand has been played: `id` on the table, with these cards. */
  | { do: 'afterHand'; seat: Seat; id: number; hand: HandId; cards: TableCard[] }
  /** The same player can go on with another hand, if they have any cards. */
  | { do: 'playMore'; seat: Seat }
  /** Draws back up at the end of a turn, or between two hands of the same turn. */
  | { do: 'drawUp'; seat: Seat; isMidTurn?: true }
  /** A Tarot adds something to that. */
  | { do: 'drewUp'; seat: Seat; tarot: TarotId }
  /** The rest of that, card by card: how many are left, and which cards were in the hand before. */
  | { do: 'drawRest'; seat: Seat; left: number; had: string[]; hasSpare: boolean; fromPile: boolean; isMidTurn?: true }
  /** The Constellation has a part in the end of a turn: before drawing back up, and after. */
  | { do: 'skyEnds' | 'skyDrew'; seat: Seat }
  /** They saw this many cards more than they may keep, on top of those they had. */
  | { do: 'sift'; seat: Seat; had: string[]; count: number }
  | { do: 'nextTurn'; seat: Seat }
  /** The last turn is over. The Sanguine cards in the hands on the table have their bite, if they have not had it yet. */
  | { do: 'feast' }
  /** Some Rituals still ask something at the end of the round. */
  | { do: 'askAtEnd' }
  /** The Constellation adds to the scores, now that they are final. */
  | { do: 'judge' }
  | { do: 'closeRound' }

/** Does these after everything else that is waiting. */
export const later = (state: TarokerState, ...tasks: Task[]): TarokerState => ({ ...state, todo: [...state.todo, ...tasks] })
/** Does these before anything else that is waiting. */
export const soon = (state: TarokerState, ...tasks: Task[]): TarokerState => ({ ...state, todo: [...tasks, ...state.todo] })

/** Does everything that is waiting, until a player has to pick something. */
export function goOn(state: TarokerState): TarokerState {
  for (;;) {
    while (state.pending === null && state.todo.length > 0) {
      const [task, ...todo] = state.todo
      state = run({ ...state, todo }, task)
    }
    const free = unstick(state)
    if (free === state) return state
    state = free
  }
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
      if (!task.hasSeen && constellation(state.constellation).sees) return seeFirst(soon(state, { do: 'firstTurn', hasSeen: true }))
      return startTurn({ ...state, phase: 'playing' }, firstOf(state))
    case 'skyEnds':
      return skyEnds(state, task.seat)
    case 'skyDrew':
      return skyDrew(state, task.seat)
    case 'sift':
      return sift(state, task)
    case 'feast':
      return turnOrder(state).reduce(feast, state)
    case 'judge': {
      const { judges } = constellation(state.constellation)
      return judges ? turnOrder(state).reduce((next, seat) => judges(next, seat), state) : state
    }
    case 'land':
    case 'lateTarot': {
      // The hand may have been joined with another by now, or be gone.
      const at = find(state, task.at)
      return at ? TAROTS[tarotOf(at.held)][task.do === 'land' ? 'lands' : 'late']!(state, at) : state
    }
    case 'afterHand':
      return afterHand(state, task)
    case 'playMore':
      return playMore(state, task.seat)
    case 'drawUp':
      return drawUp(state, task.seat, task.isMidTurn)
    case 'drewUp':
      return TAROTS[task.tarot].drewUp!(state, task.seat)
    case 'drawRest':
      return drawRest(state, task)
    case 'nextTurn': {
      const turn = firstAble(leftOf(task.seat, state.players.length), state.players.length, (seat) => state.players[seat].handsLeft > 0)
      return turn === null ? endRound(state) : startTurn(state, turn)
    }
    case 'askAtEnd':
      return askAtEnd(state)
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
  next = strikeAll(skyStarts(next, seat), seat)
  for (const { id } of having(worksFor(next, seat), 'turnStarts')) next = RITUALS[id].turnStarts!(next, seat)
  return next
}

/** Gets everything ready that comes after a turn: drawing back up, and then the next player. */
export const endTurn = (state: TarokerState, seat: Seat) => closeTurn(later(wake(unlend(state, seat), seat), ...drawingUp(seat)), seat, null)
export const drawingUp = (seat: Seat): Task[] => [{ do: 'skyEnds', seat }, { do: 'drawUp', seat }, { do: 'skyDrew', seat }]
/** Celestial Hermit: the hand that was set aside comes back, and what is left of the other one is discarded. */
function wake(state: TarokerState, seat: Seat): TarokerState {
  if (!state.soFar.trance) return state
  const { trance: _, ...soFar } = state.soFar
  const { hand } = state.players[seat]
  return withPlayer({ ...dropCards(state, seat, hand.map(keyOf)), soFar }, seat, ({ aside }) => ({ hand: aside, aside: [] }))
}
/** The same, once drawing back up is waiting already. `threw` are the cards of a discard turn, or null. */
export function closeTurn(state: TarokerState, seat: Seat, threw: TableCard[] | null): TarokerState {
  for (const { id } of having(worksFor(state, seat), 'turnEnds')) state = RITUALS[id].turnEnds!(state, seat, threw)
  return later(state, { do: 'nextTurn', seat })
}

/** Which Ritual lets this player do something while drawing back up. */
const helper = (state: TarokerState, seat: Seat, part: 'offersDiscards' | 'drawsSpare') => having(worksFor(state, seat), part)[0]?.id

function drawUp(before: TarokerState, seat: Seat, isMidTurn?: true): TarokerState {
  // The turn is over, so they can see everything again. For the next one, other cards may go blind.
  const state = isMidTurn ? before : goBlind(openEyes(before, seat), seat, () => true, true)
  const { hand, draw, lasting } = state.players[seat]
  const need = handSizeOf(state.players[seat], state) - hand.length
  if (need <= 0) return state
  const old = helper(state, seat, 'offersDiscards') === undefined ? 0 : state.soFar.discards
  const hasSpare = helper(state, seat, 'drawsSpare') !== undefined && draw.length + old > need
  const left = need + (hasSpare ? 1 : 0)
  const count = Math.max(0, Math.min(seesMore(state, need), draw.length + old - left))
  const had = hand.map(keyOf)
  // Whatever comes on top of a full hand comes after it.
  const more = [...(count > 0 ? [{ do: 'sift', seat, had, count } as const] : []), ...lasting.map((tarot): Task => ({ do: 'drewUp', seat, tarot }))]
  return soon(state, { do: 'drawRest', seat, left: left + count, had, hasSpare, fromPile: false, ...(isMidTurn && { isMidTurn }) }, ...more)
}
function drawRest(state: TarokerState, task: Extract<Task, { do: 'drawRest' }>): TarokerState {
  const { seat, left, had, hasSpare, fromPile } = task
  const digger = helper(state, seat, 'offersDiscards')
  if (left > 0 && !fromPile && digger !== undefined && state.soFar.discards > 0) {
    return { ...soon(state, task), pending: { type: 'pick', ritual: digger, seat, of: 'pile', options: ['discards', 'draw'], min: 1, max: 1 } }
  }
  const held = state.players[seat].hand.map(nameOf)
  const drawn = drawCards(state, seat, left)
  const next = task.isMidTurn ? drawn : goBlind(drawn, seat, (card) => !held.includes(nameOf(card)), false)
  if (!hasSpare) return next
  const drew = next.players[seat].hand.map(keyOf).filter((key) => !had.includes(key))
  return drew.length < 2 ? next : { ...next, pending: { type: 'pick', ritual: helper(next, seat, 'drawsSpare')!, seat, of: 'hand', options: drew, min: 1, max: 1 } }
}
