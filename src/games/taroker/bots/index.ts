import type { Seed } from '../../../engine/random'
import type { TableCard } from '../cards'
import { having } from '../rituals'
import { canPlayMore, createGame, discardAction, playAction, taroker, type TarokerAction } from '../rules'
import type { TarokerState } from '../state'
import type { TarokerView } from '../view'
import { altarMove } from './altar'
import { bestTotal, GOOD_ENOUGH, handsNow, myWorks, playsTwo, without, worthKeeping } from './judge'
import { answer } from './picks'
import { powerMove } from './powers'
import { bestPlan, tarotForCards, tarotForTable } from './tarots'

export { GOOD_ENOUGH, worthKeeping } from './judge'

/** Two hands in one turn have to be worth this much more. */
const TWICE = 1.7

/** Goes to the altar, answers a choice, uses a card power or a Tarot, discards toward something better, or plays the best hand. */
export function chooseMove(view: TarokerView, goodEnough = GOOD_ENOUGH): TarokerAction {
  const { you: seat, hand, pending, soFar, tarots } = view
  if (pending) return { type: 'choose', seat, ...answer(view, pending, handsNow(view)[0]?.cards.map(({ card }) => card) ?? []) }
  if (view.phase === 'rituals') return altarMove(view)
  const power = powerMove(view)
  if (power) return power
  const helper = tarotForCards(view, goodEnough)
  if (helper) return { type: 'tarot', seat, ...helper }
  if (hand.length === 0) return discardAction(seat, [])

  const plan = bestPlan(view)
  const mayDiscard = view.players[seat].discardsLeft > 0 && soFar.hands === 0
  const spare = without(hand, worthKeeping(view))
  const isPoor = plan.total < (playsTwo(view) ? goodEnough * TWICE : goodEnough)
  const toss: TableCard[] = mayDiscard && (isPoor || knowsBetter(view, spare, plan.total)) ? spare : []
  const aimed = tarotForTable(view, plan, toss)
  if (aimed) return { type: 'tarot', seat, ...aimed }
  if (toss.length > 0) return discardAction(seat, toss)
  // The second hand of a turn is not worth playing for nothing.
  if (plan.hand.total <= 0 && canPlayMore({ ...view, turn: seat })) return { type: 'done', seat }
  // Face down, nobody can reach it. But then no Tarots of their own can go on it either.
  const hides = plan.tarots.length === 0 && tarots.length < 3 && having(myWorks(view), 'faceDown').length > 0
  return playAction(seat, plan.hand.cards.map(({ card }) => card), plan.hand.hand, plan.tarots, hides)
}

/** Whether the next cards, when something shows them, are worth throwing these away for. */
const knowsBetter = (view: TarokerView, spare: TableCard[], total: number) =>
  view.nextCards.length > 0 && spare.length >= view.nextCards.length && bestTotal(view, [...without(view.hand, spare), ...view.nextCards]) > total + 4

/** How much there is to weigh up, from 0 to 1. A person would think longer about it too. */
export const difficulty = (view: TarokerView) =>
  view.pending || view.phase === 'rituals' ? 0.6 : Math.min(1, (handsNow(view).length + view.tarots.length * 4) / 72)

/** Plays a whole game with a bot in every seat. Used to check that games always finish. */
export function playBotGame(
  seats: number,
  seed: Seed,
  choose: (view: TarokerView) => TarokerAction = chooseMove,
  watch?: (state: TarokerState, action: TarokerAction | null) => void,
): TarokerState {
  let state = createGame(Array.from({ length: seats }, (_, seat) => `Bot ${seat + 1}`), seed)
  watch?.(state, null)
  for (let step = 0; step < 5000; step++) {
    if (state.phase === 'gameOver') return state
    const [seat] = taroker.waitingFor(state)
    const action = seat === undefined ? { type: 'nextRound' as const } : choose(taroker.viewFor(state, seat))
    const result = taroker.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason} ${JSON.stringify(action)}`)
    state = result.state
    watch?.(state, action)
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
