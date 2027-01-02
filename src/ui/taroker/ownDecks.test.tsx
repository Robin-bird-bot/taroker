import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { playBotGame } from '../../games/taroker/bots'
import { taroker } from '../../games/taroker/rules'
import { STANDARD } from '../../games/taroker/settings'
import { anyDeck } from '../../games/taroker/testing'
import type { TarokerState } from '../../games/taroker/state'
import { screenFor, type Shape } from '../table/screen'
import { TarokerTable } from './layouts/TarokerTable'
import { NOTHING } from './picks'
import { sceneOf } from './sight'
import { tableData, type TableActions } from './tableData'

/* Several copies of a card at the table, as decks of one's own can have them. */

const SCREENS: Record<Shape, ReturnType<typeof screenFor>> = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const actions = new Proxy({}, { get: () => () => null }) as TableActions

describe('the table of Taroker with decks of their own', () => {
  it('can be drawn at every step, and nothing there is on it twice under the same name', () => {
    let drawn = 0
    let most = 0
    for (let seed = 1; seed <= 6; seed++) {
      const seats = 2 + (seed % 3)
      let steps = 0
      const decks = Array.from({ length: seats }, (_, i) => anyDeck(seed * 40 + i))
      playBotGame(seats, seed, undefined, (state: TarokerState) => {
        const data = tableData(sceneOf(taroker.viewFor(state, 0)), NOTHING, [], false)
        // Two things with the same key would be taken for one.
        for (const list of [data.hand.map(({ id }) => id), data.rituals.map(({ id }) => `${id}`), ...data.players.flatMap(({ hands }) => hands.map(({ cards, extras }) => [...cards, ...extras].map(({ id }) => id)))]) {
          expect(list.filter((id, i) => list.indexOf(id) !== i)).toEqual([])
          const names = new Map<string, number>()
          for (const id of list) names.set(id.replace(/[~#].*$/, ''), (names.get(id.replace(/[~#].*$/, '')) ?? 0) + 1)
          most = Math.max(most, ...names.values())
        }
        const said = [data.message, data.spoken, data.prompt.text, ...data.log.map(({ text }) => text)].join(' ')
        expect(said).not.toMatch(/undefined|NaN|\[object/)
        if (steps++ % 9 === 0 || data.ending) for (const shape of Object.keys(SCREENS) as Shape[]) {
          drawn++
          expect(renderToStaticMarkup(<TarokerTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)).not.toMatch(/undefined|NaN/)
        }
      }, () => [], { ...STANDARD, decks: true }, decks)
    }
    expect(drawn).toBeGreaterThan(100)
    expect(most).toBeGreaterThan(1)
  }, 60_000)
})
