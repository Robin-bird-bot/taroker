import { RANKS, type Rank } from '../../../engine/cards'
import { isFace, type CardFacts } from '../cards'
import { rankPoints } from '../hands'
import { hands, ranks, suits, worth } from './basic'
import type { ConstellationEffect } from './effect'
import { balance, copyCards, drawLater, dropAll, grantWish, grow, playByItself, playMoreTurns, randomCards, shed, shiftRanks, sword, swordTargets, turnOld, wishLater } from './moments'

/* The stronger ones. An Ascended Constellation is not twice its Rising one: each has a rule of its own. */

const LOW: Rank[] = ['2', '3', '4', '5', '6', '7']
const FACES: Rank[] = ['J', 'Q', 'K']
const isJackOrAce = ({ rank }: CardFacts) => rank === 'J' || rank === 'A'
const isQueen = ({ rank }: CardFacts) => rank === 'Q'
const isKing = ({ rank }: CardFacts) => rank === 'K'
const suitsIn = (cards: CardFacts[]) => new Set(cards.flatMap(({ suit }) => suit ?? [])).size
const isStraight = (hand: string) => hand === 'straight' || hand === 'straight-flush' || hand === 'royal-flush'
/** Kings are worth 20, and everything else beside one is worth 1. */
const kingsRule = (card: CardFacts, hand: CardFacts[]) => (isKing(card) ? 20 : hand.some(isKing) ? 1 : undefined)

export const RISING = {
  'ursa-major-rising': worth(0, ...LOW),
  'ursa-minor-rising': worth(0, ...FACES),
  'orion-rising': { ...ranks(5, 'J', 'A'), handPlayed: (state, seat, _, cards) => (cards.some(isJackOrAce) ? grow(state, seat, 1) : state) },
  'canis-major-rising': { fewSuits: true, hand: (_, cards) => (suitsIn(cards) <= 2 ? 6 : 0) },
  'centaurus-rising': { extraPlays: 2 },
  'lyra-rising': { extraCards: 4 },
  'bootes-rising': { sees: () => 2, chosen: dropAll },
  'cassiopeia-rising': { ...worth(20, 'Q'), special: ['Q'], addIn: (_, hand) => (hand.some(isQueen) ? 0 : -5) },
  'andromeda-rising': { hand: (_, __, { wins }) => -5 * wins },
  'pegasus-rising': worth(30, 'A'),
  'crux-rising': { tarotsBack: 'round' },
  'hydrus-rising': { reading: { straights: { from: 4, to: 8 } } },
  'monoceros-rising': { turnEnds: playByItself },
  'aries-rising': { turnEnds: (state, seat) => shed(state, seat, 3), chosen: dropAll },
  'pisces-rising': { ...hands(10, 'pair', 'two-pair'), handPlayed: (state, seat, hand) => (hand === 'pair' || hand === 'two-pair' ? drawLater(state, seat, 4) : state) },
  'aquarius-rising': worth(13, '2', '3', '4'),
  'capricornus-rising': { ...suits({ cups: 4 }), turnStarts: turnOld('swords', 'cups') },
  'sagittarius-rising': { options: swordTargets, use: sword },
  'scorpius-rising': suits({ wands: 10, pentagrams: 5, swords: -10, cups: -10 }),
  'virgo-rising': { handPlayed: (state, seat, hand) => (hand === 'pair' ? wishLater(state, seat) : state), chosen: grantWish },
  'libra-rising': { target: 60 },
  'leo-rising': { worth: kingsRule, special: ['K'] },
  'cancer-rising': { turnStarts: (state, seat) => copyCards(state, seat, 2) },
  'gemini-rising': { allows: (hand, _, { kind }) => kind === null || kind === hand },
  'taurus-rising': { lastHand: 10 },
} satisfies Record<string, ConstellationEffect>

export const ASCENDED = {
  'ursa-major-ascended': { ...worth(-5, ...LOW), below: true },
  'ursa-minor-ascended': { ...worth(-5, ...FACES), below: true },
  'orion-ascended': { ...ranks(5, 'J', 'A'), handPlayed: (state, seat, _, cards) => grow(state, seat, cards.filter(isJackOrAce).length) },
  'canis-major-ascended': { extraCards: 4, allows: (hand) => hand === 'flush' || hand === 'straight-flush' || hand === 'royal-flush' },
  'centaurus-ascended': { extraPlays: 2, discards: 0 },
  'lyra-ascended': { extraCards: 2, grows: 2 },
  'bootes-ascended': { sees: (count) => count, chosen: dropAll },
  'cassiopeia-ascended': { ...worth(20, 'Q'), handPlayed: (state, seat, _, cards) => (cards.some(isQueen) ? playMoreTurns(state, seat, 4) : state) },
  'andromeda-ascended': { slots: ({ wins }) => -wins },
  'pegasus-ascended': { ...worth(0, 'A'), special: ['A'], times: (_, cards) => (cards.some(({ rank }) => rank === 'A') ? 2 : 1) },
  'crux-ascended': { tarotsBack: 'turn' },
  'hydrus-ascended': { reading: { straights: { from: 4, to: RANKS.length } }, handPlayed: (state, seat, hand) => (isStraight(hand) ? grow(state, seat, 3) : state) },
  'monoceros-ascended': {
    addIn: ({ rank, suit }, _, { highCards }) =>
      highCards.reduce((sum, high) => sum + (rank !== undefined && high.rank === rank ? 20 : 0) + (suit !== undefined && high.suit === suit ? 10 : 0), 0),
  },
  'aries-ascended': { turnEnds: (state, seat) => shed(state, seat, Infinity) },
  'pisces-ascended': { goesOn: (hand) => hand === 'pair', allows: (hand, [{ rank }], around) => hand !== 'pair' || rank === undefined || !around.ranks.includes(rank) },
  'aquarius-ascended': { turnStarts: shiftRanks({ swords: 1, cups: 1, pentagrams: -1, wands: -1 }) },
  'capricornus-ascended': { ...suits({ cups: 5 }), onlySuits: ['swords', 'cups'] },
  'sagittarius-ascended': { race: 100 },
  'scorpius-ascended': { ...suits({ wands: 20 }), turnStarts: turnOld('wands', 'cups') },
  'virgo-ascended': { reading: { neighbors: true }, times: (hand) => (hand === 'pair' ? 4 : 1) },
  'libra-ascended': { judges: (state, seat) => balance(state, seat, ['cups', 'swords'], 50) },
  'leo-ascended': { worth: kingsRule, special: ['K'], addIn: (card, hand) => (isKing(card) ? 5 * (hand.filter(isFace).length - 1) : 0) },
  'cancer-ascended': { turnStarts: (state, seat) => randomCards(state, seat, 7) },
  'gemini-ascended': { allows: (hand, _, { kind }) => kind === null || kind === hand, handPlayed: (state, seat) => grow(state, seat, 3) },
  'taurus-ascended': { lastHand: 10, grows: 1 },
} satisfies Record<string, ConstellationEffect>

/** What Venus makes of a rank: they count the other way round, and Aces stay what they are. */
export const reversed = (rank: Rank) => (rank === 'A' ? rankPoints('A') : rankPoints(RANKS[RANKS.length - RANKS.indexOf(rank)]))
