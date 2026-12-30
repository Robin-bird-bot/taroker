import { describe, expect, it } from 'vitest'
import { NEWCOMER } from '../engine/people'
import { keyOf } from '../games/taroker/cards'
import { STANDARD } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import type { TarokerView } from '../games/taroker/view'
import { Hub, tarokerBrain, warotBrain, type Device } from './hub.testing'
import { CODE_LENGTH, CODE_LETTERS, isCode, type FromRoom } from './messages'
import { codeFrom, FORGOTTEN, PATIENCE } from './room'

const names = (hub: Hub) => hub.devices.find(({ room }) => room)!.room!.seats.map(({ person, kind }) => (kind === 'computer' ? `(${person.name})` : person.name))
const awake = (device: Device) => device.room!.seats.map(({ away }) => away)
const stateOf = (hub: Hub) => hub.room!.play!.state as TarokerState
const viewOf = (device: Device) => device.view as unknown as TarokerView
/** A room in which a game of Taroker has begun, and everyone has shown what there is. */
function playing(people = 2, settings: unknown = {}) {
  const hub = new Hub('taroker', 11, { rituals: false, ...(settings as object) })
  for (let i = 0; i < people; i++) hub.join(`P${i}`)
  hub.say(hub.devices[0], { type: 'start' })
  for (const device of hub.devices) {
    hub.say(device, { type: 'action', number: device.number, action: { type: 'themes', themes: [] } })
    hub.say(device, { type: 'shown', number: device.number })
  }
  return hub
}
/** Waits until it is this seat's turn. */
function untilTurn(hub: Hub, seat: number) {
  for (let i = 0; i < 400 && !(stateOf(hub).phase === 'playing' && stateOf(hub).turn === seat && !stateOf(hub).pending); i++) {
    for (const device of hub.devices) {
      hub.say(device, { type: 'shown', number: device.number })
      if (device.you === seat) continue
      const move = tarokerBrain(1)(device.view!)
      if (move) hub.say(device, { type: 'action', number: device.number, action: move })
    }
    hub.wait(1000)
  }
  expect(stateOf(hub).turn).toBe(seat)
}

describe('a room code', () => {
  it('has four letters, none of them a vowel', () => {
    for (let seed = 0; seed < 200; seed++) expect(isCode(codeFrom(seed * 77777, CODE_LETTERS, CODE_LENGTH))).toBe(true)
    expect(CODE_LETTERS).not.toMatch(/[AEIOUY]/)
  })
  it.each(['KWT', 'KWTZZ', 'KATZ', 'kwtz', ''])('is not %j', (text) => expect(isCode(text)).toBe(false))
})

describe('sitting down', () => {
  it('gives whoever made the room the first seat, beside three computer players', () => {
    const hub = new Hub('taroker', 1)
    hub.join('Wyatt')
    expect(names(hub)).toEqual(['Wyatt', '(Ash)', '(Vesper)', '(Rook)'])
    expect(hub.devices[0]).toMatchObject({ you: 0, room: { host: 0, code: 'KWTZ', isPlaying: false } })
  })
  it('puts friends where the computer players were, and says so when it is full', () => {
    const hub = new Hub('taroker', 1)
    for (const name of ['Wyatt', 'Sam', 'Jules', 'Kim']) hub.join(name)
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim'])
    const late = hub.join('Lee')
    expect(late).toMatchObject({ refusals: ['full'], link: null, room: null })
  })
  it('makes a new seat when there is room for one', () => {
    const hub = new Hub('taroker', 1)
    const host = hub.join('Wyatt')
    for (const seat of [3, 2]) hub.say(host, { type: 'seat', change: seat })
    expect(names(hub)).toEqual(['Wyatt', '(Ash)'])
    hub.join('Sam')
    hub.join('Jules')
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules'])
    hub.say(host, { type: 'seat', change: 'add' })
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', '(Ash)'])
  })
  it('has two seats in Warot', () => {
    const hub = new Hub('warot', 1)
    const host = hub.join('Wyatt')
    expect(names(hub)).toEqual(['Wyatt', '(Ash)'])
    hub.say(host, { type: 'seat', change: 'add' })
    hub.say(host, { type: 'seat', change: 1 })
    expect(names(hub)).toEqual(['Wyatt', '(Ash)'])
    hub.join('Sam')
    expect(hub.join('Jules').refusals).toEqual(['full'])
  })
  it('refuses everyone once the game has begun', () => expect(playing().join('Late').refusals).toEqual(['started']))
  it('knows no other rooms', () => {
    const hub = new Hub('taroker', 1)
    hub.room = null
    expect(hub.join('Wyatt')).toMatchObject({ refusals: ['no-room'], link: null })
  })
  it('gives everyone a colour of their own, theirs if it is free', () => {
    const hub = new Hub('taroker', 1)
    const [wyatt] = [hub.join('Wyatt', { color: 1 }), hub.join('Sam', { color: 1 }), hub.join('Jules', { color: 1 })]
    expect(wyatt.room!.seats.map(({ person }) => person.color)).toEqual([1, 2, 3, 0])
    // Whoever came first keeps theirs, and changing it moves nobody who has one already.
    hub.say(hub.devices[1], { type: 'person', person: { ...NEWCOMER, name: 'Sammy', color: 1 } })
    expect(wyatt.room!.seats.map(({ person }) => `${person.name} ${person.color}`)).toEqual(['Wyatt 1', 'Sammy 2', 'Jules 3', 'Rook 0'])
  })
  it('lets nothing through as a name that is not one', () => {
    const hub = new Hub('taroker', 1)
    hub.join('x', { name: '<img src=x onerror=alert(1)>' })
    expect(names(hub)[0]).toBe('img srcx one')
  })
})

