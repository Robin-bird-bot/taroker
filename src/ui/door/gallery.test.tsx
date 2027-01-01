import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GAMES, PERKS, RITUALS, TAROTS, THEME_TEXTS, THEMED_TAROTS } from '../../data'
import { SKIES } from '../../data/skies'
import { COLOR_NAMES } from '../../engine/people'
import { KNOWN_PERKS, KNOWN_TAROTS } from '../../games/warot/settings'
import { plainText } from '../cards/PixelTarot'
import { CARD_SETS, parseRoute } from '../router'
import { exhibits, SET_NAMES, type Exhibit } from './exhibits'

const cardsOf = (...[game, set]: Parameters<typeof exhibits>) => exhibits(game, set).flatMap(({ cards }) => cards)
const draw = ({ look }: Exhibit, isAlive = false) => renderToStaticMarkup(<>{look(isAlive)}</>)
const everyTab = GAMES.flatMap((game) => CARD_SETS[game].map((set) => [game, set] as const))

describe('the gallery', () => {
  it('has every card of both games', () => {
    expect(cardsOf('taroker', 'tarots')).toHaveLength(22)
    expect(cardsOf('taroker', 'burdens')).toHaveLength(THEME_TEXTS.length + THEMED_TAROTS.length)
    expect(cardsOf('taroker', 'rituals').map(({ id }) => id).sort()).toEqual(RITUALS.map(({ id }) => String(id)).sort())
    expect(cardsOf('taroker', 'constellations').map(({ id }) => id).sort()).toEqual(SKIES.map(({ id }) => id).sort())
    expect(cardsOf('taroker', 'playing')).toHaveLength(54 + 2)
    expect(cardsOf('warot', 'tarots').map(({ id }) => id)).toEqual(TAROTS.warot.map(({ id }) => id).filter((id) => (KNOWN_TAROTS as readonly string[]).includes(id)))
    expect(cardsOf('warot', 'perks').map(({ id }) => id).sort()).toEqual([...KNOWN_PERKS].sort())
    expect(cardsOf('warot', 'playing')).toHaveLength(54 + COLOR_NAMES.length + 1)
  })
  it.each(everyTab)('can draw everything in %s, %s, in the list and up close', (game, set) => {
    const cards = cardsOf(game, set)
    expect(new Set(cards.map(({ id }) => id)).size).toBe(cards.length)
    expect(SET_NAMES[set]).toBeTruthy()
    for (const card of cards) {
      expect(card.name).toBeTruthy()
      for (const html of [draw(card), draw(card, true), card.upClose && renderToStaticMarkup(<>{card.upClose()}</>)]) {
        if (html !== undefined) expect(html, card.id).toMatch(/<img|<canvas|background-image/)
        expect(html ?? '').not.toMatch(/undefined|NaN/)
        // Every card is a button, and one button cannot be in another.
        expect(html ?? '').not.toContain('<button')
      }
      expect(parseRoute(`#/cards/${game}/${set}/${card.id}`)).toEqual({ screen: 'cards', game, set, card: card.id })
    }
  })
  it('says what everything does: on the card, below it, or both', () => {
    for (const card of cardsOf('taroker', 'rituals')) expect(card.text).toBe(RITUALS.find(({ id }) => String(id) === card.id)!.text)
    for (const game of GAMES) for (const card of cardsOf(game, 'tarots')) {
      const { short, full } = TAROTS[game].find(({ id }) => id === card.id)!
      expect(draw(card)).toContain(renderToStaticMarkup(<>{plainText(short)}</>))
      if (plainText(short) !== plainText(full)) expect(card.text).toBe(plainText(full))
    }
    expect(cardsOf('taroker', 'playing').find(({ id }) => id === 'cups-A')!.text).toContain('Worth 11')
    expect(cardsOf('warot', 'playing').find(({ id }) => id === 'cups-A')!.text).toContain('Beats Jacks')
    expect(cardsOf('warot', 'playing').find(({ id }) => id === 'cups-7')!.text).toBe(undefined)
  })
  it('shows an example of a perk that can sit on several ranks', () => {
    const perks = cardsOf('warot', 'perks')
    for (const { id, ranks } of PERKS.filter((perk) => perks.some((shown) => shown.id === perk.id))) {
      const [, rank] = draw(perks.find((perk) => perk.id === id)!).match(/rank-(\w+)/)!
      expect(ranks === rank || (ranks === '4-10' && Number(rank) >= 4 && Number(rank) <= 10), `${id} ${ranks} ${rank}`).toBe(true)
    }
  })
  it('only has something moving while a card is pointed at', () => {
    const rare = cardsOf('taroker', 'constellations').at(-1)!
    expect(draw(rare)).not.toContain('<canvas')
    expect(draw(rare, true)).toContain('<canvas')
  })
  it('opens at the first tab when the address makes no sense', () => {
    expect(parseRoute('#/cards/warot/burdens')).toEqual({ screen: 'cards', game: 'warot', set: 'tarots' })
    expect(parseRoute('#/cards/chess')).toEqual({ screen: 'menu' })
    expect(parseRoute('#/settings')).toEqual({ screen: 'menu' })
  })
})
