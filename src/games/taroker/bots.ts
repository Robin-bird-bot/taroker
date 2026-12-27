import { isJoker, RANKS, SUITS, type PlayingCard, type Rank, type SuitedCard } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import { legalHands, rankPoints } from './hands'
import { createGame, discardAction, playAction, taroker, type TarokerAction, type TarokerState, type TarokerView } from './rules'

/** A hand worth this much is played straight away. Tuned by letting bots play thousands of rounds. */
export const GOOD_ENOUGH = 28

/** The one simple style: play the best hand if it is good, otherwise discard toward something better. */
export function chooseMove(view: TarokerView, goodEnough = GOOD_ENOUGH): TarokerAction {
  const best = legalHands(view.hand)[0]
  if (view.players[view.you].discardsLeft > 0 && best.total < goodEnough) {
    const keep = worthKeeping(view.hand)
    const toss = view.hand.filter((card) => !keep.includes(card))
    if (toss.length > 0) return discardAction(view.you, toss)
  }
  return playAction(view.you, best.cards.map((scored) => scored.card))
}

/** How much there is to weigh up, from 0 to 1. A person would think longer about it too. */
export const difficulty = (view: TarokerView) => Math.min(1, legalHands(view.hand).length / 60)

/** The part of a hand most likely to grow into something. Jokers are always kept. */
export function worthKeeping(hand: PlayingCard[]): PlayingCard[] {
  const jokers = hand.filter(isJoker)
  const suited = hand.filter((card): card is SuitedCard => !isJoker(card))
  const longest = (groups: SuitedCard[][]) =>
    groups.reduce((best, group) => (group.length > best.length || (group.length === best.length && worth(group) > worth(best)) ? group : best), [])
  const sameRank = longest(RANKS.map((rank) => suited.filter((card) => card.rank === rank)))
  const sameSuit = longest(SUITS.map((suit) => suited.filter((card) => card.suit === suit)))
  const run = longest(RUNS.map((ranks) => ranks.flatMap((rank) => suited.find((card) => card.rank === rank) ?? [])))
  const with_ = (cards: SuitedCard[]) => [...jokers, ...cards]

  if (with_(sameRank).length >= 3) return with_(sameRank)
  if (with_(sameSuit).length >= 4) return with_(sameSuit)
  if (with_(run).length >= 4) return with_(run)
  if (sameRank.length >= 2) return with_(sameRank)
  return with_(sameSuit)
}

const worth = (cards: SuitedCard[]) => cards.reduce((sum, card) => sum + rankPoints(card.rank), 0)
/** Every five ranks in a row, from Ace-low to Ace-high. */
const RUNS: Rank[][] = Array.from({ length: 10 }, (_, start) =>
  Array.from({ length: 5 }, (_, i) => RANKS[(start + i) % RANKS.length]),
)

/** Plays a whole game with a bot in every seat. Used to check that games always finish. */
export function playBotGame(seats: number, seed: Seed, choose: (view: TarokerView) => TarokerAction = chooseMove): TarokerState {
  let state = createGame(Array.from({ length: seats }, (_, seat) => `Bot ${seat + 1}`), seed)
  for (let step = 0; step < 5000; step++) {
    if (state.phase === 'gameOver') return state
    const [seat] = taroker.waitingFor(state)
    const action = seat === undefined ? { type: 'nextRound' as const } : choose(taroker.viewFor(state, seat))
    const result = taroker.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
