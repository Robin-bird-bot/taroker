import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createGame, taroker } from '../../games/taroker/rules'
import { STANDARD, type GameSettings } from '../../games/taroker/settings'
import { withPlayer, type RitualId, type TarokerState } from '../../games/taroker/state'
import { act, altarWith, choose, holdRituals, newRound, playRituals, throughAltar, withRituals } from '../../games/taroker/testing'
import { screenFor } from '../table/screen'
import { afterEach as viewsAfterEach, keptCards } from './effects/steps'
import { Altar } from './layouts/Altar'
import { altarLayout, newPlace, type Box } from './layouts/altarPlaces'
import { Circle } from './layouts/Circle'
import { circleLayout, isBeside } from './layouts/circlePlaces'
import { NOTHING } from './picks'
import { tableData } from './tableData'

const SCREENS = [[1440, 900], [844, 390], [667, 331], [390, 720], [375, 640]].map(([wide, high]) => screenFor(wide, high))
const nothing = () => {}
const actions = { place: nothing, takeBack: nothing, throwAway: nothing, turnOver: nothing, begin: nothing }
const altarOf = (state: TarokerState, seat = 0) => tableData(taroker.viewFor(state, seat), NOTHING, [], false).altar
/** What lies on each place. */
const laidOn = (altar: ReturnType<typeof altarOf>) => altar!.places.map((place) => (place && place !== 'locked' ? place : null))
const draw = (state: TarokerState, screen = SCREENS[0]) => renderToStaticMarkup(<Altar altar={altarOf(state)!} sky={null} screen={screen} ready actions={actions} />)
const SOME: RitualId[] = [85, 75, 59, 97, 48, 71, 72, 58, 61, 90, 50, 69]

