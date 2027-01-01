import { isJoker, SUITS, type Suit } from '../../../engine/cards'
import { shuffle } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { keyOf, open, type TableCard } from '../cards'
import { takeIn, throwOut } from '../drawing'
import { noteTarot, withPlayer, type HeldTarot, type TarokerState, type TarotPick } from '../state'
import type { THEMED_TAROTS } from '../themes'
import type { Landed, TarotEffect } from './effect'
import { ask, changeHand, changeTarot, handOf, landedOf, oneOf, purge, rivalsOf, rob, settlePoints, trade } from './onHand'
import { needsDeck, twoSuits } from './parts'

/* Hexed Tarots: big plays and big failures. They leave Cursed behind. */

/** How many Tarots Hexed Emperor puts in order. */
const ORDERED = 5
/** The top card of a draw pile, taken off it, and whether it has the suit that was guessed. A Joker is every suit. */
function guess(state: TarokerState, seat: Seat, suit: Suit): { next: TarokerState; card: TableCard; isRight: boolean } {
  const [card] = state.players[seat].draw
  return { next: withPlayer(state, seat, ({ draw }) => ({ draw: draw.slice(1) })), card, isRight: isJoker(card) || card.suit === suit }
}
const hasDeck = (state: TarokerState, seat: Seat) => state.players[seat].draw.length > 0

/** Hexed Hanged Man. `memo` holds the card that is at stake and then everything drawn so far. */
const bet = {
  guess: (state: TarokerState, at: Landed, memo: string[]) => (hasDeck(state, at.by) ? ask(state, at, 'suits', [...SUITS], [1, 1], { step: 'guess', memo }) : state),
  loseCard: (state: TarokerState, at: Landed, key: string) => {
    const lost = handOf(state, at.on)!.cards.find(({ card }) => keyOf(card) === key)
    return noteTarot(purge(state, [at.on.seat], (each) => each === lost)[0], at.by, 'hexed-hanged-man', 1, { at: at.on.seat })
  },
  picked(state: TarokerState, pending: TarotPick, [pick]: string[]): TarokerState {
    const { seat, step, memo } = pending
    const at = landedOf(pending)
    if (step === 'bet') return bet.guess(state, at, [pick])
    if (step === 'more') return pick === 'again' ? bet.guess(state, at, memo) : state
    const [stake, ...drawn] = memo
    const kept = drawn.filter((key) => state.players[seat].hand.some((card) => keyOf(card) === key))
    if (step === 'lose') return pick === 'bet' ? bet.loseCard(state, at, stake) : throwOut(state, seat, kept, false)
    const { next, card, isRight } = guess(state, seat, pick as Suit)
    const say = (after: TarokerState, cards: TableCard[]) => noteTarot(after, seat, 'hexed-hanged-man', cards.length, { suit: pick as Suit, isRight, own: { cards } })
    if (isRight) {
      const more = next.players[seat].draw.slice(0, 1)
      const won = [card, ...more]
      const after = say(takeIn(withPlayer(next, seat, ({ draw }) => ({ draw: draw.slice(1) })), seat, won), won)
      return hasDeck(after, seat) ? ask(after, at, 'offer', ['again', 'stop'], [1, 1], { step: 'more', memo: [...memo, ...won.map(keyOf)] }) : after
    }
    const after = say(withPlayer(next, seat, ({ discards }) => ({ discards: [...discards, card] })), [card])
    return kept.length > 0 ? ask(after, at, 'offer', ['bet', 'drawn'], [1, 1], { step: 'lose', memo }) : bet.loseCard(after, at, stake)
  },
}

