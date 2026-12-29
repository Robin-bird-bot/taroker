import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { THEME_TEXTS } from '../../data'
import { createGame, taroker } from '../../games/taroker/rules'
import { act, withThemes } from '../../games/taroker/testing'
import { screenFor } from '../table/screen'
import type { Box } from './layouts/altarPlaces'
import { bannerLayout, LOWER } from './layouts/bannerPlaces'
import { Banners } from './layouts/Banners'
import { Look } from './layouts/Look'
import { NOTHING } from './picks'
import { tableData } from './tableData'

const SCREENS = [[1440, 900], [1024, 768], [844, 390], [667, 331], [390, 720], [375, 640], [430, 932]].map(([wide, high]) => screenFor(wide, high))
const game = createGame(['You', 'Ash', 'Vesper'], 4)
const dataFor = (state = game, themes: string[] = []) => tableData(taroker.viewFor(state, 0), NOTHING, [], false, [], themes)

describe('the banners', () => {
  it('are there until you have chosen, with last time\'s lit', () => {
    const html = renderToStaticMarkup(<Banners banners={dataFor(game, ['hexed']).banners!} screen={SCREENS[0]} ready actions={{ chooseThemes: () => {} }} onLook={() => {}} />)
    for (const { id, name, burden } of THEME_TEXTS) {
      expect(html).toContain(name)
      expect(html).toContain(burden)
      expect(html).toMatch(new RegExp(`data-theme="${id}" aria-pressed="${id === 'hexed'}"`))
    }
    expect(dataFor(act(game, { type: 'themes', seat: 0, themes: [] })).banners).toBeNull()
    expect(dataFor(withThemes(game)).banners).toBeNull()
  })
  it('say who everyone is waiting for once you have chosen', () => {
    expect(dataFor(act(game, { type: 'themes', seat: 0, themes: [] })).message).toBe('Waiting for Ash and Vesper')
    expect([dataFor().message, dataFor().altar, dataFor().circle, dataFor().choice, dataFor().ending]).toEqual(['', null, null, null, null])
  })
  it.each(SCREENS.map((screen) => [`${screen.shape} ${Math.round(screen.width * screen.u)}`, screen] as const))('fit on every screen: %s', (_, screen) => {
    const { banners, begin } = bannerLayout(screen, 5)
    const names = screen.shape === 'computer' ? 10 : 7.4
    const boxes = banners.map((box): Box => ({ ...box, high: box.high + LOWER + names }))
    for (const { x, y, wide, high } of [...banners, begin]) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x + wide).toBeLessThanOrEqual(screen.width)
      // The menu button is below them on an upright phone.
      expect(y + high).toBeLessThanOrEqual(screen.height - (screen.shape === 'upright' ? 6.4 : 0))
    }
    const overlap = (a: Box, b: Box) => a.x < b.x + b.wide && b.x < a.x + a.wide && a.y < b.y + b.high - 1.5 && b.y < a.y + a.high - 1.5
    expect(boxes.some((a, i) => boxes.some((b, j) => i < j && overlap(a, b)))).toBe(false)
    for (const [i, theme] of THEME_TEXTS.entries()) {
      const { x, y, wide, high } = banners[i]
      const html = renderToStaticMarkup(<Look id="" at={{ theme }} isTap x={x + wide / 2} left={x} right={x + wide} above={y} below={y + high} screen={screen} onClose={() => {}} />)
      expect(html).toContain(theme.about.slice(0, 20))
      expect(html).toContain(theme.burden)
    }
  })
})
