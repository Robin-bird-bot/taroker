import type { Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { mark, type TableCard } from '../cards'
import { handsPerTurn } from '../drawing'
import type { TarokerView } from '../view'
import { lookerFor, mixed, numbersOf, type Looker, type Numbers } from './quick'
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
}

const join = (...lists: Numbers[]): Numbers => ({ rank: lists.flatMap(({ rank }) => rank), suit: lists.flatMap(({ suit }) => suit), value: lists.flatMap(({ value }) => value) })

/** A card that is kept for another turn: a fire burns out, and an infection gets worse. */
function aged(card: TableCard): TableCard {
  const { marks } = card
  if (!marks) return card
  if (marks.fire) return mark(card, { fire: undefined, burnt: true })
  return marks.infected ? mark(card, { infected: marks.infected + 1 }) : card
}

/** Everything this player needs to imagine the rest of its round. */
export function outlookOf(view: TarokerView, worths: Worths = worthsFor(view), remembers = 1): Outlook {
  const { hand, nextCards, players, you, handSize } = view
  const deck = [...nextCards, ...without(unseenBy(view, remembers), nextCards)]
  return outlook(hand, deck, worths, handSize, handsPerTurn(players[you]), nextCards.length)
}
/** The same for a rival, about whom only the table says anything. */
export function rivalOutlook(view: TarokerView, seat: Seat, worths: Worths = worthsFor(view, seat)): Outlook {
  return outlook([], deckOf(view, seat), worths, Math.max(view.players[seat].cardsInHand, Math.min(view.handSize, 7)), handsPerTurn(view.players[seat]), 0)
}
const without = (cards: TableCard[], taken: readonly TableCard[]) => {
  const names = new Set(taken.map((card) => JSON.stringify(card)))
  return cards.filter((card) => !names.has(JSON.stringify(card)))
}
function outlook(hand: TableCard[], deck: TableCard[], { terms, worth, last }: Worths, size: number, perTurn: number, next: number): Outlook {
  const cards = [...hand, ...hand.map(aged), ...deck]
  const numbers = numbersOf(cards, worth)
  const looker = lookerFor(numbers, terms)
  return {
    hand, numbers, looker, size, perTurn, next,
    last: last ? lookerFor(join(numbersOf(cards, last.worth)), last.terms) : looker,
    first: hand.length * 2,
    end: cards.length,
  }
}

/** One way the cards could come, from the top of the deck down. */
export type Pile = number[]
export function piles({ first, end, next, size }: Outlook, count: number, seed: Seed): Pile[] {
  const needed = Math.min(end - first, size * 4)
  return Array.from({ length: count }, () => {
    let pile: number[]
    ;[pile, seed] = mixed(first + next, end, needed, seed)
    return next > 0 ? [...Array.from({ length: next }, (_, i) => first + i), ...pile] : pile
  })
}

/**
 * Plays the rest of a round with these cards in hand and gives back what the hands come to. `hands` and `discards` are
 * what is left. `from` says how much of the pile has been drawn.
 */
export function playOut({ looker, last, size, perTurn }: Outlook, pile: Pile, cards: readonly number[], from: number, hands: number, discards: number): number {
  let sum = 0
  let hand = [...cards]
  let at = from
  const fill = () => {
    while (hand.length < size && at < pile.length) hand.push(pile[at++])
  }
  fill()
  while (hands > 0 && hand.length > 0) {
    const look = hands === 1 ? last : looker
    const total = look.best(hand)
    const used = look.cards()
    if (discards > 0) {
      const { worth, cards: kept } = look.keep(hand, size)
      if (worth - strict(hands, discards) > total) {
        hand = [...kept]
        discards--
        fill()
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
    fill()
  }
  return sum
}
