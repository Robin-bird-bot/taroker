import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { GAMES, TAROTS } from '../../data'
import { CARDS, KINDS, PARTS } from '../../profile/cards'
import { Modes } from '../door/Modes'
import { PixelTarot } from '../cards/PixelTarot'
import { OwnedBy } from '../cards/worn'
import { chooseMode, modeHere, modeOf } from '../mode'
import { screenFor } from '../table/screen'
import { Decks } from './Decks'
import { cardName, cardText, FILTERS, limitText, PART_NAMES, problemText, refusalText, SORTED } from './deckCards'
import { gild, GOLDEN, goldColor } from './gold'

// The screen is measured first, which a test has no page for.
vi.mock('../door/Night', async (original) => ({ ...(await original<object>()), Night: ({ children }: { children: (screen: unknown) => unknown }) => children(screenFor(1440, 900)) }))

vi.stubGlobal('matchMedia', () => ({ matches: true }))

const nothing = () => {}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

describe('the deck editor', () => {
  it.each(GAMES)('%s: begins with the first deck, which is ready, and all its parts', (game) => {
    const html = renderToStaticMarkup(<Decks game={game} onBack={nothing} />)
    expect(text(html)).toContain('First Deck')
    for (const kind of PARTS[game]) expect(text(html)).toContain(PART_NAMES[kind][0])
    expect(html).not.toMatch(/undefined|NaN|class="bad"/)
  })
  it('has a name, a text and a place for every card there is', () => {
    for (const game of GAMES) for (const kind of PARTS[game]) {
      expect([...SORTED[kind]].sort()).toEqual([...CARDS[kind]].sort())
      for (const key of CARDS[kind]) {
        expect(cardName(key)).toMatch(/\S/)
        expect(`${cardName(key)} ${cardText(game, key) ?? ''}`).not.toMatch(/undefined|\[object/)
      }
      expect(limitText(game, kind)).toMatch(/\d/)
    }
  })
  it('has no filter that finds nothing, or everything', () => {
    for (const kind of KINDS) for (const { name, fits } of FILTERS[kind]) {
      const found = CARDS[kind].filter((key) => fits(key)).length
      expect([name, found > 0 && found < CARDS[kind].length]).toEqual([name, true])
    }
  })
  it('says in plain words what is wrong', () => {
    const said = [
      ...(['few', 'many', 'regular', 'strength'] as const).flatMap((why) => [1, 2].map((count) => problemText('tarot', { why, count }))),
      problemText('tarot', { why: 'missing', count: 1, card: 'tarot:sun' }),
      ...(['shop', 'four', 'owned', 'full', 'regular', 'strength'] as const).map((why) => refusalText('taroker', 'tarot:sun', why, 1)),
    ]
    expect(new Set(said).size).toBe(said.length)
    for (const each of said) expect(each).not.toMatch(/undefined|NaN/)
  })
})

describe('golden Tarots', () => {
  it('are in shades of gold, as bright as the drawing, and as clear', () => {
    const pixels = Uint8ClampedArray.from([0, 0, 0, 255, 90, 90, 90, 255, 255, 255, 255, 0, 40, 80, 240, 128])
    gild(pixels)
    const [black, gray, white, blue] = [0, 4, 8, 12].map((i) => [...pixels.slice(i, i + 4)])
    for (const [red, green, , ] of [black, gray, white, blue]) expect(red).toBeGreaterThanOrEqual(green)
    for (const [, green, last] of [black, gray, white, blue]) expect(green).toBeGreaterThanOrEqual(last)
    expect(white[0]).toBeGreaterThan(gray[0])
    expect(gray[0]).toBeGreaterThan(black[0])
    expect([black[3], gray[3], white[3], blue[3]]).toEqual([255, 255, 0, 128])
    expect(goldColor('#ffffff')).toBe(`rgb(${white.slice(0, 3).join(' ')})`)
  })
  it('are golden for the one whose card it is', () => {
    const sun = TAROTS.taroker.find(({ id }) => id === 'sun')!
    const draw = (worn: Record<string, string>, game: 'taroker' | 'warot' = 'taroker') =>
      renderToStaticMarkup(<OwnedBy of={worn}><PixelTarot tarot={sun} game={game} showText={false} /></OwnedBy>)
    expect(draw({})).toContain(sun.colors.panel)
    expect(draw({ 'tarot:sun': GOLDEN })).toContain(goldColor(sun.colors.panel))
    expect(draw({ 'tarot:sun': GOLDEN })).not.toContain(sun.colors.panel)
    // Each game has its own, and no other Tarot changes.
    expect(draw({ 'tarot:sun': GOLDEN }, 'warot')).toContain(sun.colors.panel)
    expect(draw({ 'tarot:moon': GOLDEN })).toContain(sun.colors.panel)
  })
})

describe('Basic and Decks', () => {
  it('is remembered for each game, and a table has its own', () => {
    expect(GAMES.map(modeOf)).toEqual(['basic', 'basic'])
    chooseMode('taroker', 'decks')
    expect(GAMES.map(modeOf)).toEqual(['decks', 'basic'])
    modeHere('basic')
    expect(modeOf('taroker')).toBe('basic')
    modeHere(null)
    expect(modeOf('taroker')).toBe('decks')
    chooseMode('taroker', 'basic')
  })
  it('can be chosen for Taroker, alone and with others', () => {
    for (const who of ['alone', 'friends'] as const) {
      for (const game of GAMES) {
        const html = renderToStaticMarkup(<Modes game={game} who={who} />)
        expect(html).toMatch(/data-mode="basic"[^>]*aria-disabled="false"/)
        expect(html).toMatch(/data-mode="decks"[^>]*aria-disabled="false"/)
        expect(html).toMatch(new RegExp(`data-mode="${who === 'alone' ? 'campaign' : 'ranked'}"[^>]*aria-disabled="true"`))
      }
    }
  })
})
