import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { WAROT_SPELLS } from '../../data'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { act, pass, spell, table, tomes, type Side } from '../../games/warot/testing'
import { SHAPES, screenFor, type Shape } from '../table/screen'
import { askFor, openTome, type Casting } from './casting'
import { WarotTable } from './layouts/WarotTable'
import { placesFor, type Box } from './layouts/places'
import { NOTHING, tableData, type TableActions } from './tableData'

const SIZES = [[1440, 900], [1920, 1080], [844, 390], [667, 331], [390, 844], [390, 720], [375, 640]] as const
const PLENTY = { red: 2, blue: 2, white: 3 }
const ready = (ids: string, you: Side = {}, them: Side = {}) =>
  tomes(table({ lanes: ['7S', '9S', null], hand: ['5S', '6P'], mana: PLENTY, ...you }, { lanes: ['8C', 'QC', '4C'], hand: ['3W', '10W'], mana: { red: 1 }, ...them }), ids)
const nothing = () => {}
const actions = new Proxy({} as TableActions, { get: () => nothing })
const dataOf = (state: WarotState, tome: Casting | null = null, busy = false, seat = 0) => tableData(warot.viewFor(state, seat), { ...NOTHING, tome }, [], busy)
const draw = (state: WarotState, tome: Casting | null = null, shape: Shape = 'computer') => {
  const [width, height] = { computer: [1440, 900], sideways: [667, 331], upright: [375, 640] }[shape]
  return renderToStaticMarkup(<WarotTable data={dataOf(state, tome)} actions={actions} covered={false} screen={screenFor(width, height)} />)
}
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0
const ask = (state: WarotState, tome: string, more: Partial<Casting> = {}) => askFor(warot.viewFor(state, 0).slots.find((slot) => slot?.key === tome)!, { ...openTome(tome), ...more })
const targets = (data: ReturnType<typeof dataOf>) => data.lanes.filter(({ isTarget }) => isTarget).map(({ side, lane }) => `${side} ${lane}`)
const them = (lane: number) => ({ seat: 1, lane })

describe('what a spell asks for', () => {
  it('comes to an end for every spell there is, and what is then chosen is allowed', () => {
    for (const { id } of WAROT_SPELLS) {
      // Every way through the questions, always with the first and the last thing to choose from.
      const state = ready(id)
      let uses = 0
      const follow = (casting: Casting, steps: number): void => {
        expect(steps, id).toBeLessThan(6)
        const now = ask(state, id, casting)!
        expect(now, id).not.toBeNull()
        const cast = (more: object) => {
          act(state, { type: 'cast', seat: 0, tome: id, at: now.at, ...more })
          uses++
        }
        if (now.what === 'nothing') return cast(now.cast)
        if (now.what === 'mana') return now.amounts.forEach((mana) => cast({ mana }))
        if ('cards' in now) return now.cards.forEach((card) => cast({ cards: [card] }))
        if (now.what === 'open' && now.isFree) follow({ ...casting, isOn: true }, steps + 1)
        for (const target of now.targets) follow({ ...casting, at: [...now.at, target], isOn: true }, steps + 1)
      }
      follow(openTome(id), 0)
      expect(uses, id).toBeGreaterThan(0)
    }
  })
  it('is one card, two, or none', () => {
    expect(ask(ready('firebolt'), 'firebolt')).toMatchObject({ what: 'open', isFree: false, targets: [them(0), them(1), them(2)] })
    expect(ask(ready('firebolt'), 'firebolt', { at: [them(1)], isOn: true })).toMatchObject({ what: 'nothing', cast: { at: [them(1)] } })
    expect(ask(ready('thunderbolt'), 'thunderbolt', { at: [them(1)], isOn: true })).toMatchObject({ what: 'target', targets: [them(0), them(2)] })
    expect(ask(ready('summon'), 'summon')).toMatchObject({ what: 'open', isFree: true, targets: [] })
  })
  it('is not asked when there is only one thing to choose', () => {
    const state = ready('thunderbolt', {}, { lanes: ['8C', 'QC', null] })
    expect(ask(state, 'thunderbolt', { at: [them(0)], isOn: true })).toMatchObject({ what: 'nothing', at: [them(0), them(1)] })
  })
  it('is how much mana, each amount once, with coloured mana first', () => {
    const now = ask(ready('manabolt'), 'manabolt', { at: [them(0)], isOn: true })
    expect(now).toMatchObject({ what: 'mana' })
    expect(now!.what === 'mana' && now!.amounts.map(({ red, blue, white }) => [red + blue, white])).toEqual([[1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3]])
  })
  it('is both for Polymorph with two white mana: a card, or any of them', () => {
    expect(ask(ready('polymorph'), 'polymorph')).toMatchObject({ isFree: true, targets: [them(0), them(1), them(2)] })
    expect(ask(ready('polymorph', { mana: { red: 2 } }), 'polymorph')).toMatchObject({ isFree: true, targets: [] })
    expect(dataOf(ready('polymorph'), openTome('polymorph')).openTome?.button).toBe('Random')
  })
  it('is any number of cards for Warp, in the lanes and in the hand', () => {
    const state = ready('warp')
    const data = dataOf(state, { ...openTome('warp'), isOn: true, cards: ['0-0'] })
    expect(targets(data)).toEqual(['you 0', 'you 1'])
    expect(data.hand.every(({ isMuted }) => !isMuted)).toBe(true)
    expect(data.lanes.filter(({ isChosen }) => isChosen).map(({ side, lane }) => `${side} ${lane}`)).toEqual(['you 0'])
    expect(data.message).toMatchObject({ text: 'Warp 1', answers: [{ id: 'cast', isOff: false }, { id: 'back' }] })
    expect(dataOf(state, { ...openTome('warp'), isOn: true }).message.answers[0]).toMatchObject({ id: 'cast', isOff: true })
  })
})

