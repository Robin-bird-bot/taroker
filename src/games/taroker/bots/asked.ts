import { isJoker, type Suit } from '../../../engine/cards'
import { keyOf, type TableCard } from '../cards'
import type { ScoredCard } from '../hands'
import { tarotOf, type RitualId, type TarotId } from '../state'
import type { PublicPending, TarokerView } from '../view'
import { worthNow } from './altar'
import { bestTotal, cardWorth, handsNow, highest, isReal, threat, without, worthKeeping } from './judge'
import { crossing, dug, facesToBurn, joined, likelySuit, looseCards, lowCard, moonlight, rankToBurn, swapped, topCard, toBury } from './themed'

/* How a bot answers what the themed Tarots ask. `themed.ts` says what they are worth, and picks the same things. */

export type TarotQuestion = Extract<PublicPending, { type: 'pick'; ritual?: undefined }>

/** Whether the hand that the Tarot lies on has just been played. If not, this turn's hand still needs its cards. */
const isPlayed = ({ log }: TarokerView) => log.findLast(({ type }) => type === 'play' || type === 'tarot')?.type === 'play'
/** The cards in hand that this turn does not need any more. */
const free = (view: TarokerView): TableCard[] => (isPlayed(view) || view.players[view.you].handsLeft === 0 ? view.hand : without(view.hand, handsNow(view)[0]?.cards.map(({ card }) => card) ?? []))
const keys = (cards: readonly TableCard[]) => cards.map(keyOf)
/** Low cards that match nothing in the hand. */
const useless = (view: TarokerView, cards: readonly TableCard[]) =>
  keys(cards.filter((card) => cardWorth(view, card) < 9 && view.hand.every((other) => !isReal(other) || !isReal(card) || other.rank !== card.rank)))
const key = (each: ScoredCard | undefined) => (each ? [keyOf(each.card)] : [])

const ASKED: Partial<Record<TarotId, (view: TarokerView, pending: TarotQuestion, hand: TarokerView['players'][number]['played'][number] | undefined) => string[]>> = {
  'fiery-devil': (view) => keys(facesToBurn(view, free(view))),
  'fiery-sun': (view, { on }, hand) => {
    const index = on ? view.players[on.seat].played.findIndex(({ id }) => id === on.id) : -1
    return hand ? [rankToBurn(view, { seat: on!.seat, hand, index, left: view.hand }).rank] : []
  },
  'fiery-lovers': (view, { options }) => {
    const other = (id: string) => view.players[view.you].played.find((each) => each.id === Number(id))!
    return highest(options, (id) => joined(other(id).cards)).slice(0, 1)
  },
  'fiery-wheel': (view, { step, options }) => (step === 'who' ? highest(options, (seat) => threat(view, Number(seat))).slice(0, 1) : keys(looseCards(view))),
  // Look into the deck: what does not help goes away, and the best comes first.
  'celestial-justice': (view, { cards }) => useless(view, cards),
  'celestial-magician': (view, { cards }) => keys([...cards].sort((a, b) => useOf(view, a) - useOf(view, b))),
  'celestial-moon': (view, { step, cards }) => (step === 'throw' ? useless(view, cards) : keys(highest(cards, (card) => useOf(view, card)))),
  'celestial-star': (view, { step, cards, memo }) => {
    if (step === 'trade') return keys(without(view.hand, worthKeeping(view)))
    const kept = view.hand.filter((card) => !memo.includes(keyOf(card)))
    return [bestTotal(view, [...kept, ...cards]) > bestTotal(view, view.hand) ? 'new' : 'old']
  },
  'celestial-judgement': (_, { options }) => [...options],
  'corrupted-priestess': (view, { step, memo }, hand) => {
    if (!hand) return []
    const { out, into } = swapped(view, hand, free(view))
    return step === 'table' ? keys(out) : keys([...into, ...highest(without(view.hand, into), (card) => cardWorth(view, card))].slice(0, memo.length))
  },
  'corrupted-tower': (view, _, hand) => (hand ? keys(crossing(view, hand.cards, free(view)).picks) : []),
  // More cards are worth more than most Rituals, but not than the best ones.
  'corrupted-hierophant': (view, { options }) => options.filter((id) => worthNow(view, Number(id) as RitualId) < 14),
  'plagued-hermit': (view, { cards }) => [cards.some((card) => useOf(view, card) > 12) ? 'discard' : 'draw'],
  'plagued-priestess': (view) => keys(toBury(view, free(view))),
  'plagued-devil': (view) => {
    const { card } = dug(view)
    return card ? [keyOf(card)] : []
  },
  'plagued-fool': (_, __, hand) => key(topCard(hand?.cards ?? [])),
  'hexed-moon': (view, { on }, hand) => key(moonlight(hand?.cards ?? [], on?.seat === view.you).pick),
  'hexed-hierophant': (view, { step, options, memo }, hand) => {
    const mine = highest(view.hand, (card) => (isJoker(card) ? 10 : cardWorth(view, card)))
    if (step === 'hand') return keys(mine.slice(0, memo.length))
    // The lowest ones go, for as long as there is something better to put there.
    const low = highest((hand?.cards ?? []).filter(({ card }) => options.includes(keyOf(card))), (each) => -each.points)
    return low.filter((each, i) => mine[i] && (isJoker(mine[i]) ? 10 : cardWorth(view, mine[i])) > each.points).map(({ card }) => keyOf(card))
  },
  'hexed-magician': (view, { options }) => [likelySuit(view, options as Suit[])],
  'hexed-emperor': (_, { options }) => highest(options, (held) => -TASTE.indexOf(tarotOf(held as TarotId))),
  'hexed-hanged-man': (view, { step, on, options, cards }, hand) => {
    const isMine = on?.seat === view.you
    if (step === 'bet') return key(isMine ? lowCard(hand?.cards ?? []) : topCard(hand?.cards ?? []))
    if (step === 'guess') return [likelySuit(view, options as Suit[])]
    if (step === 'more') return [isMine ? 'stop' : 'again']
    return [!isMine || (cards.length > 1 && cards.reduce((sum, card) => sum + cardWorth(view, card), 0) / 2 > 10) ? 'bet' : 'drawn']
  },
}
/** Which Tarots to draw first with Hexed Emperor. All others come after these. */
const TASTE: TarotId[] = [
  'celestial-hermit', 'corrupted-hanged-man', 'corrupted-tower', 'celestial-fool', 'corrupted-justice', 'hermit', 'judgement', 'strength', 'devil', 'moon', 'fool', 'tower', 'magician', 'temperance',
].reverse() as TarotId[]
/** How much a card would do for the hand they hold. */
const useOf = (view: TarokerView, card: TableCard) => bestTotal(view, [...view.hand, card]) - bestTotal(view, view.hand) + cardWorth(view, card) + (isReal(card) ? view.hand.filter((other) => isReal(other) && other.suit === card.suit).length : 5)

/** What to pick, filled up or cut down to what is allowed. */
export function answerTarot(view: TarokerView, pending: TarotQuestion): string[] {
  const { tarot, options, min, max, on, isOrder } = pending
  const hand = on && view.players[on.seat].played.find(({ id }) => id === on.id)
  const picks = [...new Set(ASKED[tarot]?.(view, pending, hand) ?? [])].filter((pick) => options.includes(pick))
  const enough = isOrder ? options.length : min
  return (picks.length >= enough ? picks : [...picks, ...options.filter((option) => !picks.includes(option)).slice(0, enough - picks.length)]).slice(0, max)
}
