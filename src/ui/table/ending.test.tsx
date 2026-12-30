import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHARACTERS } from '../../engine/people'
import { Ending, type EndingInfo, type EndingWinner } from './Ending'
import { HEADS, podiumPixel } from './Podium'
import { screenFor } from './screen'

const SIZES = [[1440, 900], [1920, 1080], [844, 390], [667, 331], [768, 1024], [390, 844], [390, 720], [375, 640], [360, 640]] as const
/** The table's edge in Taroker, below the players. */
const EDGE = { computer: 16.8, sideways: 10, upright: 19.4 }

afterEach(() => vi.unstubAllGlobals())

const winner = (seat: number, character: number): EndingWinner => ({ seat, name: `P${seat}`, color: '#63c83e', person: { name: '', character, color: 3, inCardColors: false }, score: 80, stars: 2, fresh: 1 })
const draw = (info: Partial<EndingInfo>, [width, height]: readonly [number, number] = SIZES[0]) => {
  const screen = screenFor(width, height)
  return renderToStaticMarkup(<Ending won={null} isGame={false} note="" {...info} screen={screen} y={44} edge={EDGE[screen.shape]} covered={false} onDone={() => {}} />)
}
const has = (html: string, ...names: string[]) => names.map((name) => html.includes(`class="${name}`))

describe('the winner of a round or game of Taroker', () => {
  it('comes up out of the glare, also when it is you, and wears a crown only at the end of a game', () => {
    for (const won of [true, false]) {
      for (const isGame of [true, false]) {
        const html = draw({ won, isGame, who: won ? undefined : 'P2', winners: [winner(won ? 0 : 2, 4)] })
        expect(has(html, 'podium', 'glare', 'winner-crown', 'ending-crown', 'halo')).toEqual([true, true, isGame, false, false])
        expect(html).toContain('data-character="4"')
      }
    }
  })
  it('stands beside everyone else who won', () => {
    const html = draw({ won: true, isGame: true, winners: [winner(0, 1), winner(2, 7), winner(3, 12)] })
    expect([...html.matchAll(/data-character="(\d+)"/g)].map(([, character]) => character)).toEqual(['1', '7', '12'])
    expect(html.match(/winner-crown/g)).toHaveLength(3)
  })
  it('is not there when nobody won, or in Warot, where the crown is on the word', () => {
    expect(has(draw({ won: null }), 'podium', 'glare')).toEqual([false, false])
    expect(has(draw({ won: true, isGame: true, champions: [3] }), 'podium', 'glare', 'ending-crown', 'halo')).toEqual([false, false, true, true])
    expect(has(draw({ won: false, isGame: true, champions: [3] }), 'podium', 'glare', 'ending-crown')).toEqual([false, true, false])
  })
  it('has a spot for the crown on every head', () => {
    expect(HEADS).toHaveLength(CHARACTERS)
    for (const [x, y] of HEADS) expect(x > 14 && x < 88 && y >= 3 && y < 40).toBe(true)
  })
  it('fits between the words and the top of the screen, with all heads, in every size', () => {
    for (const [width, height] of SIZES) {
      const screen = screenFor(width, height)
      const middle = screen.height / 2
      // Phones have finer pixels than a computer.
      vi.stubGlobal('devicePixelRatio', screen.shape === 'computer' ? 1 : 2)
      for (const count of [1, 2, 4]) {
        for (const isGame of [true, false]) {
          const pixel = podiumPixel(screen, middle, EDGE[screen.shape], count, isGame) / screen.u
          expect(pixel).toBeGreaterThan(0)
          expect(pixel * 94 * count).toBeLessThanOrEqual(screen.width)
          expect(middle - pixel * 88).toBeGreaterThan(0)
        }
      }
    }
  })
})
