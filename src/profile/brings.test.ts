import { describe, expect, it } from 'vitest'
import { BOT_KINDS, GAMES } from '../data'
import { createGame } from '../games/taroker/rules'
import { withDecks } from '../games/taroker/decks'
import { STANDARD } from '../games/taroker/settings'
import { missing } from '../games/taroker/testing'
import { botDeck } from './botDecks'
import { bringsOf, forTaroker, readyDeck } from './brings'
import { COPIES } from './cards'
import { isReady, problemIn, startDeck } from './decks'
import { PARTS } from './cards'
import { newProfile } from './profile'

const MOST: Record<string, number> = { easy: 2, normal: 3, hard: 4 }
const levels = GAMES.flatMap((game) => BOT_KINDS[game].levels.flatMap((level) => BOT_KINDS[game].archetypes.map((archetype) => [game, level.id, archetype.id] as const)))

describe('the decks of computer players', () => {
  it.each(levels)('%s: %s %s keeps to the same rules as everybody', (game, level, archetype) => {
    const cards = botDeck(game, { level, archetype })
    expect(PARTS[game].map((kind) => problemIn(game, { name: '', cards }, kind, () => COPIES))).toEqual(PARTS[game].map(() => null))
    expect(Math.max(...Object.values(cards).map(Number))).toBeLessThanOrEqual(MOST[level])
  })
  it('are made for each of them, so that nobody brings the first deck', () => {
    for (const [game, level, archetype] of levels.filter(([game]) => game === 'taroker')) expect(botDeck(game, { level, archetype })).not.toEqual(startDeck(game).cards)
  })
  it('can be dealt in a game', () => {
    const decks = BOT_KINDS.taroker.archetypes.slice(0, 4).map(({ id }) => forTaroker(botDeck('taroker', { level: 'hard', archetype: id })))
    expect(missing(createGame(['A', 'B', 'C', 'D'], 3, withDecks(STANDARD), [], decks))).toBeNull()
  })
})

describe('what somebody brings to a table', () => {
  const profile = newProfile(0, 0)
  it('is the deck that everybody begins with, until they make one', () => {
    for (const game of GAMES) {
      expect(readyDeck(profile, game)).toEqual(startDeck(game).cards)
      expect(isReady(game, { name: '', cards: readyDeck(profile, game)! }, () => COPIES)).toBe(true)
    }
  })
  it('is the one they have chosen, and nothing if that is not ready', () => {
    const good = { name: 'Good', cards: startDeck('taroker').cards }
    const bad = { name: 'Bad', cards: { 'tarot:sun': 1 } } as const
    expect(bringsOf({ ...profile, decks: { taroker: { at: 0, decks: [good, bad] } } }, 'taroker').deck).toEqual(good.cards)
    expect(bringsOf({ ...profile, decks: { taroker: { at: 1, decks: [good, bad] } } }, 'taroker').deck).toBeNull()
  })
  it('never has more copies than they own', () => {
    const deck = { name: '', cards: { ...startDeck('taroker').cards, 'ritual:58': 3 } }
    const own = (more: number) => bringsOf({ ...profile, cards: { 'ritual:58': more }, decks: { taroker: { at: 0, decks: [deck] } } }, 'taroker').deck
    expect(own(1)).toBeNull()
    expect(own(2)).toEqual(deck.cards)
  })
})
