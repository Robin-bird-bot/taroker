import { describe, expect, it } from 'vitest'
import { WAROT_WAR_ITEMS } from '../../data'
import { newTarot } from '../../games/warot/picks'
import { deal } from '../../games/warot/rounds'
import { warot } from '../../games/warot/rules'
import { act, having, table } from '../../games/warot/testing'
import { screenFor } from '../table/screen'
import { armingOf, groundOn, toggled, turnedInfo, type ArmCard } from './itemData'
import { placesFor, type Box, type Places } from './layouts/places'
import { tryItem } from './dev/tries'
import type { Side } from './tableData'

const SIDES: Side[] = ['you', 'them']
/** Somebody with these items, as a round begins. */
const choosing = (...items: string[]) => {
  const start = having(table({}, { tarots: ['sun', 'moon'] }), { items })
  return deal({ ...start, phase: 'between', players: start.players.map((player, seat) => ({ ...player, tarots: seat ? [newTarot('sun'), newTarot('moon')] : [] })) })
}

describe('choosing War items', () => {
  it('shows each kind once, how many there are of it, and what it asks', () => {
    const info = armingOf(warot.viewFor(choosing('storm', 'battle', 'battle', 'null', 'revelation'), 0))!
    expect(info.cards.map(({ id, count, asks }) => [id, count, asks])).toEqual([['storm', 1, 'side'], ['battle', 2, 'nothing'], ['null', 1, 'tarot'], ['revelation', 1, 'rank']])
    expect(info.sides.map(({ side, label }) => [side, label])).toEqual([[1, 'Ash’s side'], [0, 'Your side']].map(([side, label]) => [side, side === 1 ? expect.stringMatching(/side$/) : label]))
    expect(info.cards[2].tarots.map(({ id }) => id)).toEqual(['sun', 'moon'])
    expect(info.cards[3].ranks.length).toBeGreaterThan(8)
  })
  it('is over for you as soon as you have chosen, and the other one is not told what', () => {
    const state = choosing('holy')
    expect(armingOf(warot.viewFor(state, 0))!.cards.map(({ asks }) => asks)).toEqual(['side'])
    const done = act(state, { type: 'arm', seat: 0, items: [{ item: 'holy', side: 0 }] })
    if (done.phase !== 'arming') return
    expect(armingOf(warot.viewFor(done, 0))).toBeNull()
    expect(JSON.stringify(warot.viewFor(done, 1))).not.toContain('holy')
  })
  it('picks up to so many, with one Battlefield at a time, and the first makes way', () => {
    const one = (id: string, isField = false): ArmCard => ({ id, name: id, text: '', count: 1, isField, asks: 'nothing', ranks: [], tarots: [] })
    const cards = [one('a'), one('b'), one('c'), one('x', true), one('y', true)]
    const info = { most: 3, cards, sides: [] }
    const pick = (...ids: string[]) => ids.reduce<string[]>((picked, id) => toggled(picked, cards.find((card) => card.id === id)!, info), [])
    expect(pick('a', 'x', 'y')).toEqual(['a', 'y'])
    expect(pick('a', 'b', 'a')).toEqual(['b'])
    expect(pick('a', 'b', 'c', 'x')).toEqual(['b', 'c', 'x'])
  })
  it('can be turned over, every one of them', () => {
    const view = warot.viewFor(choosing('storm'), 0)
    for (const { id } of WAROT_WAR_ITEMS) expect(turnedInfo(view, { seat: 0, item: id }).id).toBe(id)
    expect(turnedInfo(view, { seat: 0, item: 'null', tarot: 'moon' }).tarot?.id).toBe('moon')
  })
})

describe('the test panel', () => {
  it.each(WAROT_WAR_ITEMS.map(({ id }) => id))('can show %s from both sides', (id) => {
    const mine = tryItem(id).before(table({}, {}))
    expect(mine.phase).toBe('arming')
    expect(armingOf(warot.viewFor(mine, 0))!.cards.map((card) => [card.id, card.asks !== null])).toEqual([[id, true]])
    const { before, moves } = tryItem(id, 1)
    const theirs = before(table({}, {}))
    const after = moves!(theirs).reduce((state, move) => act(state, move), theirs)
    expect(after.log.some((entry) => entry.type === 'armed' && entry.seat === 1) || after.phase !== 'arming').toBe(true)
  })
})

describe('a Battlefield', () => {
  it('lies over one half or over both, from where you sit', () => {
    const on = (seats: number[]) => {
      const state = choosing('storm')
      const view = warot.viewFor({ ...state, players: state.players.map((player, seat) => ({ ...player, ...(seats.includes(seat) && { ground: 'icy' }) })) }, 0)
      return groundOn(view)?.part ?? null
    }
    expect([on([]), on([0]), on([1]), on([0, 1])]).toEqual([null, 'low', 'top', 'all'])
  })
})

const SIZES = [[1440, 900], [1024, 700], [844, 390], [667, 331], [390, 844], [390, 720], [375, 640]] as const
type Placed = Pick<Box, 'left' | 'top' | 'width'> & { height: number }
const meet = (a: Placed, b: Placed, slack = 0) => a.left + slack < b.left + b.width && b.left + slack < a.left + a.width && a.top + slack < b.top + b.height && b.top + slack < a.top + a.height

describe.each(SIZES)('plans and banners at %i x %i', (wide, high) => {
  const screen = screenFor(wide, high)
  it.each([3, 4, 5])('lie off the cards and off each other, with %i lanes', (lanes) => {
    const places: Places = placesFor(screen, lanes)
    const cards = SIDES.flatMap((side) => Array.from({ length: lanes }, (_, lane) => places.lane(side, lane) as Placed))
    for (const count of [1, 2, 3]) {
      const plans = SIDES.flatMap((side) => Array.from({ length: count }, (_, i) => places.planAt(side, i, count) as Placed))
      const banners = SIDES.flatMap((side) => Array.from({ length: count }, (_, i) => places.bannerAt(side, i, count, true) as Placed))
      for (const box of [...plans, ...banners]) {
        expect(box.left, JSON.stringify(box)).toBeGreaterThan(-3)
        expect(box.left + box.width).toBeLessThan(screen.width + 3)
      }
      for (const card of cards) for (const box of [...plans, ...banners]) expect(meet(card, box, 1.3), JSON.stringify([card, box])).toBe(false)
      plans.forEach((plan, i) => plans.slice(i + 1).forEach((other) => expect(meet(plan, other, 0.6), JSON.stringify([plan, other])).toBe(false)))
      for (const plan of plans) for (const banner of banners) expect(meet(plan, banner, 1.3), JSON.stringify([plan, banner])).toBe(false)
    }
  })
})
