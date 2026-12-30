import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { playBotGame } from '../../games/taroker/bots'
import { taroker } from '../../games/taroker/rules'
import type { TarokerState } from '../../games/taroker/state'
import { screenFor, type Shape } from '../table/screen'
import { TarokerTable } from './layouts/TarokerTable'
import { NOTHING } from './picks'
import { sceneOf } from './sight'
import { tableData, type TableActions } from './tableData'

/* The table of somebody who watches: everyone at the top, nobody's hand below, and nothing to do but leave. */

const SCREENS: Record<Shape, ReturnType<typeof screenFor>> = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const actions = new Proxy({}, { get: () => () => null }) as TableActions
const dataOf = (state: TarokerState) => tableData(sceneOf(taroker.watch(state)), NOTHING, [], false)
const draw = (state: TarokerState, shape: Shape) => renderToStaticMarkup(<TarokerTable data={dataOf(state)} actions={actions} covered={false} screen={SCREENS[shape]} />)

describe('a table of Taroker that somebody watches', () => {
  it('can be drawn at every step of whole games, and never speaks to them as a player', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 6; seed++) {
      const seats = 2 + (seed % 3)
      let steps = 0
      playBotGame(seats, seed, undefined, (state) => {
        const data = dataOf(state)
        seen.add(data.circle ? `circle for ${seats}` : state.phase)
        expect(data.players.map(({ seat, isYou }) => [seat, isYou])).toEqual(state.players.map((_, seat) => [seat, false]))
        expect(data).toMatchObject({ isWatching: true, hand: [], discards: [], rituals: [], choices: [], powers: [], aiming: null, altar: null, banners: null, choice: null, canPlay: false, canDiscard: false })
        expect(data.timer?.turn ?? null).toBeNull()
        expect(data.turn?.isYours ?? false).toBe(false)
        const said = [data.message, data.spoken, data.prompt.text, data.ending?.note, data.ending?.who, ...data.log.map(({ text, who }) => `${who?.name} ${text}`)].join(' ')
        expect(said).not.toMatch(/\b(you|your|yours)\b/i)
        if (data.ending) expect(data.ending).toMatchObject({ goesOn: true })
        // Drawing is slow, so not every step in every shape.
        if (steps++ % 9 === 0 || data.ending) for (const shape of Object.keys(SCREENS) as Shape[]) expect(draw(state, shape)).toContain('Watching')
      })
    }
    for (const what of ['circle for 2', 'circle for 3', 'circle for 4', 'playing', 'roundEnd', 'gameOver']) expect(seen).toContain(what)
  }, 60_000)
})
