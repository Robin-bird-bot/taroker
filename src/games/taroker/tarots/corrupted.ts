import { isJoker } from '../../../engine/cards'
import { isBlind, keyOf, type CardFacts, type TableCard } from '../cards'
import { drawCards, drawRituals, worksFor } from '../drawing'
import { rankPoints } from '../hands'
import { handsFrom, type HandScore } from '../scoring'
import { noteTarot, withPlayer, type HandRef, type PlayedHand, type TarokerState } from '../state'
import type { THEMED_TAROTS } from '../themes'
import type { TarotEffect } from './effect'
import { ask, changeTarot, handOf, landedOf, putUnder, settlePoints, trade } from './onHand'
import { needsFreshTurn } from './parts'

/* Corrupted Tarots: they bend the rules. They leave Sanguine behind. */

const isDark = ({ suit }: CardFacts) => suit === 'cups' || suit === 'swords'
const countDark = (faces: CardFacts[], dark: boolean) => faces.filter((face) => face.suit !== undefined && isDark(face) === dark).length
const isRealJoker = (card: TableCard | undefined) => card !== undefined && isJoker(card) && !card.stand
/** All of a Joker's value, however much that is. */
const EVERYTHING = -1000

/** The best hand that cards of this player can make, with what their Rituals and Burdens do to it. */
const bestOf = (state: TarokerState, on: HandRef, cards: TableCard[]): HandScore | undefined =>
  handsFrom(cards, state.constellation, { works: worksFor(state, on.seat), burdens: state.players[on.seat].burdens, empress: handOf(state, on)?.empress })[0]
/** What one card adds to a hand, all in all. */
const shareOf = ({ steps }: HandScore, card: number) =>
  steps.reduce((sum, step) => sum + (step.type === 'card' && step.card === card ? step.points : step.type === 'effect' ? step.cards[card] : 0), 0)

/** The same hand on the table, now that its cards make something else. What it was joined from does not matter any more. */
function readAs({ parts, ...hand }: PlayedHand, made: HandScore, isOther: boolean): PlayedHand {
  return { ...hand, hand: made.hand, cards: made.cards, ...(parts && !isOther && { parts }) }
}

export const CORRUPTED: Record<(typeof THEMED_TAROTS)['corrupted'][number], TarotEffect> = {
  'corrupted-justice': {
    play: 'on-or-with',
    card: (card, _, { faces }) => (card.suit === undefined ? 0 : isDark(card) || countDark(faces, true) === countDark(faces, false) ? 2 : -2),
  },
  'corrupted-priestess': {
    play: 'on-or-with',
    mine: true,
    fits: (_, { count }) => (count === 0 ? 'You have no cards to swap.' : null),
    lands(state, at) {
      const cards = handOf(state, at.on)!.cards.filter(({ card }) => !card.stand)
      return ask(state, at, 'table', cards.map(({ card }) => keyOf(card)), [1, Math.min(4, state.players[at.by].hand.length)], { step: 'table' })
    },
    picked(state, pending, picks) {
      const { seat, step, memo } = pending
      const at = landedOf(pending)
      if (step === 'table') return ask(state, at, 'hand', state.players[seat].hand.map(keyOf), [picks.length, picks.length], { step: 'hand', memo: picks })
      const next = trade(state, at.on, memo, picks)
      const old = handOf(next, at.on)!
      // The one time that a hand is read again after it was played.
      const made = old.cards.some(({ card }) => card.stand) ? undefined : bestOf(next, at.on, old.cards.map(({ card }) => card))
      const isOther = made !== undefined && made.hand !== old.hand
      const read = made ? withPlayer(next, at.on.seat, ({ played }) => ({ played: played.map((hand) => (hand.id === at.on.id ? readAs(hand, made, isOther) : hand)) })) : next
      return noteTarot(isOther ? settlePoints(read, at, 10) : read, seat, 'corrupted-priestess', picks.length, isOther ? { points: 10 } : {})
    },
  },
  'corrupted-hanged-man': {
    play: 'alone',
    problem: needsFreshTurn,
    use: (state) => ({ ...state, soFar: { ...state.soFar, chain: [] } }),
  },
  'corrupted-tower': {
    play: 'on-or-with',
    mine: true,
    fits: (_, { left }) => (left.length === 0 ? 'You have no cards to build with.' : null),
    lands: (state, at) => ask(state, at, 'hand', state.players[at.by].hand.filter((card) => !isBlind(card)).map(keyOf), [0, 4]),
    picked(state, pending, picks) {
      if (picks.length === 0) return noteTarot(state, pending.seat, 'corrupted-tower', 0)
      const at = landedOf(pending)
      const cards = state.players[pending.seat].hand.filter((card) => picks.includes(keyOf(card)))
      const ways = handOf(state, at.on)!.cards.flatMap(({ card }) => {
        const made = isJoker(card) ? undefined : bestOf(state, at.on, [card, ...cards])
        return made ? [{ pick: keyOf(card), points: made.total - shareOf(made, made.cards.findIndex((each) => each.card === card)) }] : []
      })
      if (ways.length === 0) return 'Those make no hand with any card there.'
      const { pick, points } = ways.reduce((best, way) => (way.points > best.points ? way : best))
      return noteTarot(changeTarot(putUnder(state, at, picks)[0], at, () => ({ points, pick })), pending.seat, 'corrupted-tower', picks.length, { points })
    },
  },
  'corrupted-hierophant': {
    play: 'alone',
    use(state, seat, _, held) {
      const before = state.players[seat].rituals.length
      const next = drawRituals(state, seat, 3)
      const came = next.players[seat].rituals.slice(before).map(String)
      return ask(next, { by: seat, held }, 'rituals', came, [0, came.length])
    },
    picked(state, { seat }, picks) {
      const gone = picks.map(Number)
      const next = withPlayer(state, seat, ({ rituals, usedRituals }) => ({ rituals: rituals.filter((id) => !gone.includes(id)), usedRituals: [...usedRituals, ...gone] }))
      return drawCards(noteTarot(next, seat, 'corrupted-hierophant', gone.length * 2), seat, gone.length * 2)
    },
  },
  'corrupted-strength': { play: 'on-or-with', card: ({ rank }) => (rank === undefined || rank === 'A' ? 0 : 15 - 2 * rankPoints(rank)) },
  // It also cures them: see `hasTemperance` in `burdens/stacks.ts`.
  'corrupted-temperance': { play: 'on-or-with', mine: true, hand: (_, __, { burdens }) => 5 * burdens },
  'corrupted-fool': {
    play: 'on-or-with',
    needsSight: true,
    fits: (_, { cards }) => (cards.some(isRealJoker) ? null : 'That hand has no Joker.'),
    card({ suit }, _, { cards, faces, at }) {
      if (isRealJoker(cards[at])) return EVERYTHING
      if (suit === undefined) return 0
      return 5 * cards.filter((card, i) => isRealJoker(card) && (faces[i - 1]?.suit === suit || faces[i + 1]?.suit === suit)).length
    },
  },
}
