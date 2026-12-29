import { isJoker } from '../../../engine/cards'
import type { TableCard } from '../cards'
import type { ConstellationId } from '../constellations'
import { LONE_JOKER, rankPoints } from '../hands'
import type { TarokerView } from '../view'

/*
 * What a bot has to know about a Constellation beyond what its hands are worth. Most need nothing here: the scores
 * already say it all.
 */

interface SkySense {
  /** What throwing these cards away costs. */
  tossCost?: (view: TarokerView, cards: TableCard[]) => number
  /** It is better to throw something away now, whatever they hold. */
  waits?: (view: TarokerView) => boolean
  /** How many of the cards someone keeps go anyway at the end of their turn. */
  loses?: number
}

/** A discard gives up a whole turn, and here nobody knows how many there will be. */
const LOST_TURN = 15

export const SKY_SENSE: Partial<Record<ConstellationId, SkySense>> = {
  'aries-rising': { loses: 3 },
  'aries-ascended': { loses: Infinity },
  'sagittarius-ascended': { tossCost: () => LOST_TURN },
  // Half of what the cards are worth is lost.
  mars: { tossCost: (_, cards) => cards.reduce((sum, card) => sum + (isJoker(card) ? LONE_JOKER : rankPoints(card.rank)), 0) / 2 },
  // Ten cards come on the fifth turn, so the last hand waits for them.
  supernova: { waits: ({ players, you }) => players[you].handsLeft === 1 && players[you].discardsLeft > 0 && players[you].turns < 5 },
}
