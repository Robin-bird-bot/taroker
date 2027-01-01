import { isJoker, type PlayingCard } from '../../engine/cards'
import type { Feeling } from '../../engine/reactions'
import { strength } from './cards'
import type { LogEntry, Shown } from './log'

/** A card that hurts to lose. */
const isDear = (card: PlayingCard | null) => card !== null && (isJoker(card) || card.rank === 'A' || strength(card.rank) >= 11)

/** What a computer player might feel about all this. `log`: only what everybody saw of it, as somebody who watches is told. */
export function feelingsAbout(log: LogEntry[], at: number): Feeling[] {
  const feel = (mood: Feeling['mood'], odds: number): Feeling => ({ at, mood, odds })
  const died = (lost: Shown[]) =>
    lost.filter((one) => one.lost).map(({ seat, card }) => (seat === at ? feel('lost', isDear(card) ? 0.35 : 0.07) : feel('kill', isDear(card) ? 0.3 : 0.07)))
  return log.flatMap((entry): Feeling[] => {
    switch (entry.type) {
      case 'fight': {
        const [attacker] = entry.sides
        if (entry.mine || entry.kamikaze) return [feel('shock', 0.35)]
        if (attacker.seat === at && (entry.shield || entry.why === 'missed')) return [feel('shock', 0.15)]
        return died(entry.lost)
      }
      case 'felled':
      case 'blast':
      case 'reaped':
        return died(entry.lost)
      case 'cast':
        return entry.seat !== at && entry.hits.some(({ seat }) => seat === at) ? [feel('shock', 0.15)] : []
      case 'item':
        return [entry.seat === at ? feel('smug', 0.15) : feel('shock', 0.12)]
      case 'turn':
        return entry.seat === at ? [feel('think', 0.03)] : []
      case 'roundEnd':
        return entry.winner === null ? [] : [entry.winner === at ? feel('win', 0.5) : feel('lose', 0.45)]
      default:
        return []
    }
  })
}
