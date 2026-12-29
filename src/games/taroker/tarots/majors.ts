import { isJoker, type Rank } from '../../../engine/cards'
import { randomBelow } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { handOver, isBlind, isNumber, keyOf, open, type CardFacts, type TableCard } from '../cards'
import { drawCards, drawTarots, takeIn } from '../drawing'
import { withPlayer, type MajorId, type Pending, type TarokerState, type TarotId } from '../state'
import type { TarokerView } from '../view'
import type { Answer, Answered, TarotEffect } from './effect'

const suit = (wanted: CardFacts['suit']): TarotEffect => ({ play: 'on-or-with', card: (card) => (card.suit === wanted ? 3 : 0) })
const draws = (count: number) => (state: TarokerState, seat: Seat) => drawCards(state, seat, count)

/** Asks about the top cards of a draw pile. Fewer than `count` are shown when the pile is nearly empty. */
const lookAt = (tarot: TarotId, count: number, pick: 'keep-one' | 'discard-any') => (state: TarokerState, seat: Seat, from: Seat): TarokerState => ({
  ...state,
  pending: { type: 'cards', tarot, seat, from, count: Math.min(count, state.players[from].draw.length), pick },
})
/** Sorts the shown cards into picked and not picked. Null if something else was picked. */
function split(state: TarokerState, pending: Pending, keys: string[] = []) {
  if (pending.type !== 'cards') return null
  const { draw } = state.players[pending.from]
  const shown = draw.slice(0, pending.count)
  const picked = shown.filter((card) => keys.includes(keyOf(card)))
  if (picked.length !== keys.length) return null
  return { picked, others: shown.filter((card) => !picked.includes(card)), below: draw.slice(pending.count) }
}
/** Discards the picked cards and puts the rest back in the same order. */
function discardPicked(state: TarokerState, pending: Pending, { cards }: Answer): Answered {
  const sorted = split(state, pending, cards)
  if (!sorted || pending.type !== 'cards') return 'Pick from the cards you were shown.'
  const next = withPlayer(state, pending.from, (player) => ({
    draw: [...sorted.others, ...sorted.below],
    discards: [...player.discards, ...sorted.picked],
  }))
  return { state: next, cards: sorted.picked.length, ...(pending.from !== pending.seat && { at: pending.from }) }
}

const hasRank = (rank: Rank) => (card: TableCard) => !isJoker(card) && card.rank === rank
/** Without looking at cards they cannot see themselves. */
const holdsRank = (state: TarokerState, seat: Seat, rank: Rank) => state.players[seat].hand.some((card) => !isBlind(card) && hasRank(rank)(card))
const needsRank = (view: TarokerView) => (view.hand.every(isJoker) ? 'You hold no card with a rank.' : null)
const needsDeck = (view: TarokerView) => (view.players[view.you].cardsToDraw === 0 ? 'Your draw pile is empty.' : null)

/** What each of the ordinary 22 does at 1 star. */
export const MAJORS: Record<MajorId, TarotEffect> = {
  fool: {
    play: 'alone',
    use(state, seat) {
      const [color, seed] = randomBelow(2, state.seed)
      const joker: TableCard = { joker: color === 0 ? 1 : 2, extra: state.log.length }
      return withPlayer({ ...state, seed }, seat, ({ hand }) => ({ hand: [...hand, joker] }))
    },
  },
  magician: {
    play: 'alone',
    problem: needsDeck,
    use: lookAt('magician', 4, 'keep-one'),
    answer(state, pending, { cards }) {
      const sorted = split(state, pending, cards)
      if (!sorted || sorted.picked.length !== 1) return 'Keep one of the cards you were shown.'
      const next = withPlayer(state, pending.seat, (player) => ({ draw: sorted.below, discards: [...player.discards, ...sorted.others] }))
      return { state: takeIn(next, pending.seat, sorted.picked), cards: sorted.others.length }
    },
  },
  'high-priestess': {
    play: 'alone',
    problem: needsDeck,
    use: lookAt('high-priestess', 3, 'discard-any'),
    answer: discardPicked,
  },
  empress: { play: 'on-or-with', card: (card) => (card.rank === 'Q' ? 3 : isNumber(card) ? -2 : 0) },
  emperor: { play: 'on-or-with', card: (card) => (card.rank === 'K' ? 3 : isNumber(card) ? -3 : 0) },
  hierophant: suit('swords'),
  lovers: suit('pentagrams'),
  chariot: suit('cups'),
  strength: { play: 'on-or-with', clears: true, card: () => 2 },
  hermit: { play: 'on-or-with', highCardOnly: true, doubles: true },
  'wheel-of-fortune': {
    play: 'alone',
    endsTurn: true,
    use: (state, seat) => withPlayer(state, seat, ({ extraDraws }) => ({ extraDraws: extraDraws + 3 })),
  },
  justice: {
    play: 'alone',
    problem: needsRank,
    use: (state, seat) => ({ ...state, pending: { type: 'rank', tarot: 'justice', seat } }),
    answer(state, { seat }, { rank }) {
      if (!rank || !holdsRank(state, seat, rank)) return 'Pick a rank from your hand.'
      const givers = state.inRound.filter((other) => other !== seat)
      const given = givers.flatMap((other) => state.players[other].hand.filter(hasRank(rank)).map((card) => handOver(card, other, seat)))
      const players = state.players.map((player, other) => {
        return givers.includes(other) ? { ...player, hand: player.hand.filter((card) => !hasRank(rank)(card)) } : player
      })
      return { state: takeIn({ ...state, players }, seat, given), cards: given.length, rank }
    },
  },
  'hanged-man': {
    play: 'player',
    use: lookAt('hanged-man', 5, 'discard-any'),
    answer: discardPicked,
  },
  death: {
    play: 'alone',
    use: (state, seat) => withPlayer(state, seat, ({ discardsLeft }) => ({ discardsLeft: discardsLeft + 1 })),
  },
  temperance: {
    play: 'alone',
    problem: (view) => (view.tarotsToDraw === 0 ? 'Your Tarot deck is empty.' : null),
    use: (state, seat) => drawTarots(state, seat, 2),
  },
  devil: { play: 'on', burnsFaces: true, hand: (_, { burned = 0 }) => -5 * burned },
  tower: { play: 'alone', problem: needsDeck, use: draws(2) },
  star: suit('wands'),
  moon: { play: 'on', hand: (cards) => -2 * new Set(cards.flatMap((card) => card.suit ?? [])).size },
  sun: {
    play: 'alone',
    problem: needsRank,
    use: (state, seat) => ({ ...state, pending: { type: 'rank', tarot: 'sun', seat } }),
    answer(state, { seat }, { rank }) {
      if (!rank || !holdsRank(state, seat, rank)) return 'Pick a rank from your hand.'
      const gone = hasRank(rank)
      let cards = 0
      const players = state.players.map((player, other) => {
        if (!state.inRound.includes(other)) return player
        const lost = player.hand.filter(gone)
        cards += lost.length
        return { ...player, hand: player.hand.filter((card) => !gone(card)), discards: [...player.discards, ...lost.map(open)] }
      })
      return { state: { ...state, players }, cards, rank }
    },
  },
  judgement: { play: 'on', hand: () => -6 },
  world: { play: 'on-or-with', highCardOnly: true, reaches: true, card: (card, { rank }) => (rank && card.rank === rank ? 5 : 0) },
}
