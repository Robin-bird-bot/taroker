import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { taroker } from '../../games/taroker/rules'
import { withPlayer, type RitualId, type TarokerState } from '../../games/taroker/state'
import { act, altarWith, choose, newRound, playRituals, throughAltar, withRituals } from '../../games/taroker/testing'
import { screenFor } from '../table/screen'
import { afterEach as viewsAfterEach, keptCards } from './effects/steps'
import { Altar } from './layouts/Altar'
import { altarLayout, type Box } from './layouts/altarPlaces'
import { NOTHING } from './picks'
import { tableData } from './tableData'

const SCREENS = [[1440, 900], [844, 390], [667, 331], [390, 720], [375, 640]].map(([wide, high]) => screenFor(wide, high))
const nothing = () => {}
const actions = { place: nothing, takeBack: nothing, throwAway: nothing, begin: nothing }
const altarOf = (state: TarokerState, seat = 0) => tableData(taroker.viewFor(state, seat), NOTHING, [], false).altar
const draw = (state: TarokerState, screen = SCREENS[0]) => renderToStaticMarkup(<Altar altar={altarOf(state)!} sky={null} screen={screen} ready actions={actions} />)
const SOME: RitualId[] = [85, 75, 59, 97, 48, 71, 72]

describe('the altar', () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7])('with %i Rituals to choose from, on every screen', (count) => {
    const state = altarWith(SOME.slice(0, count))
    for (const screen of SCREENS) {
      const html = draw(state, screen)
      expect(html.match(/data-held="/g) ?? []).toHaveLength(count)
      expect(html.match(/data-place="/g)).toHaveLength(3)
      expect(html.match(/class="candle lit"/g)).toHaveLength(1)
    }
  })
  it.each([0, 1, 3, 4, 5, 6, 7])('%i Rituals, the stone, its places and Begin all fit, and nothing covers anything else', (count) => {
    for (const { shape, width, height } of SCREENS) {
      const { held, stone, places, carved, begin, item } = altarLayout({ shape, width, height }, count)
      const inside = ({ x, y, wide, high }: Box) => x >= -0.01 && y >= -0.01 && x + wide <= width + 0.01 && y + high <= height + 0.01
      expect([shape, [held, ...places, carved, begin].map(inside)]).toEqual([shape, Array(6).fill(true)])
      for (const place of places) expect(held.y + (shape === 'upright' ? held.high : item)).toBeLessThanOrEqual(place.y + 0.01)
      expect(begin.y).toBeGreaterThanOrEqual(places[0].y + places[0].high)
      expect(stone.wide).toBeLessThanOrEqual(width)
    }
  })
  it('is there for everyone until they begin, each with their own', () => {
    const state = act(altarWith([85, 75]), { type: 'place', seat: 0, ritual: 85 })
    expect(altarOf(state)!.places[0]?.ritual.id).toBe(85)
    expect(altarOf(state, 1)!.places).toEqual([null, null, null])
    const begun = act(state, { type: 'begin', seat: 0 })
    expect([altarOf(begun), altarOf(begun, 1) !== null]).toEqual([null, true])
  })
  it('then shows what you chose, and who everyone is waiting for', () => {
    const state = act(act(altarWith([85, 75]), { type: 'place', seat: 0, ritual: 85 }), { type: 'begin', seat: 0 })
    const dataFor = (each: TarokerState, seat: number) => tableData(taroker.viewFor(each, seat), NOTHING, [], false)
    const ritualsOf = (each: TarokerState, seat: number) => dataFor(each, seat).players.find((player) => player.seat === 0)!.rituals.map(({ ritual }) => ritual.id)
    expect([ritualsOf(state, 0), ritualsOf(state, 1), dataFor(state, 0).rituals.map(({ id }) => id)]).toEqual([[85], [], [75]])
    expect(dataFor(state, 0).message).toBe('Waiting for Ash and Vesper')
    expect(dataFor(act(state, { type: 'begin', seat: 2 }), 0).message).toBe('Waiting for Ash')
    expect(ritualsOf(throughAltar(state), 1)).toEqual([85])
  })
  it('lights a candle for each Ritual on it, and says why the next one cannot go there', () => {
    let state = altarWith([85, 75, 59, 97, 48])
    expect(altarOf(state)!.held.find(({ ritual }) => ritual.id === 48)!.refusal).toBe(null)
    for (const ritual of [85, 75, 97] as RitualId[]) state = act(state, { type: 'place', seat: 0, ritual })
    const { held, places } = altarOf(state)!
    expect(held.map(({ isPlaced }) => isPlaced)).toEqual([true, true, false, true, false])
    expect(held.filter(({ refusal }) => refusal).map(({ refusal }) => refusal)).toEqual(['The altar is full.', 'The altar is full.'])
    expect(places.map((place) => place?.ritual.id)).toEqual([85, 75, 97])
    expect(draw(state).match(/class="candle lit"/g)).toHaveLength(4)
    expect(draw(state).match(/refused/g)).toHaveLength(2)
  })
  it('shows what a Sigil can be attached to, what a Relic can be found and what can be wrapped', () => {
    const state = altarWith([48, 75, 84, 71, 68, 72, 85])
    const { held } = altarOf(withPlayer(state, 0, ({ ritualDeck }) => ({ ritualDeck: ritualDeck.filter((id) => ![60, 97].includes(id)), usedRituals: [60, 97] })))!
    const partners = (id: number) => held.find(({ ritual }) => ritual.id === id)!.partners?.map((ritual) => ritual.id)
    expect(partners(48)).toEqual([75, 84])
    expect(partners(71)).toEqual([68])
    expect(partners(72)).toEqual([60])
    expect(partners(85)).toBe(undefined)
  })
  it('a Sigil from an earlier round takes a place, with what it is attached to, and can be thrown away', () => {
    const state = withPlayer(altarWith([85, 97, 98]), 0, () => ({ active: [{ id: 48, with: { id: 84 } }] }))
    expect(altarOf(state)!.places.map((place) => place && [place.ritual.id, place.isOld, place.small.map(({ id }) => id)])).toEqual([[48, true, [84]], null, null])
    const two = act(act(state, { type: 'place', seat: 0, ritual: 85 }), { type: 'place', seat: 0, ritual: 97 })
    expect(altarOf(two)!.held.find(({ ritual }) => ritual.id === 98)!.refusal).toBe('The altar is full.')
    const thrown = act(two, { type: 'throwAway', seat: 0, ritual: 48 })
    expect(altarOf(thrown)!.held.find(({ ritual }) => ritual.id === 98)!.refusal).toBe(null)
  })
})

describe('a game loaded in the middle of', () => {
  const again = (state: TarokerState): TarokerState => JSON.parse(JSON.stringify(state))
  it('the altar shows the same altar, and can go on', () => {
    const state = act(altarWith([85, 75, 48]), { type: 'place', seat: 0, ritual: 85 })
    expect(altarOf(again(state))).toEqual(altarOf(state))
    expect(act(again(state), { type: 'begin', seat: 0 })).toEqual(act(state, { type: 'begin', seat: 0 }))
  })
  it.each([[79, ['A', 'K', '4', '2']], [235, ['7']], [57, ['cups']], [217, ['cups', 'swords']]] as [RitualId, string[]][])('a question of Ritual %i asks it again', (id, picks) => {
    const state = withRituals([id])
    const data = (each: TarokerState) => tableData(taroker.viewFor(each, 0), NOTHING, [], false).choice
    expect(data(state)).not.toBe(null)
    expect(data(again(state))).toEqual(data(state))
    expect(choose(again(state), ...picks)).toEqual(choose(state, ...picks))
  })
})

describe('one move shown step by step', () => {
  const views = (from: TarokerState, to: TarokerState) => viewsAfterEach(taroker.viewFor(from, 0), taroker.viewFor(to, 0), from.log.length)
  it('goes back to where it started, one entry of the log at a time', () => {
    const from = altarWith([240, 85, 206])
    const to = playRituals(from, 240, 85, 206)
    const steps = views(from, to)
    expect([...steps.keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: to.log.length - from.log.length + 1 }, (_, i) => from.log.length - 1 + i))
    expect(steps.get(to.log.length - 1)!.hand).toEqual(to.players[0].hand)
    const first = steps.get(from.log.length - 1)!
    expect([first.players[0].score, first.log]).toEqual([0, from.log])
    expect(first.players[0].cardsToDraw + first.hand.length).toBe(to.players[0].draw.length + to.players[0].hand.length)
  })
  it('cards kept with Tome of Dimensions never leave the hand', () => {
    const from = withRituals([85])
    const to = throughAltar(newRound(from))
    expect(keptCards(taroker.viewFor(from, 0), taroker.viewFor(to, 0))).toEqual([])
  })
})