describe('the host', () => {
  it('alone changes the seats and the settings, and starts', () => {
    const hub = new Hub('taroker', 1)
    const [host, guest] = [hub.join('Wyatt'), hub.join('Sam')]
    for (const message of [{ type: 'settings', settings: { wins: 1 } }, { type: 'seat', change: 3 }, { type: 'start' }]) hub.say(guest, message)
    expect(guest.refusals).toEqual(['move', 'move', 'move'])
    expect(host.room).toMatchObject({ settings: STANDARD, isPlaying: false })
    hub.say(host, { type: 'settings', settings: { wins: 1, hands: 99, evil: 'x' } })
    expect(guest.room!.settings).toEqual({ ...STANDARD, wins: 1 })
    hub.say(host, { type: 'start' })
    expect([host, guest].map((device) => [device.room!.isPlaying, viewOf(device).you])).toEqual([[true, 0], [true, 1]])
    expect(viewOf(host).settings.wins).toBe(1)
  })
  it('is the next who joined, when the host leaves', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam'), hub.join('Jules')]
    hub.say(host, { type: 'leave' })
    expect(sam.room!.seats.filter(({ kind }) => kind === 'person').map(({ person }) => person.name)).toEqual(['Sam', 'Jules'])
    expect(sam.room!.host).toBe(sam.you)
    expect(host.link).toBeNull()
  })
  it('stays the host for half a minute without a connection, and is it again afterwards', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    hub.cut(host)
    expect([sam.room!.host, awake(sam)[0]]).toEqual([0, 'lost'])
    hub.wait(PATIENCE + 10)
    expect([sam.room!.host, awake(sam)[0]]).toEqual([1, 'played'])
    hub.connect(host)
    expect([sam.room!.host, awake(sam)[0], host.you]).toEqual([0, null, 0])
  })
  it('leaves nothing behind when they were the only one', () => {
    const hub = new Hub('taroker', 1)
    hub.say(hub.join('Wyatt'), { type: 'leave' })
    expect(hub.room).toBeNull()
  })
})

describe('coming back', () => {
  it('leads to the same seat, with the secret key', () => {
    const hub = playing()
    const [, sam] = hub.devices
    const before = sam.view
    hub.cut(sam)
    Object.assign(sam, { view: null, number: 0 })
    hub.wait(5000)
    hub.connect(sam)
    expect([sam.you, sam.view]).toEqual([1, JSON.parse(JSON.stringify(before))])
  })
  it('is not possible without it', () => {
    const hub = playing()
    hub.cut(hub.devices[1])
    expect(hub.join('Sam').refusals).toEqual(['started'])
    // Nobody is ever told the key of anyone else.
    const [host, sam] = hub.devices
    expect(JSON.stringify([host.room, host.view])).not.toContain(sam.key)
  })
  it('works before the room has noticed that the old connection is dead', () => {
    const hub = playing()
    const [, sam] = hub.devices
    hub.cut(sam, true)
    hub.connect(sam)
    expect([sam.you, sam.refusals, hub.room!.seats[1].link]).toEqual([1, [], sam.link])
  })
  it('notices a connection that has gone quiet', () => {
    const hub = playing()
    hub.cut(hub.devices[1], true)
    hub.wait(22_000)
    expect(awake(hub.devices[0])[1]).toBe('lost')
    // The half minute counts from their last sign of life.
    hub.wait(10_000)
    expect(awake(hub.devices[0])[1]).toBe('played')
  })
  it('lets a second window in as another person, but not into a game', () => {
    const hub = new Hub('taroker', 1)
    const first = hub.join('Wyatt')
    const second = hub.join('Two')
    second.key = first.key
    hub.cut(second)
    hub.connect(second)
    expect(second.you).not.toBe(first.you)
    expect(first.link).not.toBeNull()
    hub.say(first, { type: 'start' })
    const third = hub.join('Wyatt')
    expect(third.refusals).toEqual(['started'])
    // With the key of a seat it takes that seat over, and the first window is told.
    third.key = first.key
    hub.connect(third)
    expect([third.you, first.refusals.at(-1), first.link]).toEqual([0, 'elsewhere', null])
  })
})