describe.each(Object.keys(SHAPES) as Shape[])('tomes on a %s screen', (shape) => {
  it('lie in your slots, with what is left of them empty, and only their backs are seen from the other side', () => {
    const state = tomes(ready('firebolt ward'), 'gale', 1)
    const html = draw(state, null, shape)
    expect(count(html, /data-tome="/g)).toBe(2)
    expect(html).toContain('Firebolt: 4 damage to a card.')
    expect(count(html, /spell-back/g)).toBe(1)
    expect(count(html, /spell-empty/g)).toBe(1 + 2)
    expect(html).not.toContain('Gale')
  })
  it('are four with the Hierophant, and say how often they can still be used', () => {
    const start = ready('firebolt ward gale warp', { tarots: ['hierophant'] })
    const html = draw(act(start, spell('firebolt', 0)), null, shape)
    expect(count(html, /data-tome="/g)).toBe(4)
    expect(html).toContain('4 damage to a card. 1 use left.')
    expect(count(html, /2 uses left/g)).toBe(3)
    // Used a second time it is gone, and the others move up.
    const again = draw(act(pass(pass(act(start, spell('firebolt', 0)))), spell('firebolt', 0)), null, shape)
    expect([count(again, /data-tome="/g), again.includes('Firebolt: ')]).toEqual([3, false])
  })
  it('show nothing at all in a game without spells', () => {
    expect(draw(table({ lanes: ['7S'] }, { lanes: ['8C'] }), null, shape)).not.toContain('spell-')
  })
  it('one that is open is large, lights what it can hit, and has a button to put it back', () => {
    const html = draw(ready('firebolt'), openTome('firebolt'), shape)
    expect(html).toContain('spell-open')
    expect(html).toContain('>Back</button>')
    expect(html).not.toContain('>Cast</button>')
    expect(count(html, /data-target/g)).toBe(3)
    expect(draw(ready('summon'), openTome('summon'), shape)).toContain('>Cast</button>')
  })
})

describe('room for the tomes', () => {
  const box = ({ left, top, width }: Box, tall = 1.4) => ({ left, top, right: left + width, bottom: top + width * tall })
  const isApart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
  it.each(SIZES)('three or four of them cover nothing else at %i x %i', (width, height) => {
    const screen = screenFor(width, height)
    const places = placesFor(screen, 4)
    for (const slots of [3, 4]) {
      for (const side of ['you', 'them'] as const) {
        const { tome, gap, left, top } = places.tomes(side, slots)!
        const last = box({ left: left + (slots - 1) * (tome + gap), top, width: tome })
        expect(left).toBeGreaterThan(0)
        expect(top).toBeGreaterThan(0)
        expect(last.bottom).toBeLessThanOrEqual(screen.height)
        const all = { left, top, right: last.right, bottom: last.bottom }
        for (let lane = 0; lane < 4; lane++) expect(isApart(all, box(places.lane(side, lane)))).toBe(true)
        expect(isApart(all, box(places.tarots(side), 1))).toBe(true)
        // Yours and theirs are never in each other's way either.
        const other = places.tomes(side === 'you' ? 'them' : 'you', slots)!
        expect(isApart(all, box({ ...other, width: other.width }, tome * 1.4 / other.width))).toBe(true)
      }
    }
  })
})

describe('marks that spells leave on a card', () => {
  it('can be read by both, also on a card that lies face down', () => {
    const hit = act(ready('firebolt', {}, { lanes: ['8C', 'QC', '4C'] }), spell('firebolt', 1))
    expect(dataOf(hit).lanes.find(({ side, lane }) => side === 'them' && lane === 1)?.card?.name).toBe('Face-down card, 4 damage')
    const frozen = act(ready('iceblock'), spell('iceblock', 0))
    for (const seat of [0, 1]) expect(dataOf(frozen, null, false, seat).lanes.find(({ side, lane }) => side === (seat ? 'you' : 'them') && lane === 0)?.card?.look.isFrozen).toBe(true)
  })
  it('an enraged card says so from the start, and in its turn nothing else can be done', () => {
    const state = act(ready('enrage'), spell('enrage', 0))
    const marked = (now: WarotState, seat: number) => dataOf(now, null, false, seat).lanes.filter(({ card }) => card?.look.isRaging).map(({ side, lane }) => `${side} ${lane}`)
    expect([marked(state, 0), marked(state, 1)]).toEqual([['them 0'], ['you 0']])
    const now = dataOf(pass(state), null, false, 1)
    expect(now.message.text).toBe('An enraged card has to attack')
    expect(now.canDraw).toBe(false)
  })
  it('nothing about a card is said that the other one may not know', () => {
    const text = (rank: string) => JSON.stringify(dataOf(act(ready('firebolt', {}, { lanes: [`${rank}C`, 'QC'], deck: [] }), spell('firebolt', 0))).lanes.filter(({ side }) => side === 'them'))
    expect(text('9')).toBe(text('K'))
  })
})
