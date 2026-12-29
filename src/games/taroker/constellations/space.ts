import { RANKS, SUITS } from '../../../engine/cards'
import type { ConstellationEffect } from './effect'
import { burst, payTarotsFor, randomSuits, stealTarots, tax } from './moments'
import { reversed } from './risen'

const EVERY = 99
/** What the deck is made of under Pluto. */
const SMALL = RANKS.slice(1, 5)

export const PLANETS = {
  'black-hole': { holds: 3 },
  'blood-moon': { toll: 100 },
  uranus: { rolls: 20, worth: (_, __, { roll }) => roll },
  neptune: { holds: 5, times: (_, cards) => (cards.length >= 4 ? 4 : 1) },
  jupiter: { holds: 12, reading: { straights: { from: 5, to: RANKS.length }, flushes: { from: 5, to: EVERY } } },
  saturn: { extraTarots: 1, tarotsTimes: 2 },
  mars: { discards: 6, thrown: (state, seat, cards) => tax(state, seat, cards, 2) },
  // Shifted from suit to suit, so that there are as many of each rank.
  pluto: { turnsDeck: ({ suit, rank }) => ({ suit, rank: SMALL[(RANKS.indexOf(rank) + SUITS.indexOf(suit)) % SMALL.length] }) },
  venus: { worth: ({ rank }) => rank && reversed(rank) },
  mercury: { turnStarts: randomSuits },
  comet: { plays: 1, discards: 5, victories: 2 },
  supernova: { holds: 3, turnStarts: (state, seat) => burst(state, seat, 5, 10) },
} satisfies Record<string, ConstellationEffect>

export const ANOMALIES = {
  invasion: { roundEnds: (state) => state.winners.reduce((next, seat) => stealTarots(next, seat, 3), state) },
  aurora: { victories: 2 },
  'false-star': { nobodyWins: true, roundEnds: (state, scores) => state.inRound.reduce((next, seat) => payTarotsFor(next, seat, scores[seat], 40), state) },
  eclipse: { noTarots: true, noRituals: true },
  'super-moon': { worth: () => 10 },
  'micro-moon': { worth: () => 1 },
} satisfies Record<string, ConstellationEffect>