describe('a player without a connection', () => {
  it('is played by the computer after 30 seconds, and has the seat back the moment they return', () => {
    const hub = playing(2)
    const [host, sam] = hub.devices
    untilTurn(hub, 1)
    hub.cut(sam)
    const { length } = stateOf(hub).log
    hub.wait(PATIENCE - 100)
    expect([stateOf(hub).log.length, awake(host)[1]]).toEqual([length, 'lost'])
    hub.wait(20_000)
    expect(stateOf(hub).log.length).toBeGreaterThan(length)
    expect(awake(host)[1]).toBe('played')
    hub.connect(sam)
    expect(awake(host)[1]).toBeNull()
    untilTurn(hub, 1)
    const now = stateOf(hub).log.length
    hub.wait(120_000)
    // Nobody hurries someone who is here.
    expect(stateOf(hub).log.length).toBe(now)
  })
  it('who leaves on purpose is replaced for the rest of the game', () => {
    const hub = playing(2)
    const [host, sam] = hub.devices
    hub.say(sam, { type: 'leave' })
    expect(host.room!.seats[1]).toMatchObject({ kind: 'computer', away: 'played', person: { name: 'P1' } })
    hub.connect(sam)
    expect(sam.refusals).toEqual(['started'])
  })
  it('when nobody is there, everything waits', () => {
    const hub = playing(2)
    untilTurn(hub, 0)
    const { length } = stateOf(hub).log
    hub.devices.forEach((device) => hub.cut(device))
    hub.wait(3 * 60 * 60_000)
    expect(stateOf(hub).log.length).toBe(length)
    hub.wait(FORGOTTEN)
    expect(hub.room).toBeNull()
  })
})

describe('moves', () => {
  it('count once, however often they come', () => {
    const hub = playing(2)
    untilTurn(hub, 0)
    const [host] = hub.devices
    const move = { type: 'action', number: host.number, action: tarokerBrain(1)(host.view!) }
    const { length } = stateOf(hub).log
    hub.say(host, move)
    const after = stateOf(hub).log.length
    expect(after).toBeGreaterThan(length)
    hub.say(host, move)
    expect([stateOf(hub).log.length, host.refusals.at(-1)]).toEqual([after, 'move'])
  })
  it('are always made for the seat of whoever sends them', () => {
    const hub = playing(2)
    untilTurn(hub, 0)
    const [host, sam] = hub.devices
    hub.say(sam, { type: 'action', number: sam.number, action: { ...tarokerBrain(1)(host.view!), seat: 0 } })
    expect([stateOf(hub).turn, sam.refusals]).toEqual([0, ['move']])
  })
  it('made at the same time do not get in each other’s way', () => {
    const hub = new Hub('taroker', 5)
    const [one, two] = [hub.join('One'), hub.join('Two')]
    hub.say(one, { type: 'start' })
    const { number } = two
    hub.say(one, { type: 'action', number: one.number, action: { type: 'themes', themes: ['fiery'] } })
    hub.say(two, { type: 'action', number, action: { type: 'themes', themes: ['hexed'] } })
    expect(stateOf(hub).players.map(({ themes }) => themes).slice(0, 2)).toEqual([['fiery'], ['hexed']])
  })
  it('that sort your cards can be made at any time, and nobody has to watch', () => {
    const hub = playing(2)
    untilTurn(hub, 0)
    const [, sam] = hub.devices
    const order = viewOf(sam).hand.map(keyOf).reverse()
    const heard: string[] = []
    hub.onSent = (device, { type }) => void heard.push(`${device.tab} ${type}`)
    hub.say(sam, { type: 'action', number: 1, action: { type: 'arrange', order } })
    expect(heard).toEqual(['P1 view'])
    expect(viewOf(sam).hand.map(keyOf)).toEqual(order)
  })
  it.each([
    null, 7, 'x', [], {}, { type: 'admin' }, { type: 'action' }, { type: 'action', number: 1e9, action: { type: 'nextRound' } }, { type: 'action', number: 'x', action: {} },
    { type: 'action', number: NaN, action: { type: 'play', cards: null } }, { type: 'seat', change: -1 }, { type: 'seat', change: '__proto__' }, { type: 'settings', settings: 'x' },
    { type: 'person', person: null }, { type: 'shown', number: 1e12 }, { type: 'shown', number: '3' },
  ])('that are nonsense change nothing: %j', (message) => {
    const hub = playing(2)
    const before = JSON.stringify(hub.room!.play!.state)
    hub.say(hub.devices[1], message as never)
    expect(JSON.stringify(hub.room!.play!.state)).toBe(before)
  })
  it('that only look right never break a game', () => {
    const hub = playing(2)
    untilTurn(hub, 0)
    const [host] = hub.devices
    for (const type of ['play', 'discard', 'tarot', 'power', 'choose', 'place', 'takeBack', 'throwAway', 'begin', 'themes', 'arrange', 'done', '__proto__', 'constructor']) {
      for (const cards of [undefined, null, 5, 'x', [null], [{}], ['x'], { length: 3 }]) {
        for (const extra of [{}, { on: { seat: 9, hand: 9 } }, { on: null, at: 'x' }, { tarot: 'sun', ritual: 1e9 }, { tarots: 5, as: 'flush' }, { picks: 7, order: cards }]) {
          const before = JSON.stringify(hub.room!.play!.state)
          hub.say(host, { type: 'action', number: host.number, action: { type, cards, ...extra } })
          expect(JSON.stringify(hub.room!.play!.state), `${type} ${JSON.stringify(cards)} ${JSON.stringify(extra)}`).toBe(before)
        }
      }
    }
  })
})

