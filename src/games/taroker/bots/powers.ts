import { isJoker } from '../../../engine/cards'
import { keyOf, type TableCard } from '../cards'
import { rankPoints, type ScoredCard } from '../hands'
import type { PowerUse } from '../rituals/effect'
import type { ConstellationId } from '../constellations'
import { powersNow, type PowerSource, type TarokerAction } from '../rules'
import { ritualOf, type RitualId, type TarotId } from '../state'
import type { TarokerView } from '../view'
import { bestTotal, changeOn, GOOD_ENOUGH, weightOf, without, worthKeeping } from './judge'

/* When a bot uses its card powers. Each says what one use of it would bring, in points. */

const scored = (card: TableCard): ScoredCard => ({ card, points: isJoker(card) ? 0 : rankPoints(card.rank) })
/** What putting another card in a hand on the table, or taking one out, means to this bot. */
const swapped = (view: TarokerView, { seat, hand, card }: NonNullable<PowerUse['on']>, put: TableCard[]) =>
  changeOn(view, seat, hand, ({ cards }) => ({ cards: cards.flatMap((each, i) => (i === card ? put.map(scored) : [each])) })) * weightOf(view, seat)
const handAfter = (view: TarokerView, lost: TableCard[], came: TableCard[] = []) => bestTotal(view, [...without(view.hand, lost), ...came]) - bestTotal(view, view.hand)

/** What another play and another discard are worth. */
const [PLAY, DISCARD] = [22, 5]
/** What a King or a Joker is still worth in the hand it could have been played in. */
const KEPT = 8

const VALUES: Partial<Record<RitualId, (view: TarokerView, use: PowerUse, paid: TableCard[]) => number>> = {
  // Tome of Martyrs. Some Kings give another play, others another discard.
  84: (view, _, [king]) => {
    if (isJoker(king) || view.hand.length < 2) return 0
    const isPlay = king.suit === 'pentagrams' || king.suit === 'wands'
    const isWeak = bestTotal(view, view.hand) < GOOD_ENOUGH && view.soFar.hands === 0
    return (isPlay ? PLAY : isWeak ? DISCARD * 2 : 0) + handAfter(view, [king])
  },
  // Tome of Transport and Sigil of Thieves: a card from the hand for one on the table.
  241: (view, { on }, [put]) => {
    const old = view.players[on!.seat].played[on!.hand].cards[on!.card!].card
    return swapped(view, on!, [put]) + handAfter(view, [put], [old]) / 2
  },
  55: (view, { on }, [put]) => {
    const old = view.players[on!.seat].played[on!.hand].cards[on!.card!].card
    return swapped(view, on!, [put]) + handAfter(view, [put], [old]) + KEPT / 2
  },
  // Tome of Attraction: a card from another player's hand to one of theirs.
  242: (view, { on, to }) => {
    const { card } = view.players[on!.seat].played[on!.hand].cards[on!.card!]
    return swapped(view, on!, []) + changeOn(view, view.you, to!, ({ cards }) => ({ cards: [...cards, scored(card)] }))
  },
  // Sigil of Sacrifice: a King or a Joker against one Tarot on the table.
  56: (view, { on }, paid) =>
    changeOn(view, on!.seat, on!.hand, ({ tarots }) => ({ tarots: tarots.filter((_, i) => i !== on!.tarot) })) * weightOf(view, on!.seat) + handAfter(view, paid) - KEPT,
  // Bounty of Royalty: only face cards this turn does not need. New cards come at the end of it.
  105: (view, _, paid) => (worthKeeping(view).some((card) => paid.includes(card)) ? 0 : 6 + handAfter(view, paid)),
}
/** The same for what comes with a Tarot on the table: a card that puts something back where it belongs. */
const TAROT_VALUES: Partial<Record<TarotId, (view: TarokerView, use: PowerUse, paid: TableCard[]) => number>> = {
  // The card that a hidden Joker really is comes to the hand. It can be anything.
  'celestial-fool': (view, { on }, paid) => swapped(view, on!, paid) + handAfter(view, paid) / 2 + ANY,
  // The Fool goes back to whoever played it.
  'plagued-fool': (view, { on }, paid) => swapped(view, on!, paid) + handAfter(view, paid) / 2 - ANY,
}
/** What the Constellation offers. */
const SKY_VALUES: Partial<Record<ConstellationId, (view: TarokerView, use: PowerUse, paid: TableCard[]) => number>> = {
  // A Sword for as much of a rival's hand. Those that are needed stay, but nothing is worth keeping for after the round.
  'sagittarius-rising': (view, { on }, paid) => {
    const { played } = view.players[on!.seat]
    const [card] = paid
    const points = isJoker(card) ? 0 : Math.min(rankPoints(card.rank), played[on!.hand].total)
    const cost = bestTotal(view, view.hand) - bestTotal(view, without(view.hand, paid)) + (view.players[view.you].handsLeft > 1 ? 3 : 0)
    return points * -weightOf(view, on!.seat) - cost
  },
}
/** What one card is worth that nobody has seen yet, and a Tarot for a rival. */
const ANY = 4
/** Less than this is not worth it. */
const LEAST = 2

/** The best use of a card power right now, if any is worth it. */
export function powerMove(view: TarokerView): TarokerAction | null {
  let best: { from: PowerSource; use: PowerUse; value: number } | null = null
  for (const { uses, ...from } of powersNow(view)) {
    const valueOf = from.ritual !== undefined ? VALUES[ritualOf(from.ritual)] : from.tarot !== undefined ? TAROT_VALUES[from.tarot] : SKY_VALUES[from.sky]
    for (const use of uses) {
      const value = valueOf?.(view, use, view.hand.filter((card) => use.cards.includes(keyOf(card)))) ?? 0
      if (value > (best?.value ?? LEAST)) best = { from: from as PowerSource, use, value }
    }
  }
  return best && { type: 'power', seat: view.you, ...best.from, ...best.use }
}
