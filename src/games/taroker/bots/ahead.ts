import type { Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { mark, type TableCard } from '../cards'
import { constellation } from '../constellations'
import { handsPerTurn } from '../drawing'
import type { HandId } from '../hands'
import type { TarokerView } from '../view'
import { KINDS, lookerFor, mixed, numbersOf, type Terms, type Looker, type Numbers } from './quick'
import { guess } from './guess'
import { worthsFor, type Worths } from './terms'
import { deckOf, unseenBy } from './unseen'

/*
 * Thinking ahead: "if I keep these, how will the rest of my round go?" It imagines the cards that will come, many times
 * over, and plays its own hands and discards to the end each time, by a simple and very quick way to play.
 */

/**
 * How much better a new hand has to promise to be before the quick way to play gives up a discard for it, by hands and
 * discards left. Early in the round it is strict, because a hand that is played brings new cards too. Found by trying.
 */
const STRICT: number[][] = [[], [0, 1, -2], [0, 14, 10], [0, 24, 14]]
const strict = (hands: number, discards: number) => STRICT[Math.min(hands, 3)][Math.min(discards, 2)]

/** What there is to imagine with. Cards are numbers: first those in hand, then the same as they will be next turn, then the deck. */
export interface Outlook {
  hand: TableCard[]
  numbers: Numbers
  looker: Looker
  last: Looker
  /** Where the deck begins and ends. */
  first: number
  end: number
  /** Cards that are known to come next, and how many cards fill a hand. */
  next: number
  size: number
  perTurn: number
  /** Places the hand gains after every turn, and cards that have to go then. */
  grows: number
  sheds: number
  /** How many cards more they see who draw so many, if any. As many have to go again. */
  sees?: (count: number) => number
  /** How strict it is about giving up a discard, next to the usual. Some rounds bring so many new cards that waiting pays less. */
  strictness: number
}

/** A card that is kept for another turn: a fire burns out, and an infection gets worse. */
function aged(card: TableCard): TableCard {
  const { marks } = card
  if (!marks) return card
  if (marks.fire) return mark(card, { fire: undefined, burnt: true })
  return marks.infected ? mark(card, { infected: marks.infected + 1 }) : card
}

/** Everything this player needs to imagine the rest of its round. */
export function outlookOf(view: TarokerView, worths: Worths = worthsFor(view), remembers = 1, fond?: (hand: HandId) => number): Outlook {
  if (fond) worths = { ...worths, terms: liking(worths.terms, fond), last: worths.last && { ...worths.last, terms: liking(worths.last.terms, fond) } }
  const { hand, nextCards, players, you, handSize } = view
  const deck = [...nextCards, ...without(unseenBy(view, remembers), nextCards)]
  return outlook(hand, deck, worths, handSize, handsPerTurn(players[you]), nextCards.length, turnsOf(view))
}
const liking = (terms: Terms, fond: (hand: HandId) => number): Terms => ({ ...terms, plus: terms.plus.map((plus, i) => plus + fond(KINDS[i])) })
/** The same for a rival, about whom only the table says anything. */
export function rivalOutlook(view: TarokerView, seat: Seat, worths: Worths = worthsFor(view, seat)): Outlook {
  return outlook([], deckOf(view, seat), worths, Math.max(view.players[seat].cardsInHand, Math.min(view.handSize, 7)), handsPerTurn(view.players[seat]), 0, turnsOf(view))
}
/** What the end of a turn does to a hand under this sky. The rules are asked with a hand of the same size. */
export function turnsOf(view: TarokerView): Pick<Outlook, 'grows' | 'sheds' | 'sees'> {
  const { grows = 0, turnEnds, sees } = constellation(view.constellation)
  if (!turnEnds) return { grows, sheds: 0, sees }
  const state = guess(view, 1)
  const before = state.players[view.you].hand.length
  const after = turnEnds(state, view.you)
  const { pending } = after
  return { grows, sees, sheds: pending?.type === 'pick' && pending.of === 'hand' ? pending.min : after.players[view.you].hand.length < before ? Infinity : 0 }
}
const without = (cards: TableCard[], taken: readonly TableCard[]) => {
  const names = new Set(taken.map((card) => JSON.stringify(card)))
  return cards.filter((card) => !names.has(JSON.stringify(card)))
}
export function outlook(hand: TableCard[], deck: TableCard[], { terms, worth, last }: Worths, size: number, perTurn: number, next: number, { grows, sheds, sees }: Pick<Outlook, 'grows' | 'sheds' | 'sees'> = { grows: 0, sheds: 0 }): Outlook {
  const cards = [...hand, ...hand.map(aged), ...deck]
  const numbers = numbersOf(cards, worth)
  const looker = lookerFor(numbers, terms)
  return {
    hand, numbers, looker, size, perTurn, next, grows, sheds, sees, strictness: 1,
    last: last ? lookerFor(numbersOf(cards, last.worth), last.terms) : looker,
    first: hand.length * 2,
    end: cards.length,
  }
}

/** One way the cards could come, from the top of the deck down. */
export type Pile = number[]
export function piles({ first, end, next, size }: Outlook, count: number, seed: Seed): Pile[] {
  const needed = Math.min(end - first, size * 4)
  return Array.from({ length: count }, (_, i) => {
    // Each has a seed of its own, so that a bigger hand draws the same cards and then some more.
    const [pile] = mixed(first + next, end, needed, seed + i * 7919)
    return next > 0 ? [...Array.from({ length: next }, (_, i) => first + i), ...pile] : pile
  })
}

/**
 * Plays the rest of a round with these cards in hand and gives back what the hands come to. `hands` and `discards` are
 * what is left. `from` says how much of the pile has been drawn.
 */
export function playOut(outlook: Outlook, pile: Pile, cards: readonly number[], from: number, hands: number, discards: number): number {
  const { looker, last, perTurn, grows } = outlook
  let { size } = outlook
  let sum = 0
  let hand = [...cards]
  let at = from
  const fill = () => {
    const more = outlook.sees?.(size - hand.length) ?? 0
    while (hand.length < size + more && at < pile.length) hand.push(pile[at++])
    if (more > 0 && hand.length > size) hand = bestOf(outlook, hand, size)
  }
  /** The turn ends: what has to go goes, and the hand fills up. */
  const next = () => {
    hand = afterShedding(outlook, hand)
    size += grows
    fill()
  }
  fill()
  while (hands > 0 && hand.length > 0) {
    const look = hands === 1 ? last : looker
    const total = look.best(hand)
    const used = look.cards()
    if (discards > 0) {
      const { worth, cards: kept } = look.keep(hand, size, true)
      if (worth - strict(hands, discards) * outlook.strictness > total) {
        hand = [...kept]
        discards--
        next()
        continue
      }
    }
    sum += Math.max(0, total)
    hands--
    hand = hand.filter((card) => !used.includes(card))
    // Two hands in a turn: the second comes out of what the first one left.
    for (let more = perTurn - 1; more > 0 && hands > 0; more--) {
      sum += Math.max(0, looker.best(hand))
      const also = looker.cards()
      hand = hand.filter((card) => !also.includes(card))
      hands--
    }
    next()
  }
  return sum
}
/** What stays of these cards when some have to go at the end of a turn: what promises the most. */
export const afterShedding = (outlook: Outlook, cards: number[]): number[] =>
  outlook.sheds === 0 || cards.length === 0 ? cards : cards.length <= outlook.sheds ? [] : bestOf(outlook, cards, cards.length - outlook.sheds)
/** So many of these cards, the ones that promise the most. */
function bestOf({ looker, size, numbers }: Outlook, cards: number[], stay: number): number[] {
  const best = looker.keep(cards, size).cards.slice(0, stay)
  const others = cards.filter((i) => !best.includes(i)).sort((a, b) => numbers.value[b] - numbers.value[a])
  return [...best, ...others.slice(0, stay - best.length)]
}

/** How strict to be, tried out on the same imagined rounds: never, half as strict as usual, or as usual. */
export function settle(outlook: Outlook, some: Pile[], hands: number, discards: number): Outlook {
  if (discards === 0 || hands < 2 || some.length === 0) return outlook
  const cards = outlook.hand.map((_, i) => i)
  let [best, most] = [outlook, -Infinity]
  for (const strictness of [1, 0.5, 0]) {
    const tried = { ...outlook, strictness }
    const sum = some.reduce((all, pile) => all + playOut(tried, pile, cards, 0, hands, discards), 0) + (strictness === 1 ? some.length : 0)
    if (sum > most) [best, most] = [tried, sum]
  }
  return best
}
