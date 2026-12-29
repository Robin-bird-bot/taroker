import { existsSync, readdirSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SKIES } from '../../data/skies'
import type { ConstellationId } from '../../games/taroker/constellations'
import type { SkyNote } from '../../games/taroker/state'
import { DEFAULTS, parseSettings } from '../settings'
import { isCue } from '../feel/cues'
import { ASCENDED, borderOf, isRare, SCENES } from '../feel/skies'
import { placeOf } from '../feel/skies/spot'
import { screenFor } from '../table/screen'
import { inShort } from './effects/skyDoes'
import { feltPlace } from './layouts/columns'
import { Look } from './layouts/Look'
import { ViewWindow } from './layouts/View'
import { SkyCard } from './pieces'
import { skyCard } from './words'

const rare = SKIES.filter(({ tier }) => tier !== 'basic')
const rareIds = rare.map(({ id }) => id as ConstellationId)
const PICTURES = 'public/art/constellations/pixel'
const MUSIC = 'public/audio/constellations'
/** These arrive in a way of their own, and are drawn by it. */
const OWN = ['black-hole', 'invasion', 'aurora']
const SCREENS = [[1440, 900], [1024, 768], [844, 390], [667, 331], [390, 720], [375, 640]].map(([wide, high]) => screenFor(wide, high))

describe('the looks of the rare Constellations', () => {
  it('are there for all of them, and for Cloudy Sky', () => {
    expect(rare).toHaveLength(68)
    expect(SKIES.filter(({ id }) => isRare(skyCard(id as ConstellationId))).map(({ id }) => id).sort()).toEqual([...rare.map(({ id }) => id), 'cloudy-sky'].sort())
    for (const id of rareIds) {
      const sky = skyCard(id)
      expect(borderOf(sky), `${id} has a border`).not.toBeNull()
      if (sky.tier === 'ascended') expect(ASCENDED[sky.figure!], id).toBeTypeOf('function')
      if (sky.tier === 'rising') expect(sky.stars.length, id).toBeGreaterThan(0)
      if (sky.tier === 'planet' || sky.tier === 'anomaly') expect(id in SCENES, id).toBe(!OWN.includes(id))
    }
    expect('cloudy-sky' in SCENES).toBe(true)
  })
  it('have all their pictures', () => {
    for (const { id, figure } of SKIES) {
      expect(existsSync(`${PICTURES}/${id}-card.png`), `${id}-card`).toBe(true)
      for (const part of figure ? ['', '-figure', '-shadow'] : []) expect(existsSync(`${PICTURES}/${figure}${part}.png`), `${figure}${part}`).toBe(true)
      if (id in SCENES) for (const part of ['base', 'name']) expect(existsSync(`${PICTURES}/${id}-${part}.png`), `${id}-${part}`).toBe(true)
    }
    for (const name of ['border-2', 'border-3', 'border-4', 'station', 'ufo', 'moon', 'moon-shade', 'black-hole-base', 'invasion-base', 'aurora-base', 'aurora']) expect(existsSync(`${PICTURES}/${name}.png`), name).toBe(true)
  })
  it('have music: a piece for each Planet and Anomaly, and every file is known', () => {
    const files = readdirSync(MUSIC).filter((file) => file.endsWith('.mp3')).map((file) => file.slice(0, -4))
    expect(files.filter((name) => !isCue(name))).toEqual([])
    for (const { id, tier } of rare) if ((tier === 'planet' || tier === 'anomaly') && id !== 'black-hole') expect(files, id).toContain(id)
    for (const name of ['calm', 'star', 'lines', 'swell', 'settle', 'rising', 'dread', 'fullmoon', 'rise', 'ascended', 'devour', 'ignite', 'release', 'flicker', 'saucer', 'beam', 'gone']) expect(files).toContain(name)
  })
  it.each(SCREENS.map((screen) => [`${screen.shape} ${Math.round(screen.width * screen.u)}`, screen] as const))('hang where they can be seen: %s', (_, screen) => {
    const [wide, high] = [Math.round((screen.width * screen.u) / 3), Math.round((screen.height * screen.u) / 3)]
    for (const id of Object.keys(SCENES)) {
      const { cx, cy, R } = placeOf(id, wide, high, 'reveal')
      expect(cx - R, id).toBeGreaterThanOrEqual(0)
      expect(cx + R, id).toBeLessThanOrEqual(wide)
      expect(cy - R, id).toBeGreaterThanOrEqual(-1)
      // The name comes below it.
      expect(cy, id).toBeLessThan(high * 0.55)
    }
    const felt = feltPlace(screen)
    expect(felt.left).toBeGreaterThanOrEqual(0)
    expect(felt.left + felt.width).toBeLessThanOrEqual(screen.width + 0.01)
  })
})

