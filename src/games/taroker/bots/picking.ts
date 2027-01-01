import type { Rank } from '../../../engine/cards'
import { keyOf, type TableCard } from '../cards'
import type { Answer } from '../tarots'
import type { TarokerView } from '../view'
import { handsNow, isReal } from './judge'
import { answer } from './picks'
import { lookerFor, numbersOf } from './quick'
import type { Worths } from './terms'

/* Answers to what cards ask, by what the hand would be good for with each of them. */

/** How much a hand promises: its best hand, and what it could be built into, if there are turns for that. */
export function promise(view: TarokerView, worths: Worths, size = view.handSize): (cards: readonly TableCard[]) => number {
  const { handsLeft, discardsLeft } = view.players[view.you]
  return (cards) => {
    const looker = lookerFor(numbersOf(cards, worths.worth), worths.terms)
    const all = cards.map((_, i) => i)
    const now = looker.best(all)
    const used = looker.cards()
    const rest = handsLeft > 1 ? looker.keep(all.filter((i) => !used.includes(i)), size).worth * 0.5 : 0
    const hope = discardsLeft > 0 ? looker.keep(all, size).worth : -Infinity
    return Math.max(now + rest, hope + (handsLeft > 1 ? 10 : 0)) + Math.max(now, hope) / 10
  }
}

/** What the questions of the ordinary Tarots are answered with. Everything else the simple player knows. */
export function quickAnswer(view: TarokerView, worths: Worths): Answer {
  const { pending, hand, you } = view
  if (!pending) return {}
  const worth = promise(view, worths)
  if (pending.type === 'cards' && pending.from === you) {
    if (pending.pick === 'keep-one') return { cards: [keyOf(top(pending.cards, (card) => worth([...hand, card])))] }
    // Cards that would do less for this hand than an unknown one.
    const now = worth(hand)
    const gains = pending.cards.map((card) => worth([...hand, card]) - now)
    return { cards: pending.cards.filter((card, i) => gains[i] < 3 && worths.worth(card) < 10).map(keyOf) }
  }
  if (pending.type === 'pick' && pending.sky && pending.of !== 'ranks') {
    // Cards to part with: one after another, whichever is missed least. One that nobody can see is as good as any.
    const unseen = pending.options.filter((key) => !hand.some((card) => keyOf(card) === key))
    let kept = [...hand]
    const picks: string[] = []
    while (picks.length < pending.min) {
      const could = kept.filter((card) => pending.options.includes(keyOf(card)))
      if (could.length === 0 || (unseen.length > 0 && could.every((card) => worths.worth(card) > 8))) {
        if (unseen.length === 0) break
        picks.push(unseen.pop()!)
        continue
      }
      const out = top(could, (card) => worth(kept.filter((each) => each !== card)) - worths.worth(card) / 50)
      kept = kept.filter((card) => card !== out)
      picks.push(keyOf(out))
    }
    return { picks }
  }
  if (pending.type === 'rank' && pending.tarot === 'justice') return { rank: top(pending.ranks, (rank) => worth([...hand, like(hand, rank)])) }
  return answer(view, pending, handsNow(view)[0]?.cards.map(({ card }) => card) ?? [])
}
/** One more card of a rank they hold, in a suit of its own. */
const like = (hand: readonly TableCard[], rank: Rank): TableCard => {
  const taken = hand.filter((card) => isReal(card) && card.rank === rank).map((card) => (isReal(card) ? card.suit : ''))
  return { rank, suit: (['cups', 'swords', 'wands', 'pentagrams'] as const).find((suit) => !taken.includes(suit)) ?? 'cups' }
}
const top = <T>(list: readonly T[], value: (each: T) => number): T => {
  let [best, most] = [list[0], -Infinity]
  for (const each of list) {
    const now = value(each)
    if (now > most) [best, most] = [each, now]
  }
  return best
}
