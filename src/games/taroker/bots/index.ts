import type { Seed } from '../../../engine/random'
import { keyOf, type TableCard } from '../cards'
import { isLimited } from '../constellations'
import { longest } from '../hands'
import { having } from '../rituals'
import { canPlayMore, createGame, discardAction, playAction, taroker, type TarokerAction } from '../rules'
import { readingOf } from '../scoring'
import type { GameSettings } from '../settings'
import { tarotOf, type TarokerState } from '../state'
import type { Theme } from '../themes'
import { cannotJoin, type TarokerView } from '../view'
import { altarMove } from './altar'
import { bestTotal, GOOD_ENOUGH, handsNow, myWorks, playsTwo, saves, without, worthKeeping } from './judge'
import { answer } from './picks'
import { powerMove } from './powers'
import { bestPlan, tarotForCards, tarotForTable, type Plan } from './tarots'
import { chooseThemes } from './themes'
import { tidyUp } from './tidy'

export { GOOD_ENOUGH, worthKeeping } from './judge'
export { chooseThemes } from './themes'
export { tidyUp } from './tidy'

/** Two hands in one turn have to be worth this much more. */
const TWICE = 1.7

/** Goes to the altar, answers a choice, uses a card power or a Tarot, discards toward something better, or plays the best hand. */
export function chooseMove(view: TarokerView, goodEnough = GOOD_ENOUGH): TarokerAction {
  const { you: seat, hand, pending, soFar, tarots } = view
  if (pending) return { type: 'choose', seat, ...answer(view, pending, handsNow(view)[0]?.cards.map(({ card }) => card) ?? []) }
  // Which themes to take is up to chance, so that is asked elsewhere: see `chooseThemes`.
  if (view.phase === 'themes') return { type: 'themes', seat, themes: [] }
  if (view.phase === 'rituals') return altarMove(view)
  const power = powerMove(view)
  if (power) return power
  const helper = tarotForCards(view, goodEnough)
  if (helper) return { type: 'tarot', seat, ...helper }
  // With nothing in sight, a card they cannot see is better than none.
  const mayStop = canPlayMore({ ...view, turn: seat })
  if (mayStop && handsNow(view).length === 0) return { type: 'done', seat }
  // Nothing they can see may be played. The rules see to it that they can discard then.
  if (handsNow(view).length === 0 && isLimited(view.constellation) && view.players[seat].discardsLeft > 0) return { type: 'discard', seat, cards: uselessNow(view) }
  if (hand.length === 0) return view.blind.length > 0 ? { type: 'play', seat, cards: [view.blind[0].key] } : discardAction(seat, [])

  const plan = bestPlan(view)
  const mayDiscard = view.players[seat].discardsLeft > 0 && soFar.hands === 0 && !mayStop && !soFar.chain && !soFar.empress
  const spare = without(hand, worthKeeping(view))
  const isPoor = plan.total + saves(view, plan.hand.cards.map(({ card }) => card)) < (playsTwo(view) ? goodEnough * TWICE : goodEnough)
  const toss: TableCard[] = mayDiscard && (isPoor || knowsBetter(view, spare, plan.total)) ? spare : []
  const aimed = tarotForTable(view, plan, toss)
  if (aimed) return { type: 'tarot', seat, ...aimed }
  if (toss.length > 0) return discardAction(seat, toss)
  // The second hand of a turn is not worth playing for nothing.
  if (plan.hand.total <= 0 && mayStop) return { type: 'done', seat }
  // Face down, nobody can reach it. But then no Tarots of their own can go on it either.
  const hides = plan.tarots.length === 0 && tarots.length < 3 && having(myWorks(view), 'faceDown').length > 0
  const cards = plan.hand.cards.map(({ card }) => card)
  const dark = inTheDark(view, plan)
  if (dark.length > 0) return { type: 'play', seat, cards: [...cards.map(keyOf), ...dark], ...(plan.tarots.length > 0 && { tarots: plan.tarots }), ...(hides && { faceDown: true }) }
  return playAction(seat, cards, plan.hand.hand, plan.tarots, hides)
}

/** What to throw away when nothing can be played: everything but the start of something, and at least one card. */
function uselessNow(view: TarokerView): string[] {
  const kept = worthKeeping(view)
  const useless = [...without(view.hand, kept).map(keyOf), ...view.blind.map(({ key }) => key)]
  return useless.length > 0 ? useless : view.hand.slice(0, 1).map(keyOf)
}

/**
 * Blind cards to play along with a hand that has room for more. They can only make it better: when they do not fit,
 * the best hand among the cards counts and the rest go to the discard pile, and new ones come for them.
 */
function inTheDark(view: TarokerView, { hand, tarots }: Plan): string[] {
  const room = longest(readingOf(myWorks(view), view.soFar.empress, view.constellation)) - hand.cards.length
  const dark = view.blind.map(({ key }) => key).slice(0, Math.max(0, room))
  const picked = [...hand.cards.map(({ card }) => keyOf(card)), ...dark]
  return dark.length > 0 && tarots.every((held) => cannotJoin(view, tarotOf(held), picked, null) === null) ? dark : []
}

/** Whether the next cards, when something shows them, are worth throwing these away for. */
const knowsBetter = (view: TarokerView, spare: TableCard[], total: number) =>
  view.nextCards.length > 0 && spare.length >= view.nextCards.length && bestTotal(view, [...without(view.hand, spare), ...view.nextCards]) > total + 4

/** How much there is to weigh up, from 0 to 1. A person would think longer about it too. */
export const difficulty = (view: TarokerView) =>
  view.pending || view.phase === 'rituals' ? 0.6 : Math.min(1, (handsNow(view).length + view.tarots.length * 4) / 72)

/** Plays a whole game with a bot in every seat. Used to check that games always finish. `themes` says who has which. */
export function playBotGame(
  seats: number,
  seed: Seed,
  choose: (view: TarokerView) => TarokerAction = chooseMove,
  watch?: (state: TarokerState, action: TarokerAction | null) => void,
  themes: (seat: number) => Theme[] = (seat) => chooseThemes(seed + seat),
  settings?: GameSettings,
): TarokerState {
  let state = createGame(Array.from({ length: seats }, (_, seat) => `Bot ${seat + 1}`), seed, settings)
  const everyone = state.players.map((_, seat) => seat)
  watch?.(state, null)
  for (let step = 0; step < 5000; step++) {
    if (state.phase === 'gameOver') return state
    const [seat] = taroker.waitingFor(state)
    const action: TarokerAction = seat === undefined ? { type: 'nextRound' } : state.phase === 'themes' ? { type: 'themes', seat, themes: themes(seat) } : choose(taroker.viewFor(state, seat))
    const result = taroker.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason} ${JSON.stringify(action)}`)
    state = tidyUp(result.state, everyone)
    watch?.(state, action)
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
