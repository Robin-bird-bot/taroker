import { isJoker, type Rank } from '../../../engine/cards'
import { shuffle } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { goBlind } from '../burdens'
import { receive } from '../burdens/stacks'
import { isBlind, keyOf, nameOf, type TableCard } from '../cards'
import { drawCards, takeIn, throwOut, worksFor } from '../drawing'
import { LONE_JOKER, rankPoints } from '../hands'
import { swap } from '../rituals/onTheTable'
import { changeByBurdens } from '../scoring'
import { noteTarot, tarotOf, withPlayer, type TarokerState } from '../state'
import { themeOf, type THEMED_TAROTS } from '../themes'
import type { TarotEffect } from './effect'
import { ask, changeHand, changeTarot, giveUp, handOf, landedOf, purge, putUnder, settlePoints } from './onHand'
import { twoSuits } from './parts'

/* Plagued Tarots: they rot hands and dig through discards. They leave Infected behind. */

const isRich = (card: TableCard) => !isBlind(card) && !isJoker(card) && rankPoints(card.rank) > 5
const rankOf = (card: TableCard, as?: { rank?: Rank }) => (isJoker(card) ? as?.rank : card.rank)

/** What a card in someone's hand is worth right now, with what Burdens did to it. */
function valueOf(state: TarokerState, seat: Seat, card: TableCard): number {
  const { change, isAsh } = changeByBurdens(card, state.players[seat].burdens, worksFor(state, seat))
  return isAsh ? 0 : Math.max(0, (isJoker(card) ? LONE_JOKER : rankPoints(card.rank)) + change)
}

/** Takes the newest cards of the discard pile. */
function dig(state: TarokerState, seat: Seat, count: number): [TarokerState, TableCard[]] {
  const { discards } = state.players[seat]
  const left = discards.length - count
  const next = withPlayer(state, seat, () => ({ discards: discards.slice(0, left) }))
  return [{ ...next, soFar: { ...next.soFar, discards: Math.min(next.soFar.discards, left) } }, discards.slice(left).reverse()]
}

/** Plagued Hermit: one card more, from the discard pile or from the deck. Only discards from before this turn count. */
function scavenge(state: TarokerState, seat: Seat, from: 'discard' | 'draw'): TarokerState {
  if (from === 'draw') {
    const held = state.players[seat].hand.map(nameOf)
    return goBlind(drawCards(state, seat, 1), seat, (card) => !held.includes(nameOf(card)), false)
  }
  const at = state.soFar.discards - 1
  const card = state.players[seat].discards[at]
  const next = withPlayer(state, seat, ({ discards }) => ({ discards: discards.filter((each) => each !== card) }))
  return takeIn({ ...next, soFar: { ...next.soFar, discards: at } }, seat, [card])
}

