import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GAMES, TAROTS } from '../data'
import { cardId, everyPlayingCard } from '../engine/cards'
import { Card } from './cards/Card'
import { catalogue, playingCardName } from './cards/catalogue'
import { deckImages } from './cards/looks'
import { plainText } from './cards/PixelTarot'
import { CardDetails } from './CardDetails'
import { parseRoute, routePath } from './router'
import { DEFAULTS, parseSettings } from './settings'
import { SettingsScreen } from './SettingsScreen'

const find = (game: 'taroker' | 'warot', set: 'tarots' | 'playing', id: string) =>
  catalogue(game, set).find((item) => item.id === id)!
const card = (game: 'taroker' | 'warot', id: string, showText: boolean) =>
  renderToStaticMarkup(<Card item={find(game, 'tarots', id)} game={game} showText={showText} />)
const details = (game: 'taroker' | 'warot', set: 'tarots' | 'playing', id: string) =>
  renderToStaticMarkup(<CardDetails item={find(game, set, id)} game={game} />)

describe('tarot card', () => {
  it('shows the short text, unless it is turned off', () => {
    expect(card('taroker', 'fool', true)).toContain('pt-band')
    expect(card('taroker', 'fool', false)).not.toContain('pt-band')
  })
  it('always shows the picture, and perk slots only in Warot', () => {
    expect(card('taroker', 'fool', false)).toContain('majors-pixel/00-fool.png')
    expect(card('taroker', 'fool', true)).not.toContain('perk-slot')
    expect(card('warot', 'fool', false).match(/class="perk-slot"/g)).toHaveLength(3)
  })
  it('swaps characters Alagard does not have, and keeps numbers with the word before', () => {
    expect(plainText('Kings +3, cards \u22123. Don\u2019t')).toBe("Kings\u00a0+3, cards\u00a0-3. Don't")
    for (const game of GAMES) for (const { short } of TAROTS[game]) expect(plainText(short)).not.toMatch(/[\u2212\u2019]/)
  })
})

describe('preview', () => {
  it.each(GAMES)('%s shows the full text of every tarot', (game) => {
    for (const tarot of TAROTS[game]) {
      const escaped = renderToStaticMarkup(<p>{tarot.full}</p>)
      expect(details(game, 'tarots', tarot.id)).toContain(escaped)
    }
  })
  it('names the suit of each Warot perk slot', () => {
    const html = details('warot', 'tarots', 'death')
    expect(html).toMatch(/Pentagrams.*Swords/)
    expect(details('warot', 'tarots', 'fool')).toContain('Any suit')
  })
  it('explains Aces differently in each game, and says nothing extra on other cards', () => {
    expect(details('taroker', 'playing', 'cups-A')).toContain('Worth 11. Plays before a 2 or after a King.')
    expect(details('warot', 'playing', 'cups-A')).toContain('Beats Jacks, Queens and Kings. Loses to every number card.')
    expect(details('taroker', 'playing', 'cups-7')).not.toContain('<p>')
  })
})

describe('playing cards', () => {
  it('have readable names', () => {
    expect(playingCardName({ suit: 'cups', rank: '7' })).toBe('7 of Cups')
    expect(playingCardName({ suit: 'swords', rank: 'A' })).toBe('Ace of Swords')
    expect(new Set(everyPlayingCard().map(playingCardName)).size).toBe(54)
  })
  it('take their whole look from the theme folder', () => {
    const images = deckImages({ id: 'x', name: 'X', folder: 'art/other' })
    for (const playing of everyPlayingCard()) {
      expect(images.front('warot', playing)).toMatch(new RegExp(`art/other/warot/${cardId(playing)}.png$`))
    }
    expect(images.tarotBack('taroker')).toMatch(/art\/other\/taroker\/tarot-back.png$/)
  })
})

describe('settings', () => {
  it('start with card text on, and survive damaged saves', () => {
    expect(DEFAULTS.showCardText).toBe(true)
    for (const bad of [null, '', 'oops', '[]', 'null', '{"showCardText":"no"}']) expect(parseSettings(bad)).toEqual(DEFAULTS)
  })
  it('read back what was saved', () => {
    const saved = { ...DEFAULTS, showCardText: false, sound: 'loud' as const, effects: 'calm' as const, speed: 'fast' as const, fanSize: 1.4 }
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved)
  })
  it('ignore a choice that does not exist, and keep the rest', () => {
    expect(parseSettings('{"sound":"deafening","speed":"slow","fanSize":"big"}')).toEqual({ ...DEFAULTS, speed: 'slow' })
  })
  it('offer sound, effects, speed, fan size and card text', () => {
    const html = renderToStaticMarkup(<SettingsScreen />)
    for (const label of ['Sound', 'Effects', 'Speed', 'Fan size', 'Show card text']) expect(html).toContain(label)
    for (const [group, count] of [['Sound', 4], ['Effects', 3], ['Speed', 3]] as const) {
      const choices = html.slice(html.indexOf(`aria-label="${group}"`)).split('</div>')[0]
      expect(choices.match(/<button/g)).toHaveLength(count)
      expect(choices.match(/aria-pressed="true"/g)).toHaveLength(1)
    }
  })
})

describe('addresses', () => {
  it('lead back to the same screen', () => {
    for (const path of ['#/', '#/settings', '#/game/taroker', '#/you/warot', '#/tables/taroker', '#/tables/warot/some-door', '#/play/warot', '#/play/taroker', '#/play/taroker/setup', '#/play/taroker/setup/tarots', '#/cards/warot/playing', '#/cards/taroker/tarots/moon']) {
      expect(routePath(parseRoute(path))).toBe(path)
    }
  })
  it('fall back to the menu when they make no sense', () => {
    for (const path of ['', '#', '#/nope', '#/play/chess']) expect(parseRoute(path)).toEqual({ screen: 'menu' })
  })
})