describe('the card of a Constellation', () => {
  it('has something moving over it only when it is a rare one', () => {
    expect(renderToStaticMarkup(<SkyCard sky={skyCard('leo-ascended')} />)).toContain('<canvas')
    expect(renderToStaticMarkup(<SkyCard sky={skyCard('leo')} />)).not.toContain('<canvas')
  })
  it('has its text below it in the small window with those you won, if one of them is rare', () => {
    const look = (...won: string[]) => renderToStaticMarkup(<Look id="" at={{ won: won.map((id) => skyCard(id as 'leo')) }} isTap x={50} left={45} right={55} above={2} below={8} screen={SCREENS[0]} onClose={() => {}} />)
    expect(look('leo', 'orion')).not.toContain('told-below')
    expect(look('leo', 'mars')).toContain('told-below')
  })
})

describe('what a Constellation did, above a portrait', () => {
  const did = (what: Partial<SkyNote>): string => inShort({ type: 'sky', round: 1, seat: 0, sky: 'leo', did: 'gave', ...what } as SkyNote)
  it('says it in a few words', () => {
    expect(did({ plays: 1 })).toBe('+1 play turn')
    expect(did({ places: 3 })).toBe('+3 hand slots')
    expect(did({ tarots: 2 })).toBe('+2 Tarots')
    expect(did({ cards: 10 })).toBe('+10 cards')
    expect(did({ points: 50 })).toBe('+50')
    expect(did({ did: 'took', points: 12 })).toBe('-12')
    expect(did({ did: 'took', wins: 1 })).toBe('-1 victory')
    expect(did({ did: 'took', tarots: 3 })).toBe('-3 Tarots')
    expect(did({ did: 'back', tarots: 1 })).toBe('+1 Tarot')
    expect(did({ did: 'helped' })).toBe('+1 discard')
    expect(did({ did: 'stuck' })).toBe('Out')
    expect(did({ did: 'won', points: 100 })).toBe('100!')
    expect(did({ did: 'changed', cards: 4 })).toBe('')
  })
})

describe('the eye button', () => {
  it('has a slider for the hands, four steps for the sky and two kinds of planets, and on a phone the fan size', () => {
    const [computer, phone] = (['computer', 'upright'] as const).map((shape) => renderToStaticMarkup(<ViewWindow shape={shape} onClose={() => {}} />))
    for (const word of ['Hands', 'normal', 'low', 'super low', 'none', 'turning', 'still']) expect(computer).toContain(`>${word}<`)
    expect(computer).toMatch(/aria-pressed="true">normal/)
    expect(computer).toContain('value="100"')
    expect(computer).not.toContain('Fan size')
    expect(phone).toContain('Fan size')
  })
  it('is remembered', () => {
    const chosen = { ...DEFAULTS, solidHands: 0.4, skyShows: 'super low' as const, planets: 'still' as const }
    expect(parseSettings(JSON.stringify(chosen))).toEqual(chosen)
    expect(parseSettings('{"skyShows":"loud","solidHands":"very"}')).toEqual(DEFAULTS)
  })
})
