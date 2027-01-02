import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GAMES, TAROTS } from '../data'
import { cardId, everyPlayingCard } from '../engine/cards'
import { Card } from './cards/Card'
import { catalogue, playingCardName } from './cards/catalogue'
import { deckImages } from './cards/looks'
import { plainText } from './cards/PixelTarot'
import { parseRoute, routePath } from './router'
import { SettingsBox } from './door/Settings'
import { DEFAULTS, parseSettings } from './settings'

const find = (game: 'taroker' | 'warot', set: 'tarots' | 'playing', id: string) =>
  catalogue(game, set).find((item) => item.id === id)!
const card = (game: 'taroker' | 'warot', id: string, showText: boolean) =>
  renderToStaticMarkup(<Card item={find(game, 'tarots', id)} game={game} showText={showText} />)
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
    const saved = { ...DEFAULTS, showCardText: false, music: 0, sound: 100, effects: 'calm' as const, speed: 'fast' as const, fanSize: 1.4 }
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved)
  })
  it('ignore a choice that does not exist, and keep the rest', () => {
    expect(parseSettings('{"sound":"deafening","speed":"slow","fanSize":"big"}')).toEqual({ ...DEFAULTS, speed: 'slow' })
  })
  it('take over what was chosen when sounds had four steps', () => {
    for (const [word, now] of [['off', 0], ['low', 25], ['normal', 60], ['loud', 100]] as const) expect(parseSettings(`{"sound":"${word}"}`)).toEqual({ ...DEFAULTS, sound: now })
    for (const bad of ['-4', '400', '"x"', 'null']) expect(parseSettings(`{"sound":${bad},"music":${bad}}`)).toEqual(DEFAULTS)
  })
  it.each(GAMES)('all have a place in the window of %s, with their usual value', (game) => {
    const html = renderToStaticMarkup(<SettingsBox game={game} onBack={() => {}} />)
    const its = ['Played hands', 'Sky', 'Planets']
    for (const label of ['Music', 'Sounds', 'Effects', 'Speed', 'Private Sounds', 'Bot reactions', 'Your cards', 'Card size', 'Text on Tarots', ...its]) {
      expect(new RegExp(`<span[^>]*>${label}<`).test(html), label).toBe(game === 'taroker' || !its.includes(label))
    }
    expect([...html.matchAll(/aria-pressed="true">([^<]*)/g)].map(([, name]) => name)).toEqual(['Off', 'Full', 'Normal', 'Both', 'Fan', 'On', ...(game === 'taroker' ? ['Normal', 'Turning'] : [])])
    expect([...html.matchAll(/aria-valuetext="([^"]*)"/g)].map(([, text]) => text)).toEqual(['50%', '60%', '100%', ...(game === 'taroker' ? ['100%'] : [])])
  })
})

describe('addresses', () => {
  it('lead back to the same screen', () => {
    for (const path of ['#/', '#/news', '#/news/warot', '#/settings/taroker', '#/settings/warot', '#/shop/warot', '#/game/taroker', '#/you/warot', '#/tables/taroker', '#/tables/warot/some-door', '#/play/warot', '#/play/taroker', '#/play/taroker/setup', '#/play/taroker/setup/tarots', '#/play/warot/setup', '#/play/warot/setup/settings', '#/play/warot/setup/rules', '#/play/warot/setup/tarots', '#/play/warot/setup/perks', '#/cards/warot/playing', '#/cards/warot/perks/lamb', '#/cards/taroker/tarots/moon', '#/cards/taroker/constellations/orion-rising']) {
      expect(routePath(parseRoute(path))).toBe(path)
    }
  })
  it('fall back to the menu when they make no sense', () => {
    for (const path of ['', '#', '#/nope', '#/play/chess']) expect(parseRoute(path)).toEqual({ screen: 'menu' })
  })
})
