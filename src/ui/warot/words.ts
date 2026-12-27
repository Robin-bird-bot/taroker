import { isJoker, type PlayingCard } from '../../engine/cards'
import type { FightEntry, Side } from '../../games/warot/log'
import type { WarotView } from '../../games/warot/view'
import { playingCardName } from '../cards/catalogue'

/** By seat: you purple, Ash orange. */
export const COLORS = ['#b98aff', '#e8843c']

const LANE_NAMES = ['left', 'middle', 'right']
/** "left lane". With four lanes there is no middle, so they are numbered. */
export const laneName = (lane: number, count: number) => (count === 3 ? `${LANE_NAMES[lane]} lane` : `lane ${lane + 1}`)

/** "a Joker", "the 3 of Cups". */
export const theCard = (card: PlayingCard | null) => (card === null ? 'a Hidden card' : isJoker(card) ? 'a Joker' : `the ${playingCardName(card)}`)
export const capital = (text: string) => text && text[0].toUpperCase() + text.slice(1)

export const lastFight = (view: WarotView) => view.log.findLast((entry): entry is FightEntry => entry.type === 'fight')

/** What just happened between two cards: "Jack of Wands beats 3 of Swords". */
export function fightText({ winner, sides, shield, tie, how }: FightEntry): string {
  if (shield) return shield.broke ? 'The shield broke' : 'The shield held'
  if (tie || winner === 'tie') return tie === 'die' ? 'A tie, both died' : 'A tie, both stayed'
  const name = ({ card }: Side) => (card ? playingCardName(card) : 'a Hidden card')
  const [attacker, defender] = how === 'lash-out' ? ['Lash Out', name(sides[1])] : sides.map(name)
  return capital(winner === 'attacker' ? `${attacker} beats ${defender}` : `${defender} beats ${attacker}`)
}

/** Why the round or the game is over. */
export function endReason({ winner, champion, phase, players, you }: WarotView): string {
  const has = (seat: number, what: string) => `${players[seat].name} ${seat === you ? 'have' : 'has'} ${what}`
  if (phase === 'gameOver') return champion === null ? 'Both sides are out of cards' : has(1 - champion, 'no cards left')
  return winner === null ? 'Both sides lost their last card' : has(1 - winner, 'no cards in play')
}
