import { RITUALS, TAROTS, THEME_TEXTS, THEMED_TAROTS } from '../../data'
import type { Rank } from '../../engine/cards'
import { SKIES, type SkyText } from '../../data/skies'
import type { ConstellationId } from '../../games/taroker/constellations'
import type { HandScore, ScoreSource } from '../../games/taroker/scoring'
import { ritualOf, tarotOf, type HeldTarot, type RitualId } from '../../games/taroker/state'
import type { Theme } from '../../games/taroker/themes'
import { rankName, suitName } from '../cards/catalogue'
import type { TarokerScene } from './tableData'

/** "a Flush", but "Two Pair" and "Three of a Kind" stand alone. */
export const withArticle = (hand: HandScore) => (/^(Two|Three|Four) /.test(hand.name) ? hand.name : `a ${hand.name}`)

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

/** "King" or "Kings", "6" or "6s" */
export const rankWord = (rank: Rank, count: number) => `${rankName(rank)}${count === 1 ? '' : 's'}`

/** What a Joker stands for: "Joker as Queen", or just "Joker" when it counts as a plain 10. */
export function jokerName(as: NonNullable<HandScore['cards'][number]['as']>): string {
  if (as.rank) return `Joker as ${rankName(as.rank)}${as.suit ? ` of ${suitName(as.suit)}` : ''}`
  return as.suit ? `Joker as ${suitName(as.suit)}` : 'Joker'
}

/** "+3" or "-3" */
export const signed = (points: number) => (points < 0 ? `-${-points}` : `+${points}`)
const tarots = new Map([...TAROTS.taroker, ...THEMED_TAROTS].map((tarot) => [tarot.id, tarot]))
export const tarotCard = (id: HeldTarot) => tarots.get(tarotOf(id))!
export const tarotName = (id: HeldTarot) => tarotCard(id).name
const rituals = new Map(RITUALS.map((ritual) => [ritual.id, ritual]))
/** A Ritual's name, text, colour and picture. In a deck of your own there can be several of the same: each keeps its own id. */
export function ritualCard(id: RitualId) {
  if (!rituals.has(id)) rituals.set(id, { ...rituals.get(ritualOf(id))!, id })
  return rituals.get(id)!
}
export const ritualName = (id: RitualId) => ritualCard(id).name
/** A Constellation's name, text, colour and stars. */
const skies = new Map(SKIES.map((sky) => [sky.id, sky]))
export const skyCard = (id: ConstellationId) => skies.get(id)!
export type SkyInfo = SkyText
const ZODIAC = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpius', 'sagittarius', 'capricornus', 'aquarius', 'pisces']
/** The older figures are drawn with thinner lines, which need to be a little brighter to be seen. */
export const isThin = ({ figure }: SkyInfo) => figure !== null && !ZODIAC.includes(figure)
const themes = new Map(THEME_TEXTS.map((theme) => [theme.id, theme]))
/** A theme's name, colour and text, and those of its Burden. */
export const themeCard = (id: Theme) => themes.get(id)!
export const burdenName = (id: Theme) => themeCard(id).burden
export function sourceName(by: ScoreSource): string {
  switch (by.kind) {
    case 'constellation':
      return skyCard(by.id).name
    case 'tarot':
      return tarotName(by.id)
    case 'ritual':
      return ritualName(by.id)
    case 'burden':
      return burdenName(by.id)
  }
}

/** "You", "You and Rook" or "Ash, Vesper and Rook" */
export const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** How the round or the game ended: "Rook wins the round". */
export function result(view: TarokerScene): string {
  const isOver = view.phase === 'gameOver'
  const winners = isOver ? view.champions : view.winners
  if (winners.length === 0) return `Nobody wins ${isOver ? 'the game' : 'the round'}`
  const names = listed(winners.map((seat) => view.players[seat].name))
  if (winners.length > 1) return isOver ? `${names} share the game` : `${names} tie`
  return `${names} ${winners[0] === view.you ? 'win' : 'wins'} ${isOver ? 'the game' : 'the round'}`
}
