import type { Feeling } from '../../engine/reactions'
import type { TarokerView } from './view'

/** Points that are worth a word. */
const BIG = 90

/** What a computer player might feel about what has happened in between. Both are what somebody who only watches sees. */
export function feelingsAbout(before: TarokerView, { log, players, turn, phase }: TarokerView, at: number): Feeling[] {
  const feel = (mood: Feeling['mood'], odds: number): Feeling => ({ at, mood, odds })
  const begins = phase === 'playing' && turn === at && before.turn !== at ? [feel('think', 0.04)] : []
  return [...log.slice(before.log.length).flatMap((entry): Feeling[] => {
    switch (entry.type) {
      case 'play': {
        const last = players[entry.seat].played.at(-1)
        if (!last || last.faceDown || last.total < BIG) return []
        return [entry.seat === at ? feel('big', 0.35) : feel('shock', 0.1)]
      }
      case 'tarot': {
        const whose = entry.at ?? entry.on?.seat
        if (whose === undefined || whose === entry.seat) return []
        if (whose === at) return [feel('lost', 0.3)]
        return entry.seat === at ? [feel('kill', 0.25)] : []
      }
      case 'roundEnd':
        return [entry.winners.includes(at) ? feel('win', 0.5) : feel('lose', 0.25)]
      default:
        return []
    }
  }), ...begins]
}