export const PLAGUED: Record<(typeof THEMED_TAROTS)['plagued'][number], TarotEffect> = {
  'plagued-justice': {
    play: 'on-or-with',
    card: twoSuits('cups', 'pentagrams'),
    lands: (state, { by }) => {
      const hands = state.players.reduce((sum, { played }) => sum + played.length, 0)
      return drawCards(noteTarot(state, by, 'plagued-justice', hands), by, hands)
    },
  },
  'plagued-hermit': {
    play: 'on-or-with',
    card: () => -2,
    lands: (state, { by }) => withPlayer(state, by, ({ lasting }) => ({ lasting: [...lasting, 'plagued-hermit'] })),
    drewUp(state, seat) {
      const ways = [...(state.soFar.discards > 0 ? ['discard'] : []), ...(state.players[seat].draw.length > 0 ? ['draw'] : [])] as ('discard' | 'draw')[]
      if (ways.length === 1) return scavenge(state, seat, ways[0])
      return ask(state, { by: seat, held: 'plagued-hermit' }, 'offer', ways)
    },
    shows: ({ players, soFar }, { seat }) => players[seat].discards.slice(soFar.discards - 1, soFar.discards),
    picked: (state, { seat }, [from]) => noteTarot(scavenge(state, seat, from as 'discard' | 'draw'), seat, 'plagued-hermit', 1),
  },
  'plagued-priestess': {
    play: 'on-or-with',
    fits: (_, { count }) => (count === 0 ? 'You have no cards to put there.' : null),
    lands: (state, at) => ask(state, at, 'hand', state.players[at.by].hand.map(keyOf), [1, 4]),
    picked(state, pending, picks) {
      const at = landedOf(pending)
      const [next, cards] = putUnder(state, at, picks)
      const value = cards.reduce((sum, card) => sum + valueOf(state, pending.seat, card), 0)
      return noteTarot(settlePoints(next, at, 0 - value), pending.seat, 'plagued-priestess', cards.length, { points: 0 - value })
    },
  },
  'plagued-world': {
    play: 'on-or-with',
    mine: true,
    needsSight: true,
    fits: (_, { cards }) => (cards.length < 2 ? 'It needs a hand of two cards or more.' : null),
    lands(state, { by, on }) {
      const next = giveUp(state, on)
      const { usedTarots, tarotDeck } = next.players[by]
      const back = usedTarots.filter((held) => themeOf(tarotOf(held)) === 'plagued')
      const [deck, seed] = shuffle([...tarotDeck, ...back], next.seed)
      const ready = withPlayer({ ...next, seed }, by, () => ({ usedTarots: usedTarots.filter((held) => !back.includes(held)), tarotDeck: deck }))
      return noteTarot(drawCards(ready, by, 3), by, 'plagued-world', back.length)
    },
  },
  'plagued-devil': {
    play: 'alone',
    problem: ({ hand, discards }) => (discards.length === 0 ? 'Your discard pile is empty.' : hand.some(isRich) ? null : 'You need a card above 5.'),
    use: (state, seat, _, held) => ask(state, { by: seat, held }, 'hand', state.players[seat].hand.filter(isRich).map(keyOf)),
    picked(state, { seat }, [key]) {
      const { hand, discards } = state.players[seat]
      const card = hand.find((each) => keyOf(each) === key)!
      const [next, back] = dig(state, seat, Math.min(discards.length, isJoker(card) ? 0 : rankPoints(card.rank) - 5))
      return noteTarot(takeIn(throwOut(next, seat, [key], false), seat, back), seat, 'plagued-devil', back.length)
    },
  },
  'plagued-chariot': {
    play: 'on-or-with',
    hand: () => 5,
    lands(state, at) {
      const { seat } = at.on
      if (state.players[seat].burdens.length > 0) return state
      return receive(changeTarot(state, at, () => ({ stays: true })), seat, 'plagued', 1)
    },
  },
  'plagued-death': {
    play: 'on-or-with',
    mine: true,
    lands(state, { by, on }) {
      const ranks = handOf(state, on)!.cards.flatMap(({ card }) => (isJoker(card) ? [] : [card.rank]))
      const [next, count] = purge(giveUp(state, on), state.inRound, ({ card }) => !isJoker(card) && ranks.includes(card.rank))
      return noteTarot(next, by, 'plagued-death', count)
    },
  },
  'plagued-fool': {
    play: 'on-or-with',
    lands: (state, at) => ask(state, at, 'table', handOf(state, at.on)!.cards.filter(({ card }) => !card.stand).map(({ card }) => keyOf(card))),
    picked(state, pending, [key]) {
      const at = landedOf(pending)
      const old = handOf(state, at.on)!.cards.find(({ card }) => keyOf(card) === key)!
      const rank = rankOf(old.card, old.as)
      const fool: TableCard = { joker: 1, extra: state.log.length, stand: true }
      let next = changeHand(state, at.on, ({ cards }) => ({ cards: cards.map((each) => (each === old ? { card: fool, points: 0, as: rank ? { rank } : {} } : each)) }))
      next = withPlayer(next, at.on.seat, ({ discards }) => ({ discards: [...discards, old.card] }))
      return noteTarot(changeTarot(next, at, () => ({ pick: keyOf(fool) })), pending.seat, 'plagued-fool', 1, { at: at.on.seat, ...(rank && { rank }) })
    },
    options: ({ hand, players, you }) =>
      hand.flatMap((card) =>
        players[you].played.flatMap(({ cards }, index) =>
          cards.flatMap((each, i) => (each.card.stand && !isJoker(card) && each.as?.rank === card.rank ? [{ cards: [keyOf(card)], on: { seat: you, hand: index, card: i } }] : [])),
        ),
      ),
    power(state, seat, { cards: [key], on }) {
      const { id, tarots, cards } = state.players[seat].played[on!.hand]
      const fool = cards[on!.card!].card
      const [next] = swap(state, seat, key, { ...on!, card: on!.card! })
      const tarot = tarots.find(({ pick }) => pick === keyOf(fool))
      if (!tarot) return next
      const freed = changeHand(next, { seat, id }, () => ({ tarots: tarots.filter((each) => each !== tarot) }))
      return noteTarot(withPlayer(freed, tarot.by, ({ tarots: held }) => ({ tarots: [...held, tarot.held] })), seat, 'plagued-fool', 0, { at: tarot.by })
    },
  },
}
