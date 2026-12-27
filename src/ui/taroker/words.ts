import { TAROTS } from '../../data'
import constellations from '../../data/constellations.json'
import type { HandScore, ScoreSource } from '../../games/taroker/hands'
import type { TarokerView } from '../../games/taroker/rules'
import { rankName, suitName } from '../cards/catalogue'

/** "a Flush", but "Two Pair" and "Three of a Kind" stand alone. */
export const withArticle = (hand: HandScore) => (/^(Two|Three|Four) /.test(hand.name) ? hand.name : `a ${hand.name}`)

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** What a Joker stands for: "Joker as Queen", or just "Joker" when it counts as a plain 10. */
export function jokerName(as: NonNullable<HandScore['cards'][number]['as']>): string {
  if (as.rank) return `Joker as ${rankName(as.rank)}${as.suit ? ` of ${suitName(as.suit)}` : ''}`
  return as.suit ? `Joker as ${suitName(as.suit)}` : 'Joker'
}

/** "+3" or "-3" */
export const signed = (points: number) => (points < 0 ? `-${-points}` : `+${points}`)
export const sourceName = ({ kind, id }: ScoreSource) =>
  (kind === 'tarot' ? TAROTS.taroker.find((tarot) => tarot.id === id) : constellations.find((sky) => sky.id === id))!.name

/** "You", "You and Rook" or "Ash, Vesper and Rook" */
export const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** How the round or the game ended: "Rook wins the round". */
export function result(view: TarokerView): string {
  const isOver = view.champion !== null
  const winners = isOver ? [view.champion!] : view.winners
  const names = listed(winners.map((seat) => view.players[seat].name))
  if (winners.length > 1) return `${names} tie`
  return `${names} ${winners[0] === view.you ? 'win' : 'wins'} ${isOver ? 'the game' : 'the round'}`
}