describe('the turn timer', () => {
  it('runs on the server from the moment the device has shown everything', () => {
    const hub = playing(2, { timer: 15 })
    untilTurn(hub, 0)
    const [host] = hub.devices
    hub.say(host, { type: 'shown', number: host.number })
    const turn = () => [stateOf(hub).turn, stateOf(hub).players[0].turns, stateOf(hub).players[0].handsLeft].join()
    const before = turn()
    hub.wait(14_000)
    expect(turn()).toBe(before)
    // Coming back in the middle does not give anyone more time.
    hub.cut(host)
    hub.wait(500)
    const lefts: unknown[] = []
    hub.onSent = (device, message) => device === host && message.type === 'view' && lefts.push(message.left)
    hub.connect(host)
    expect(lefts).toEqual([500])
    hub.say(host, { type: 'shown', number: host.number })
    expect(turn()).toBe(before)
    hub.wait(2_500)
    expect(turn()).not.toBe(before)
  })
  it('never waits longer than eight seconds for a device to finish', () => {
    const hub = playing(2, { timer: 15 })
    untilTurn(hub, 0)
    const { turn, players } = stateOf(hub)
    hub.wait(8_000 + 15_000 + 2_000)
    expect([stateOf(hub).turn, stateOf(hub).players[0].handsLeft]).not.toEqual([turn, players[0].handsLeft])
  })
  it('plays the hand that was picked', () => {
    const hub = playing(2, { timer: 15 })
    untilTurn(hub, 0)
    const [host] = hub.devices
    const [card] = viewOf(host).hand.filter((each) => 'rank' in each)
    const key = `${(card as { rank: string }).rank}${(card as { suit: string }).suit[0].toUpperCase()}`
    hub.say(host, { type: 'action', number: host.number, out: true, action: { type: 'play', cards: [key] } })
    expect(stateOf(hub).players[0].played.length + stateOf(hub).players[0].handsLeft).toBeGreaterThan(0)
    expect(host.refusals).toEqual([])
    expect(stateOf(hub).players[0].handsLeft).toBe(2)
  })
})

describe('after a game', () => {
  it('everyone comes back to the same room with the same settings', () => {
    const hub = new Hub('taroker', 3, { wins: 1 })
    const [one, two, three] = [0, 1, 2].map((i) => hub.join(`P${i}`, {}, tarokerBrain(i)))
    hub.say(one, { type: 'start' })
    hub.say(three, { type: 'leave' })
    three.hasLeft = true
    hub.play()
    hub.say(two, { type: 'again' })
    expect(one.room).toMatchObject({ isPlaying: false, host: 0, settings: { wins: 1 } })
    expect(names(hub)).toEqual(['P0', 'P1', '(Ash)', '(Rook)'])
    hub.say(one, { type: 'start' })
    expect(viewOf(two)).toMatchObject({ round: 1, you: 1 })
    expect(hub.room!.games).toBe(2)
  })
  it('of Warot as well', () => {
    const hub = new Hub('warot', 3)
    const [one] = [0, 1].map((i) => hub.join(`P${i}`, {}, warotBrain(i)))
    hub.say(one, { type: 'start' })
    hub.play()
    hub.say(one, { type: 'again' })
    expect(names(hub)).toEqual(['P0', 'P1'])
  })
})

it('says nothing to anyone that is not news', () => {
  const hub = playing(2)
  untilTurn(hub, 0)
  hub.wait(20_000)
  const heard: FromRoom['type'][] = []
  hub.onSent = (_, { type }) => void heard.push(type)
  hub.wait(60_000)
  expect(new Set(heard)).toEqual(new Set(['ping']))
})
