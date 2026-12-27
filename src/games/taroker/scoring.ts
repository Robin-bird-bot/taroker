import { isJoker, type Rank } from '../../engine/cards'
import type { CardFacts, TableCard } from './cards'
import { constellation, type ConstellationId } from './constellations'
import { arrangements, HAND, HANDS, rankPoints, type Arrangement, type HandId } from './hands'
import type { TarotId } from './state'
import { TAROTS } from './tarots'

/** What changed a score: a Constellation or a Tarot, by its id. */
export type ScoreSource = { kind: 'constellation'; id: ConstellationId } | { kind: 'tarot'; id: TarotId }
/**
 * How a hand's score adds up, in order. The scoring show, the opened hand and the log all read these, so adding a
 * card that changes scores only means adding steps. The points of every step together are the total.
 */
export type ScoreStep =
  /** One card's own points. */
  | { type: 'card'; card: number; points: number }
  /** What each card gained or lost, by its place in the hand, and what the whole hand did. Never more than there was. */
  | { type: 'effect'; by: ScoreSource; cards: number[]; hand: number }
  | { type: 'bonus'; points: number }
export const stepPoints = (step: ScoreStep) => (step.type === 'effect' ? step.cards.reduce((sum, points) => sum + points, step.hand) : step.points)

/** A legal hand with everything needed to explain its score. */
export interface HandScore extends Arrangement {
  name: string
  steps: ScoreStep[]
  total: number
}

/** A Tarot at work on a hand. */
export interface Working {
  tarot: TarotId
  /** The Devil: how many face cards are burning with it. */
  burned?: number
  /** The World, on another hand of the same player: the rank it lifts. */
  rank?: Rank
}
export interface Conditions {
  constellation?: ConstellationId
  /** The last hand its player will play this round. */
  isLast?: boolean
  /** Oldest first. */
  tarots?: Working[]
}

/** A Constellation counts a Joker as the card it stands for. Tarots only see its face, which has no rank or suit. */
const asPlayed = ({ card, as }: Arrangement['cards'][number]): CardFacts => (isJoker(card) ? (as ?? {}) : card)
const asPrinted = ({ card }: Arrangement['cards'][number]): CardFacts => (isJoker(card) ? {} : card)

/**
 * Adds up a hand in the order the rules give: each card's own value, what the Constellation and the Tarots do to
 * single cards, doubling, and then the bonus and whatever changes the whole hand. Nothing drops below 0.
 */
export function score({ hand, cards }: Arrangement, { constellation: sky, isLast = false, tarots = [] }: Conditions = {}): HandScore {
  const points = cards.map((card) => card.points)
  const steps: ScoreStep[] = points.map((value, card) => ({ type: 'card', card, points: value }))
  const none = cards.map(() => 0)
  const changeCards = (by: ScoreSource, wanted: number[], keepEmpty: boolean) => {
    const real = wanted.map((change, i) => Math.max(change, -points[i]))
    if (!keepEmpty && !real.some(Boolean)) return
    real.forEach((change, i) => (points[i] += change))
    steps.push({ type: 'effect', by, cards: real, hand: 0 })
  }

  const effect = sky && constellation(sky)
  if (effect) {
    const facts = cards.map(asPlayed)
    const change = facts.map(
      (card, i) => (effect.worth?.(card, facts) ?? points[i]) - points[i] + (effect.add?.(card) ?? 0) + (isLast ? (effect.lastHand ?? 0) : 0),
    )
    changeCards({ kind: 'constellation', id: sky }, change, false)
  }

  const faces = cards.map(asPrinted)
  const by = (id: TarotId): ScoreSource => ({ kind: 'tarot', id })
  const works = tarots.map((working) => ({ working, effect: TAROTS[working.tarot] }))
  for (const { working, effect } of works) {
    // A Tarot on this hand is always listed, even when it changed nothing. One that reaches it from another hand is not.
    if (effect.card) changeCards(by(working.tarot), faces.map((card) => effect.card!(card, working)), working.rank === undefined)
  }
  for (const { working, effect } of works) if (effect.doubles) changeCards(by(working.tarot), [...points], true)

  let total = points.reduce((sum, value) => sum + value, 0)
  const { name, bonus } = HAND[hand]
  if (bonus) steps.push({ type: 'bonus', points: bonus })
  total += bonus
  const gain = effect?.hand?.(hand)
  if (gain) steps.push({ type: 'effect', by: { kind: 'constellation', id: sky! }, cards: none, hand: gain })
  total += gain ?? 0
  for (const { working, effect } of works) {
    if (!effect.hand) continue
    const change = Math.max(effect.hand(faces, working), -total)
    steps.push({ type: 'effect', by: by(working.tarot), cards: none, hand: change })
    total += change
  }
  return { hand, name, cards, steps, total }
}

const strength = (hand: HandId) => HANDS.findIndex(({ id }) => id === hand)

/**
 * Every hand a set of cards can make, best score first. Each kind of hand is listed once, with its Jokers as
 * whatever scores most under this Constellation. If two hands score the same, the one higher in `HANDS` comes first.
 */
export function handsFrom(cards: readonly TableCard[], sky?: ConstellationId): HandScore[] {
  const best = new Map<HandId, HandScore>()
  for (const arrangement of arrangements(cards)) {
    const hand = score(arrangement, { constellation: sky })
    const other = best.get(hand.hand)
    if (!other || hand.total > other.total) best.set(hand.hand, hand)
  }
  return [...best.values()].sort((a, b) => b.total - a.total || strength(a.hand) - strength(b.hand))
}

/** The best hand a set of cards can make, or null when it is not a legal hand. */
export const scoreHand = (cards: readonly TableCard[], sky?: ConstellationId): HandScore | null => handsFrom(cards, sky)[0] ?? null

/** Every legal hand that can be made from these cards, best score first. */
export function legalHands(cards: readonly TableCard[], sky?: ConstellationId): HandScore[] {
  const found: HandScore[] = []
  const pick = (from: number, chosen: TableCard[]) => {
    if (chosen.length > 0) {
      const hand = scoreHand(chosen, sky)
      if (hand) found.push(hand)
    }
    if (chosen.length === 5) return
    for (let i = from; i < cards.length; i++) pick(i + 1, [...chosen, cards[i]])
  }
  pick(0, [])
  return found.sort((a, b) => b.total - a.total)
}

/**
 * What a Constellation adds to one card you are holding, or takes away. 0 for a change that depends on the hand it
 * ends up in, such as Andromeda's.
 */
export function changeInHand(card: TableCard, sky: ConstellationId): number {
  if (isJoker(card)) return 0
  const { worth, add } = constellation(sky)
  const value = rankPoints(card.rank)
  const change = (worth?.(card, [card, { rank: '2' }]) ?? value) - value + (add?.(card) ?? 0)
  return Math.max(change, -value)
}
