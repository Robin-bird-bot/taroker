import type { ComponentType } from 'react'
import type { Game, Tarot } from '../../data'
import { cardId, type PlayingCard, type Suit } from '../../engine/cards'
import { COLOR_NAMES } from '../../engine/people'
import { asset } from '../assets'
import { settings, useSettings } from '../settings'
import { PixelTarot } from './PixelTarot'

/*
 * What cards look like. Nothing here knows any rules, and no rules know about this.
 * To add a look for the shop: add an entry to one of the two lists below.
 */

export interface TarotFaceProps {
  tarot: Tarot
  game: Game
  showText: boolean
  /** The seat of whoever it belongs to, if that is not clear from where it is. */
  owner?: number
}
export interface TarotStyle {
  id: string
  name: string
  Face: ComponentType<TarotFaceProps>
}

/** A deck theme is a folder of images. Every theme uses the same file names. */
export interface DeckTheme {
  id: string
  name: string
  folder: string
}

export const TAROT_STYLES: TarotStyle[] = [{ id: 'pixel', name: 'Gothic pixel', Face: PixelTarot }]
export const DECK_THEMES: DeckTheme[] = [{ id: 'pixel', name: 'Gothic pixel', folder: 'art/playing/pixel' }]

export const deckImages = (theme: DeckTheme) => ({
  front: (game: Game, card: PlayingCard) => asset(`${theme.folder}/${game}/${cardId(card)}.png`),
  /** Warot's playing cards have the colour of their owner on the back. The Reaper's are black. */
  back: (game: Game, owner?: number) => asset(`${theme.folder}/${game}/back${game === 'warot' && owner !== undefined ? `-${(COLOR_NAMES[owner] ?? 'Black').toLowerCase()}` : ''}.png`),
  tarotBack: (game: Game) => asset(`${theme.folder}/${game}/tarot-back.png`),
  icon: (suit: Suit | 'joker') => asset(`${theme.folder}/icons/${suit}.png`),
})

const pick = <T extends { id: string }>(list: T[], id: string) => list.find((item) => item.id === id) ?? list[0]

export const useTarotStyle = () => pick(TAROT_STYLES, useSettings().tarotStyle)
export const useDeckImages = () => deckImages(pick(DECK_THEMES, useSettings().deckTheme))
/** The chosen deck, for pictures made outside of React. */
export const deckNow = () => deckImages(pick(DECK_THEMES, settings().deckTheme))
