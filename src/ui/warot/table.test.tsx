import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlayingCard, Rank } from '../../engine/cards'
import { playBotGame } from '../../games/warot/bots'
import { createGame, warot, type WarotAction } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { playingCardName } from '../cards/catalogue'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { WarotTable } from './layouts/WarotTable'
import { placesFor } from './layouts/places'
import { LOOK_TIME, NOTHING, tableData, type Selection, type TableActions, type TableData } from './tableData'

const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  pick: nothing, arrange: nothing, hold: nothing, tapLane: nothing, lift: nothing, place: nothing, attack: nothing, use: nothing, draw: nothing,
  answer: nothing, next: nothing, openPanel: nothing,
}
const dataOf = (state: WarotState, more: Partial<Selection> = {}, busy = false) => tableData(warot.viewFor(state, 0), { ...NOTHING, ...more }, [], busy)
const draw = (data: TableData, shape: Shape = 'computer') =>
  renderToStaticMarkup(<WarotTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const act = (state: WarotState, action: WarotAction): WarotState => {
  const result = warot.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

const of = (rank: Rank, suit: 'cups' | 'swords' | 'wands' | 'pentagrams' = 'cups'): PlayingCard => ({ rank, suit })
/** Your turn, with these cards in play on each side. */
const battle = (mine: (PlayingCard | null)[], theirs: (PlayingCard | null)[], hand: PlayingCard[] = [of('4')]): WarotState => {
  const state = createGame(['You', 'Ash'], 5)
  const lanes = (cards: (PlayingCard | null)[], side: string) => cards.map((card, i) => card && { key: `${side}${i}`, card, faceUp: false })
  return {
    ...state,
    phase: 'playing',
    turn: 0,
    players: [
      { ...state.players[0], lanes: lanes(mine, 'm'), hand: hand.map((card, i) => ({ key: `h${i}`, card })) },
      { ...state.players[1], lanes: lanes(theirs, 't') },
    ],
  }
}
/** Everyone has looked at the cards being shown. */
const seen = (state: WarotState) => warot.waitingFor(state).reduce((now, seat) => act(now, { type: 'seen', seat }), state)

describe.each(EVERY_SHAPE)('the Warot table on a %s screen', (shape) => {
  it('begins with six empty lanes, seven cards and only the round to read', () => {
    const data = dataOf(createGame(['You', 'Ash'], 3))
    const html = draw(data, shape)
    expect(html.match(/class="lane-empty"/g)).toHaveLength(6)
    expect(html.match(/class="fan-card/g)).toHaveLength(7)
    expect(data.message).toEqual({ text: 'Round 1', answers: [], timer: null })
  })
  it('shows your cards in play and only the backs of theirs', () => {
    const html = draw(dataOf(battle([of('9'), of('K', 'swords'), null], [of('3', 'wands'), of('A'), { joker: 1 }])), shape)
    expect(html).toContain('Your left lane: 9 of Cups')
    expect(html).toContain('Your right lane: empty')
    expect(html.match(/Their \w+ lane: Face-down card/g)).toHaveLength(3)
    for (const hidden of ['3 of Wands', 'Ace of Cups', 'Joker', 'wands-3', 'cups-A', 'joker-1']) expect(html).not.toContain(hidden)
  })
  it('leaves the places of items, Tarots and perks empty, with no round buttons on the fan', () => {
    const html = draw(dataOf(battle([of('9'), null, null], [of('3'), null, null])), shape)
    expect(html).not.toContain('class="round"')
    expect(html).not.toMatch(/item|perk/i)
  })
  it('keeps all six cards on the table, clear of each other', () => {
    const screen = SCREENS[shape]
    const places = placesFor(screen)
    for (const side of ['you', 'them'] as const) {
      for (const lane of [0, 1, 2]) {
        const { left, top, width, height } = places.lane(side, lane)
        expect(left).toBeGreaterThan(places.side)
        expect(left + width).toBeLessThan(screen.width - places.side)
        expect(top).toBeGreaterThan(places.top)
        expect(top + height!).toBeLessThan(screen.height - places.bottom)
        if (lane < 2) expect(places.lane(side, lane + 1).left).toBeGreaterThan(left + width)
      }
    }
    const [mine, theirs] = [places.lane('you', 0), places.lane('them', 0)]
    expect(mine.top).toBeGreaterThan(theirs.top + theirs.height! + 2)
  })
})

describe('what can be done on the Warot table', () => {
  const fight = battle([of('9'), of('2'), null], [of('3'), null, of('K')])
  const targets = (data: TableData) => data.lanes.filter((lane) => lane.isTarget).map(({ side, lane }) => `${side} ${lane}`)

  it('lights up every card a picked card can hit, and the empty lanes a card from the hand can go in', () => {
    expect(targets(dataOf(fight))).toEqual([])
    expect(targets(dataOf(fight, { lane: 0 }))).toEqual(['them 0', 'them 2'])
    expect(targets(dataOf(fight, { hand: 'h0' }))).toEqual(['you 2'])
    expect(targets(dataOf(fight, { held: 'h0' }))).toEqual(['you 2'])
    expect(targets(dataOf(fight, { lane: 0 }, true))).toEqual([])
    expect(targets(dataOf({ ...fight, turn: 1 }, { lane: 0 }))).toEqual([])
  })
  it('puts Use on a picked card that has an ability, and on no other', () => {
    const uses = (more: Partial<Selection>) => dataOf(fight, more).lanes.flatMap((lane) => lane.uses.map(({ id }) => id))
    expect(uses({})).toEqual([])
    expect(uses({ lane: 0 })).toEqual([])
    expect(uses({ lane: 1 })).toEqual(['two'])
  })
  it('says whose turn it is and never tells you what to do', () => {
    expect(dataOf(fight).message.text).toBe('Your turn')
    expect(dataOf({ ...fight, turn: 1 }).message.text).toBe('Ash is thinking')
    const full = battle([of('9'), of('8'), of('7')], [of('3'), null, null])
    expect(dataOf(full, { hand: 'h0' }).message.text).toBe('Your lanes are full')
  })
  it('asks about a tie, and who goes first', () => {
    const tie = act(battle([of('9'), of('5'), null], [of('9', 'wands'), of('K'), null]), { type: 'attack', seat: 0, lane: 0, target: 0 })
    const data = dataOf(tie)
    expect(data.message.answers.map(({ id }) => id)).toEqual(['stay', 'die'])
    expect(data.lanes.filter((lane) => lane.isUp)).toHaveLength(2)
    let lost = act(battle([of('3'), null, null], [of('9'), of('K'), null]), { type: 'attack', seat: 0, lane: 0, target: 0 })
    lost = act(seen(lost), { type: 'nextRound' })
    expect(dataOf(lost).message).toMatchObject({ text: 'Who goes first?', answers: [{ id: 'you', label: 'You' }, { id: 'them', label: 'Ash' }] })
  })
  it('gives six seconds to look after a Joker, with a button to end it', () => {
    const joker = act(battle([{ joker: 1 }, of('5'), null], [of('9'), of('K'), null]), { type: 'useAbility', seat: 0, lane: 0, ability: 'joker', targets: [] })
    const data = dataOf(joker)
    expect(LOOK_TIME).toBe(6000)
    expect(data.message).toMatchObject({ timer: LOOK_TIME, answers: [{ id: 'seen', label: 'Okay' }] })
    expect(draw(data)).toContain('Their left lane: 9 of Cups')
    expect(draw(dataOf(seen(joker)))).not.toContain('9 of Cups')
  })
})

describe('what stays hidden on the Warot table', () => {
  it('names both cards while a fight is shown, and only the lost one after it', () => {
    const before = battle([of('J', 'wands'), of('5'), null], [of('3', 'swords'), of('K', 'pentagrams'), null])
    const during = act(before, { type: 'attack', seat: 0, lane: 1, target: 1 })
    expect(dataOf(during).message.text).toBe('King of Pentagrams beats 5 of Cups')
    expect(draw(dataOf(during))).toContain('Their middle lane: King of Pentagrams')
    const after = dataOf(seen(during))
    expect(draw(after)).not.toContain('King of Pentagrams')
    expect(JSON.stringify(after)).not.toMatch(/pentagrams-K|King of Pentagrams/)
    expect(after.log.at(-1)).toMatchObject({ who: { name: 'You' }, text: 'attacked. You lost the 5 of Cups' })
  })
  it('says that a 2 was used and in which lane, but never what it became', () => {
    const state = { ...battle([of('9'), null, null], [of('2', 'wands'), null, null]), turn: 1 }
    const after = act(state, { type: 'useAbility', seat: 1, lane: 0, ability: 'two', targets: [] })
    const became = playingCardName(after.players[1].lanes[0]!.card)
    const data = dataOf(after)
    expect(data.log.at(-1)).toMatchObject({ who: { name: 'Ash' }, text: 'used a 2 in the left lane' })
    expect(JSON.stringify({ ...data, hand: [] })).not.toContain(became)
  })
  it('never puts a hidden card of theirs in the table data, in ten whole games', () => {
    for (let seed = 1; seed <= 10; seed++) {
      playBotGame(seed, (state) => {
        const view = warot.viewFor(state, 0)
        const data = tableData(view, NOTHING, [], false)
        const up = new Set(state.pending && 'shown' in state.pending ? state.pending.shown.filter(({ seat }) => seat === 1).map(({ lane }) => lane) : [])
        for (const { side, lane, card } of data.lanes) if (side === 'them' && card && !up.has(lane)) expect(card.name).toBe('Face-down card')
        const lost = state.players.flatMap((player) => player.lost.map(({ card }) => playingCardName(card)))
        for (const { text } of data.log) for (const [name] of text.matchAll(/(?:Ace|King|Queen|Jack|\d+) of \w+/g)) expect(lost).toContain(name)
      })
    }
  })
})