describe('the altar', () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12])('with %i Rituals to choose from, on every screen', (count) => {
    const state = altarWith(SOME.slice(0, count))
    for (const screen of SCREENS) {
      const html = draw(state, screen)
      expect(html.match(/data-held="/g) ?? []).toHaveLength(count)
      expect(html.match(/data-place="/g)).toHaveLength(3)
      expect(html.match(/class="candle lit"/g)).toHaveLength(1)
    }
  })
  it.each([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 12])('%i Rituals, the stone, its places and Begin all fit, and nothing covers anything else', (count) => {
    for (const { shape, width, height } of SCREENS) {
      const { held, stone, places, carved, begin, item, perRow } = altarLayout({ shape, width, height }, count)
      const inside = ({ x, y, wide, high }: Box) => x >= -0.01 && y >= -0.01 && x + wide <= width + 0.01 && y + high <= height + 0.01
      expect([shape, [held, ...places, carved, begin].map(inside)]).toEqual([shape, Array(6).fill(true)])
      for (const place of places) expect(held.y + (shape === 'upright' || perRow ? held.high : item)).toBeLessThanOrEqual(place.y + 0.01)
      expect(begin.y).toBeGreaterThanOrEqual(places[0].y + places[0].high)
      expect(stone.wide).toBeLessThanOrEqual(width)
    }
  })
  it('has seven or more in rows, two of them on a computer', () => {
    const [computer, sideways, upright] = (['computer', 'sideways', 'upright'] as const).map((shape) => SCREENS.find((screen) => screen.shape === shape)!)
    expect([6, 7, 8, 9, 10].map((count) => altarLayout(computer, count).perRow)).toEqual([null, 4, 4, 5, 5])
    expect([6, 7, 10].map((count) => altarLayout(sideways, count).perRow)).toEqual([null, 4, 4])
    expect(altarLayout(upright, 10).perRow).toBe(null)
  })
  it('is there for everyone until they begin, each with their own', () => {
    const state = act(altarWith([85, 75]), { type: 'place', seat: 0, ritual: 85 })
    expect(laidOn(altarOf(state))[0]?.ritual.id).toBe(85)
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
  it('opens the middle place in round 1, the left one in round 2 and the right one in round 3', () => {
    const inRound = (round: number) => altarOf({ ...altarWith([85, 75, 97]), round })!.places
    expect([1, 2, 3, 4].map(inRound)).toEqual([['locked', null, 'locked'], [null, null, 'locked'], [null, null, null], [null, null, null]])
    expect([newPlace(1), newPlace(2), newPlace(3)]).toEqual([1, 0, 2])
    // What is laid down first goes to the first open place.
    const first = act({ ...altarWith([85, 75]), round: 1 }, { type: 'place', seat: 0, ritual: 75 })
    expect(altarOf(first)!.places.map((place) => (place === 'locked' ? place : place?.ritual.id))).toEqual(['locked', 75, 'locked'])
    expect(draw(first).match(/altar-lock/g)).toHaveLength(2)
    expect(draw(first).match(/class="candle lit"/g)).toHaveLength(2)
  })
  it('has as many places as the game was set to', () => {
    const with_ = (change: Partial<GameSettings>, round = 1) => altarOf({ ...altarWith([85, 75, 97]), round, settings: { ...STANDARD, ...change } })!.places
    expect(with_({ places: 'open' })).toEqual([null, null, null])
    expect(with_({ places: 'open', locked: 1 })).toEqual([null, null, 'locked'])
    expect(with_({ locked: 2 }, 5)).toEqual(['locked', null, 'locked'])
  })
  it('is gone for good, with everything about it, in a game without Rituals', () => {
    const state = createGame(['You', 'Ash'], 4, { ...STANDARD, rituals: false, burdens: 'off' })
    const data = tableData(taroker.viewFor(state, 0), NOTHING, [], false)
    expect([state.phase, data.altar, data.places, data.rituals]).toEqual(['playing', null, 0, []])
  })
  it('shows a Ritual you have just drawn face down, and nothing of what it is', () => {
    const state = altarWith([85, 75, 97])
    const { altar } = tableData(taroker.viewFor(state, 0), NOTHING, [], false, [75, 97])
    expect(altar!.held.map(({ isClosed }) => isClosed)).toEqual([false, true, true])
    const html = renderToStaticMarkup(<Altar altar={altar!} sky={null} screen={SCREENS[0]} ready actions={actions} />)
    expect(html.match(/class="kinds"/g)).toHaveLength(2)
    expect(html).toContain('Potion of Heartiness')
    expect(html).not.toMatch(/Tome of Scouting|Bounty of Kings/)
  })
  it('lights a candle for each Ritual on it, and says why the next one cannot go there', () => {
    let state = altarWith([85, 75, 59, 97, 48])
    expect(altarOf(state)!.held.find(({ ritual }) => ritual.id === 48)!.refusal).toBe(null)
    for (const ritual of [85, 75, 97] as RitualId[]) state = act(state, { type: 'place', seat: 0, ritual })
    const { held } = altarOf(state)!
    const places = laidOn(altarOf(state))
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
    expect(laidOn(altarOf(state)).map((place) => place && [place.ritual.id, place.isOld, place.small.map(({ id }) => id)])).toEqual([[48, true, [84]], null, null])
    const two = act(act(state, { type: 'place', seat: 0, ritual: 85 }), { type: 'place', seat: 0, ritual: 97 })
    expect(altarOf(two)!.held.find(({ ritual }) => ritual.id === 98)!.refusal).toBe('The altar is full.')
    const thrown = act(two, { type: 'throwAway', seat: 0, ritual: 48 })
    expect(altarOf(thrown)!.held.find(({ ritual }) => ritual.id === 98)!.refusal).toBe(null)
  })
})

describe('the ritual circle', () => {
  const circleOf = (state: TarokerState, seat = 0) => tableData(taroker.viewFor(state, seat), NOTHING, [], false).circle
  const begin = (state: TarokerState, ...seats: number[]) => seats.reduce((now, seat) => act(now, { type: 'begin', seat }), state)
  const drawn = (state: TarokerState, screen = SCREENS[0]) => renderToStaticMarkup(<Circle circle={circleOf(state)!} screen={screen} onLook={nothing} />)

  it('is there for whoever is ready, for as long as anyone is not', () => {
    const state = altarWith([85, 75])
    expect(circleOf(state)).toBe(null)
    expect(circleOf(begin(state, 0))!.seats.map(({ seat, isReady }) => [seat, isReady])).toEqual([[1, false], [2, false], [0, true]])
    expect(circleOf(begin(state, 0, 2))!.seats.map(({ isReady }) => isReady)).toEqual([false, true, true])
    // Whoever is still choosing sees their altar, and nothing of this.
    expect(circleOf(begin(state, 0, 2), 1)).toBe(null)
    expect(circleOf(begin(state, 0, 2, 1))).toBe(null)
    // With nobody left to wait for, it only opens to show what everyone picked.
    expect(circleOf(begin(state, 2, 1, 0))).toBe(null)
  })
  it('shows what everyone picked, with one player standing out', () => {
    const view = taroker.viewFor(begin(altarWith([85, 75]), 2, 1, 0), 0)
    const { circle } = tableData({ ...view, isAtCircle: true, picker: 1 }, NOTHING, [], false)
    expect(circle).toMatchObject({ label: 'What everyone picked', isShowing: true })
    expect(circle!.seats.filter(({ isPicker }) => isPicker).map(({ seat }) => seat)).toEqual([1])
    expect(renderToStaticMarkup(<Circle circle={circle!} screen={SCREENS[0]} onLook={nothing} />)).toMatch(/class="circle +showing"[^]*class="ready picker/)
  })
  it('shows your own Rituals, and never what someone else has chosen', () => {
    let state = act(altarWith([85, 75]), { type: 'place', seat: 0, ritual: 85 })
    state = holdRituals(state, 1, [97])
    state = begin(act(state, { type: 'place', seat: 1, ritual: 97 }), 1, 0)
    expect(circleOf(state)!.seats.map(({ rituals }) => rituals.map(({ ritual }) => ritual.id))).toEqual([[], [], [85]])
    expect(circleOf(state, 1)!.seats.map(({ rituals }) => rituals.map(({ ritual }) => ritual.id))).toEqual([[], [], [97]])
    expect(drawn(state)).toContain('Waiting for Vesper')
  })
  it('is only for those in a tiebreak, also when you are not one of them', () => {
    const all = altarWith([], { seats: 4 })
    const tied = { ...all, tiebreak: 1, inRound: [1, 3], players: all.players.map((player, seat) => ({ ...player, choosing: seat % 2 ? player.choosing : null })) }
    expect(circleOf(tied)!.seats.map(({ seat }) => seat)).toEqual([1, 3])
  })
  it.each([[1], [2], [3]])('everything fits with %i others, on every screen, with three Rituals each', (others) => {
    for (const { shape, width, height } of SCREENS) {
      const layout = circleLayout({ shape, height }, others)
      const { circle, portal, item, portrait, you } = layout
      // The name is under the portrait, and below that the Rituals, unless they are beside it.
      const [name, row] = [shape === 'computer' ? 2.8 : 2.4, 3 * item + 1.2]
      const boxesOf = ([x, y]: [number, number], beside: boolean): Box[] => {
        const high = portrait + name + (beside ? 0 : 1.1 + item)
        const player = { x: x - portrait / 2, y: y - high / 2, wide: portrait, high: portrait + name }
        return [player, beside ? { x: x + portrait / 2 + 1.6, y: y - item / 2, wide: row, high: item } : { x: x - row / 2, y: player.y + portrait + name + 1.1, wide: row, high: item }]
      }
      const boxes = [...boxesOf(you, true), ...layout.others.flatMap((at, i) => boxesOf(at, isBeside(shape, false, others, i)))]
      for (const { x, y, wide, high } of [...boxes, circle, portal]) {
        expect([shape, height, x >= 0, y >= 0, x + wide <= width, y + high <= height]).toEqual([shape, height, true, true, true, true])
      }
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.wide <= b.x || b.x + b.wide <= a.x || a.y + a.high <= b.y || b.y + b.high <= a.y).toBe(true)
    }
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
