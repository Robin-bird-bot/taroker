import type { Seat } from '../../../engine/turns'
import type { TableCard } from '../cards'
import type { Burden, TarokerState } from '../state'

/**
 * What a Burden does, as pieces that join in at certain moments. Each uses only the pieces it needs. What happens to
 * a card is written on the card, in its `marks`, and stays there until the decks are shuffled.
 */
export interface BurdenEffect {
  /** How likely it is to do something to a card each turn, with 1 stack, 2 stacks and so on. From 0 to 1. */
  odds?: readonly number[]
  /** At the start of a player's turn, what the marks on their cards do. Also when they do not have this Burden. */
  goesOn?: (state: TarokerState, seat: Seat, burden: Burden | undefined) => TarokerState
  /** At the start of the turn of whoever has it. */
  strikes?: (state: TarokerState, seat: Seat, burden: Burden) => TarokerState
  /** What a card is worth more because of it, and what it loses. A card that is protected loses nothing. */
  gives?: (card: TableCard, burden: Burden | undefined) => number
  takes?: (card: TableCard, points: number) => number
  /**
   * The card once this Burden has been cured: what it took is given back, and what it gave stays. A card that `lies` in
   * a hand on the table also keeps the face it was played with, so that a cure never breaks up a hand.
   */
  heals: (card: TableCard, lies: boolean) => TableCard
}
