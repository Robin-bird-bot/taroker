import type { HandScore, ScoreChange } from '../../games/taroker/hands'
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

/** "+3 The Star" */
export const changeText = ({ by, add, times }: ScoreChange) =>
  [add !== undefined && `${add < 0 ? '-' : '+'}${Math.abs(add)}`, times !== undefined && `x${times}`, by].filter(Boolean).join(' ')

export interface Heading {
  /** Lettering pieces to join. */
  parts: string[]
  /** The same as plain text. */
  label: string
}

/** "Rook wins the round" */
export function headline(view: TarokerView): Heading {
  const over = view.champion !== null
  const winners = over ? [view.champion!] : view.winners
  const names = winners.map((seat) => view.players[seat].name)
  const piece = (name: string) => `names/${name.toLowerCase()}`
  if (winners.length === 4) return { parts: ['ui/four-way-tie'], label: 'Four way tie' }
  if (winners.length === 3) return { parts: ['ui/three-way-tie'], label: 'Three way tie' }
  if (winners.length === 2) {
    const [a, b] = names
    return { parts: [piece(a), 'ui/and', piece(b), 'ui/tie'], label: `${a} and ${b} tie` }
  }
  const verb = winners[0] === view.you ? 'win' : 'wins'
  return {
    parts: [piece(names[0]), `ui/${verb}`, over ? 'ui/the-game' : 'ui/the-round'],
    label: `${names[0]} ${verb} ${over ? 'the game' : 'the round'}`,
  }
}