export const HEXED: Record<(typeof THEMED_TAROTS)['hexed'][number], TarotEffect> = {
  'hexed-justice': {
    play: 'on-or-with',
    card: twoSuits('swords', 'pentagrams'),
    lands(state, { by, on }) {
      const count = handOf(state, on)!.cards.filter(({ card }) => !isJoker(card) && (card.suit === 'cups' || card.suit === 'wands')).length
      let lost = 0
      for (; lost < count; lost++) {
        const rivals = rivalsOf(state, by).filter((seat) => state.players[seat].hand.length > 0)
        if (rivals.length === 0) break
        const [rival, seed] = oneOf(rivals, state.seed)
        const [card, next] = oneOf(state.players[rival].hand, seed)
        ;[state] = rob({ ...state, seed: next }, [rival], (each) => each === card)
      }
      return noteTarot(state, by, 'hexed-justice', lost)
    },
  },
  'hexed-moon': {
    play: 'on-or-with',
    lands: (state, at) => ask(state, at, 'table', handOf(state, at.on)!.cards.filter(({ card }) => !isJoker(card)).map(({ card }) => keyOf(card))),
    picked: (state, pending, [pick]) => noteTarot(changeTarot(state, landedOf(pending), () => ({ pick })), pending.seat, 'hexed-moon', 1),
    card({ suit }, { pick }, { cards, faces, key }) {
      if (pick === undefined) return 0
      if (key === pick) return 8
      const chosen = faces[cards.findIndex((card) => keyOf(card) === pick)]
      return suit !== undefined && suit === chosen?.suit ? -5 : 0
    },
  },
  'hexed-hierophant': {
    play: 'on-or-with',
    mine: true,
    late(state, at) {
      const cards = handOf(state, at.on)!.cards.filter(({ card }) => !isJoker(card) && (card.suit === 'swords' || card.suit === 'pentagrams'))
      const most = Math.min(cards.length, state.players[at.by].hand.length)
      return most > 0 ? ask(state, at, 'table', cards.map(({ card }) => keyOf(card)), [0, most], { step: 'table' }) : state
    },
    picked(state, pending, picks) {
      const { seat, step, memo } = pending
      const at = landedOf(pending)
      if (step === 'table') return ask(state, at, 'hand', state.players[seat].hand.map(keyOf), [picks.length, picks.length], { step: 'hand', memo: picks })
      return noteTarot(trade(state, at.on, memo, picks), seat, 'hexed-hierophant', picks.length)
    },
  },
  'hexed-magician': {
    play: 'alone',
    problem: (view) => (view.players[view.you].cardsInHand === 0 ? 'You have no cards to discard.' : needsDeck(view)),
    use(state, seat, _, held) {
      const next = throwOut(state, seat, state.players[seat].hand.map(keyOf), false)
      // Tome of Escape can draw the last cards for those that were thrown away. Then there is nothing to guess.
      return hasDeck(next, seat) ? ask(next, { by: seat, held }, 'suits', [...SUITS], [1, 1], { step: 'first' }) : next
    },
    picked(state, { seat, held, step }, picks) {
      const { next, card, isRight } = guess(state, seat, picks[0] as Suit)
      const after = noteTarot(takeIn(next, seat, [card]), seat, 'hexed-magician', 1, { suit: picks[0] as Suit, isRight, own: { cards: [card] } })
      // The first right guess leads to the second, and that one is the last.
      if ((isRight && step === 'second') || !hasDeck(after, seat)) return after
      return ask(after, { by: seat, held }, 'suits', [...SUITS], [1, 1], { step: isRight ? 'second' : step })
    },
  },
  'hexed-emperor': {
    play: 'alone',
    problem: ({ tarotsToDraw }) => (tarotsToDraw < 2 ? 'There is nothing to put in order.' : null),
    use(state, seat, _, held) {
      let { tarotDeck, usedTarots } = state.players[seat]
      let { seed } = state
      if (tarotDeck.length < 2) {
        let more: HeldTarot[]
        ;[more, seed] = shuffle(usedTarots, seed)
        ;[tarotDeck, usedTarots] = [[...tarotDeck, ...more], []]
      }
      const next = tarotDeck.slice(0, ORDERED)
      return ask(withPlayer({ ...state, seed }, seat, () => ({ tarotDeck, usedTarots })), { by: seat, held }, 'tarots', next, [next.length, next.length], { isOrder: true })
    },
    picked: (state, { seat }, picks) =>
      noteTarot(withPlayer(state, seat, ({ tarotDeck }) => ({ tarotDeck: [...(picks as HeldTarot[]), ...tarotDeck.slice(picks.length)] })), seat, 'hexed-emperor', picks.length),
  },
  'hexed-hanged-man': {
    play: 'on-or-with',
    fits: (view) => needsDeck(view),
    lands(state, at) {
      const cards = handOf(state, at.on)!.cards.filter(({ card }) => !card.stand)
      return hasDeck(state, at.by) ? ask(state, at, 'table', cards.map(({ card }) => keyOf(card)), [1, 1], { step: 'bet' }) : state
    },
    picked: bet.picked,
    // Whether to go on and what to lose depend on what you have drawn.
    shows: (state, { seat, of, memo }) => (of === 'offer' ? state.players[seat].hand.filter((card) => memo.slice(1).includes(keyOf(card))) : undefined),
  },
  'hexed-star': {
    play: 'on-or-with',
    lateOrder: 1,
    late(state, at) {
      const { hand } = handOf(state, at.on)!
      const same = state.inRound.flatMap((seat) => state.players[seat].played.filter((each) => each.hand === hand && !(seat === at.on.seat && each.id === at.on.id)).map(({ id }) => ({ seat, id })))
      if (same.length === 0) return noteTarot(settlePoints(state, at, 10), at.by, 'hexed-star', 0, { points: 10 })
      const next = same.reduce((now, on) => changeHand(now, on, ({ hits = [] }) => ({ hits: [...hits, { tarot: 'hexed-star', points: -5 }] })), state)
      return noteTarot(next, at.by, 'hexed-star', 0, { points: -5 })
    },
  },
  'hexed-fool': {
    play: 'alone',
    use: (state, seat) => takeIn(state, seat, [{ joker: 2, extra: state.log.length, made: 'hexed-fool' }]),
    cardPlayed(state, on, key) {
      const played = handOf(state, on)?.cards.find(({ card }) => keyOf(card) === key)
      if (!played) return state
      const { made: _, ...card } = open(played.card)
      const next = changeHand(state, on, ({ cards }) => ({ cards: cards.map((each) => (each === played ? { ...each, card } : each)) }))
      const rank = played.as?.rank
      if (!rank) return next
      const rivals = rivalsOf(state, on.seat)
      const [robbed, held] = rob(next, rivals, (each) => !isJoker(each) && each.rank === rank)
      const [purged, lying] = purge(robbed, rivals, ({ card: each }) => !isJoker(each) && each.rank === rank)
      return noteTarot(purged, on.seat, 'hexed-fool', held + lying, { rank })
    },
  },
}
