import { describe, expect, it } from 'vitest'
import { COLOR_NAMES, nameOf, NEWCOMER } from '../engine/people'
import { keyOf } from '../games/taroker/cards'
import { STANDARD } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import type { TarokerView } from '../games/taroker/view'
import type { WarotState } from '../games/warot/state'
import { everyCard } from '../games/warot/testing'
import { Hub, ID, tarokerBrain, warotBrain, type Device } from './hub.testing'
import { ID_LENGTH, ID_LETTERS, isRoomId, isSamePassword, typedPassword, type FromRoom } from './messages'
import { USUAL } from '../engine/brains'
import { BOT_CHARACTERS, BOT_KINDS } from '../data'
import { upToDate } from './upToDate'
import { FORGOTTEN, isInGame, lettersFrom, LOOKS, PATIENCE } from './room'

/** A computer player has no name but that of its character, which is another one every time. */
const names = (hub: Hub) => hub.devices.find(({ room }) => room)!.room!.seats.map(({ person, kind }) => (kind === 'computer' ? '-' : person.name))
const characters = (device: Device) => device.room!.seats.map(({ person }) => person.character)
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

describe('the name of a table in its address', () => {
  it('is another one every time', () => {
    const all = Array.from({ length: 200 }, (_, seed) => lettersFrom(seed * 77777, ID_LETTERS, ID_LENGTH))
    expect(all.every(isRoomId)).toBe(true)
    expect(new Set(all).size).toBe(200)
  })
  it.each(['KWTZ', 'm4kq7wd2x', 'm4kq7wd2xvv', 'M4KQ7WD2XV', 'm4kq7wd2x/', ''])('is not %j', (text) => expect(isRoomId(text)).toBe(false))
})

describe('sitting down', () => {
  it('gives whoever made the room the first seat, beside three computer players', () => {
    const hub = new Hub('taroker', 1)
    hub.join('Wyatt')
    expect(names(hub)).toEqual(['Wyatt', '-', '-', '-'])
    expect(hub.devices[0]).toMatchObject({ you: 0, room: { host: 0, id: ID, isPlaying: false, isLocked: false } })
  })
  it('puts friends where the computer players were, and lets whoever comes when it is full look on', () => {
    const hub = new Hub('taroker', 1)
    for (const name of ['Wyatt', 'Sam', 'Jules', 'Kim']) hub.join(name)
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim'])
    const late = hub.join('Lee')
    expect(late).toMatchObject({ refusals: [], you: -1, room: { eyes: 1, watchers: [{ name: 'Lee' }] } })
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim'])
  })
  it('makes a new seat when there is room for one', () => {
    const hub = new Hub('taroker', 1)
    const host = hub.join('Wyatt')
    for (const seat of [3, 2]) hub.say(host, { type: 'seat', change: seat })
    expect(names(hub)).toEqual(['Wyatt', '-'])
    hub.join('Sam')
    hub.join('Jules')
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules'])
    hub.say(host, { type: 'seat', change: 'add' })
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', '-'])
  })
  it('has two seats in Warot, and up to eight for a tournament, each in a colour of its own', () => {
    const hub = new Hub('warot', 1)
    const host = hub.join('Wyatt')
    expect(names(hub)).toEqual(['Wyatt', '-'])
    // Two is the least.
    hub.say(host, { type: 'seat', change: 1 })
    expect(names(hub)).toEqual(['Wyatt', '-'])
    // Somebody new takes the computer player's place first, and then a seat of their own.
    hub.join('Sam')
    expect(names(hub)).toEqual(['Wyatt', 'Sam'])
    hub.join('Jules')
    hub.say(host, { type: 'seat', change: 'add' })
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', '-'])
    hub.join('Kim')
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim'])
    for (let i = 0; i < 3; i++) hub.say(host, { type: 'seat', change: 'add' })
    hub.join('Ada')
    hub.join('Ben')
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim', 'Ada', 'Ben', '-'])
    for (let i = 0; i < 3; i++) hub.say(host, { type: 'seat', change: 'add' })
    expect(names(hub)).toEqual(['Wyatt', 'Sam', 'Jules', 'Kim', 'Ada', 'Ben', '-', '-'])
    expect(new Set(hub.room!.seats.map(({ person }) => person.color)).size).toBe(8)
    hub.join('Cleo')
    hub.join('Dan')
    expect(hub.join('Lee')).toMatchObject({ you: -1, refusals: [] })
  })
  it('gives nobody a seat once the game has begun', () => expect(playing().join('Late')).toMatchObject({ you: -1, refusals: [] }))
  it('knows no other rooms', () => {
    const hub = new Hub('taroker', 1)
    hub.room = null
    expect(hub.join('Wyatt')).toMatchObject({ refusals: ['no-room'], link: null })
  })
  it('gives everyone a colour of their own, theirs if it is free', () => {
    const hub = new Hub('taroker', 1)
    const [wyatt] = [hub.join('Wyatt', { color: 1 }), hub.join('Sam', { color: 1 }), hub.join('Jules', { color: 1 })]
    expect(wyatt.room!.seats.map(({ person }) => person.color)).toEqual([1, 2, 3, 0])
    expect(wyatt.room!.seats[3].kind).toBe('computer')
    // Whoever came first keeps theirs, and changing it moves nobody who has one already.
    hub.say(hub.devices[1], { type: 'person', person: { ...NEWCOMER, name: 'Sammy', color: 1 } })
    expect(wyatt.room!.seats.map(({ person }) => `${person.name} ${person.color}`)).toEqual(['Wyatt 1', 'Sammy 2', 'Jules 3', ' 0'])
  })
  it('has computer players with a character of their own: nobody twice, whoever comes and whatever they choose', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed < 40; seed++) {
      const hub = new Hub('taroker', seed)
      const host = hub.join('Wyatt', { character: 3 })
      seen.add(characters(host).join())
      const taken = characters(host)[2]
      const sam = hub.join('Sam', { character: taken })
      expect(characters(host)[sam.you]).toBe(taken)
      const next = characters(host).at(-1)!
      hub.say(host, { type: 'person', person: { ...NEWCOMER, name: 'Wyatt', character: next } })
      hub.say(host, { type: 'seat', change: 3 })
      hub.say(host, { type: 'seat', change: 'add' })
      expect(characters(host)[0]).toBe(next)
      expect(new Set(characters(host)).size).toBe(4)
      const colors = host.room!.seats.map(({ person }) => person.color)
      expect(new Set(colors).size).toBe(4)
    }
    expect(seen.size).toBeGreaterThan(30)
  })
  it('gives each of them one that goes with its difficulty, and another one as soon as that is changed', () => {
    const hub = new Hub('warot', 3)
    const host = hub.join('Wyatt', { character: 0 })
    const chosen = (level: string) => ({ level, archetype: 'random' })
    hub.say(host, { type: 'seat', change: 'add', chosen: chosen('hard') })
    const last = () => host.room!.seats.at(-1)!.person
    expect(BOT_CHARACTERS.hard).toContain(last().character)
    hub.say(host, { type: 'bot', seat: host.room!.seats.length - 1, chosen: chosen('easy') })
    expect(BOT_CHARACTERS.easy).toContain(last().character)
    hub.say(host, { type: 'bot', seat: 'all', chosen: chosen('random') })
    for (const { person, kind } of host.room!.seats) expect([person.character, nameOf(person)]).toEqual(kind === 'person' ? [0, 'Wyatt'] : [0, `${COLOR_NAMES[person.color]} Fool`])
  })
  it('lets somebody who leaves in the middle of a game keep theirs, whoever plays on for them', () => {
    const { hub, devices } = (() => {
      const hub = new Hub('taroker', 11, { rituals: false })
      const devices = [hub.join('Wyatt', { character: 3 }), hub.join('Sam', { character: 13 })]
      hub.say(devices[0], { type: 'start' })
      return { hub, devices }
    })()
    const before = characters(devices[0])
    hub.say(devices[1], { type: 'leave' })
    expect(characters(devices[0])).toEqual(before)
    expect(nameOf(devices[0].room!.seats.find(({ person }) => person.character === 13)!.person)).toBe('Sam')
  })
  it('lets two people have the same character', () => {
    const hub = new Hub('taroker', 1)
    const [host] = [hub.join('Wyatt', { character: 5 }), hub.join('Sam', { character: 5 })]
    expect(characters(host).slice(0, 2)).toEqual([5, 5])
  })
  it('shows everybody the colours somebody wears, and only colours that there are', () => {
    const hub = new Hub('taroker', 1)
    const host = hub.join('Wyatt', { wears: 12 })
    const sam = hub.join('Sam', { wears: [95, 112, 128, 127, 186] })
    const worn = () => hub.devices.map((device) => device.room!.seats.slice(0, 2).map(({ person }) => person.wears))
    expect(worn()).toEqual(Array(2).fill([12, [95, 112, 128, 127, 186]]))
    // Two people may look the same. The colour of their name is still another one.
    hub.say(sam, { type: 'person', person: { ...NEWCOMER, name: 'Sam', wears: 12 } })
    expect(worn()).toEqual(Array(2).fill([12, 12]))
    expect(new Set(host.room!.seats.map(({ person }) => person.color)).size).toBe(4)
    for (const wrong of [99, 'red', '#ff0000', [1, 2], [1, 2, 3, 4, 'url(//x)']]) {
      hub.say(sam, { type: 'person', person: { ...NEWCOMER, name: 'Sam', wears: wrong as never } })
      expect(worn()).toEqual(Array(2).fill([12, undefined]))
    }
    hub.say(host, { type: 'person', person: { ...NEWCOMER, name: 'Wyatt' } })
    expect(worn()).toEqual(Array(2).fill([undefined, undefined]))
  })
  it('keeps the colours of somebody who has left a game and is played on for, and only the computer players it came with have two', () => {
    const hub = new Hub('taroker', 11)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam', { wears: 7 })]
    hub.say(host, { type: 'start' })
    hub.say(sam, { type: 'leave' })
    const { seats } = hub.devices[0].room!
    expect(seats.map(({ kind, person: { wears, isBot } }) => [kind, wears, isBot])).toEqual([['person', undefined, undefined], ['computer', 7, undefined], ['computer', undefined, true], ['computer', undefined, true]])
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
    expect(hub.join('Sam').you).toBe(-1)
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
    expect(third.you).toBe(-1)
    hub.cut(third)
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
    expect(sam).toMatchObject({ you: -1, refusals: [] })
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

describe('the time to put down the opening cards in Warot', () => {
  const game = (hub: Hub) => hub.room!.play!.state as WarotState
  const inLanes = (hub: Hub) => game(hub).players.map(({ lanes }) => lanes.filter(Boolean).length)
  const begun = (settings: object) => {
    const hub = new Hub('warot', 4, settings)
    const devices = [0, 1].map((i) => hub.join(`P${i}`))
    hub.say(devices[0], { type: 'start' })
    for (const device of devices) hub.say(device, { type: 'ready', number: device.number })
    // They only pick their first Tarot.
    for (const device of devices) hub.say(device, { type: 'action', number: device.number, action: { type: 'pick', option: 0 } })
    // Time only runs once both have said which War items they use.
    expect(game(hub).phase).toBe('arming')
    hub.wait(60_000)
    for (const device of devices) hub.say(device, { type: 'action', number: device.number, action: { type: 'arm', items: [] } })
    expect(game(hub).phase).toBe('placing')
    for (const device of devices) hub.say(device, { type: 'shown', number: device.number })
    return { hub, devices }
  }
  it('runs on the server, and then random cards go down for everyone who is late', () => {
    const { hub, devices } = begun({ ptime: 20 })
    hub.wait(18_500)
    expect(inLanes(hub)).toEqual([0, 0])
    const [card] = game(hub).players[0].hand
    hub.say(devices[0], { type: 'action', number: devices[0].number, action: { type: 'play', card: card.key, lane: 2 } })
    expect(inLanes(hub)).toEqual([1, 0])
    hub.wait(4_000)
    expect(game(hub).phase).toBe('playing')
    expect(inLanes(hub)).toEqual([...game(hub).opening])
    expect(game(hub).players[0].lanes[2]?.key).toBe(card.key)
  })
  it('does not run when it is switched off', () => {
    const { hub } = begun({ ptime: 0 })
    hub.wait(120_000)
    expect(inLanes(hub)).toEqual([0, 0])
  })
  it('is as usual in a room from before there were settings', () => {
    const { hub } = begun({})
    hub.wait(28_500)
    expect(inLanes(hub)).toEqual([0, 0])
    hub.wait(4_000)
    expect(game(hub).phase).toBe('playing')
  })
})

describe('the settings of a table of Warot', () => {
  it('are changed by the host alone, before the game, and it is played with them', () => {
    const hub = new Hub('warot', 3, { deck: 20 })
    const [host, guest] = [0, 1].map((i) => hub.join(`P${i}`, {}, warotBrain(i)))
    expect(guest.room).toMatchObject({ settings: { deck: 20, hand: 7, auc: 1, field: 1 } })
    hub.say(guest, { type: 'settings', settings: { deck: 50 } })
    expect(guest.room).toMatchObject({ settings: { deck: 20 } })
    hub.say(host, { type: 'settings', settings: { deck: 24, hand: 5, auc: 0, field: 0, off: { tarots: ['moon'] } } })
    expect(guest.room).toMatchObject({ settings: { deck: 24, hand: 5, auc: 0, field: 0, off: { tarots: ['moon'] } } })
    hub.say(host, { type: 'start' })
    const state = hub.room!.play!.state as WarotState
    expect(state.settings).toMatchObject({ deck: 24, hand: 5 })
    for (const player of state.players) expect(everyCard(state, state.players.indexOf(player))).toHaveLength(24)
    hub.say(host, { type: 'settings', settings: { deck: 50 } })
    expect((hub.room!.play!.state as WarotState).settings).toMatchObject({ deck: 24 })
  })
})

describe('what the computer players are like', () => {
  const hard = { level: 'hard', archetype: 'random' }
  const chosenIn = (device: Device) => device.room!.seats.map(({ chosen }) => chosen)
  it('is chosen by the host alone, for one or for all, and everybody sees it', () => {
    const hub = new Hub('taroker', 4)
    const [host, guest] = [hub.join('Host'), hub.join('Guest')]
    expect(chosenIn(guest)).toEqual([undefined, undefined, USUAL, USUAL])
    hub.say(guest, { type: 'bot', seat: 2, chosen: hard })
    expect(guest.refusals).toEqual(['move'])
    hub.say(host, { type: 'bot', seat: 3, chosen: hard })
    expect(chosenIn(guest)).toEqual([undefined, undefined, USUAL, hard])
    hub.say(host, { type: 'bot', seat: 'all', chosen: { level: 'easy', archetype: 'nonsense' } })
    expect(chosenIn(guest).slice(2)).toEqual([0, 1].map(() => ({ level: 'easy', archetype: 'random' })))
    // Nobody chooses what a person is like.
    hub.say(host, { type: 'bot', seat: 1, chosen: hard })
    expect(chosenIn(host)[1]).toBeUndefined()
    expect(host.refusals).toEqual(['move'])
  })
  it('a new one is like the last before it', () => {
    const hub = new Hub('warot', 4)
    const host = hub.join('Host')
    hub.say(host, { type: 'bot', seat: 1, chosen: hard })
    hub.say(host, { type: 'seat', change: 'add' })
    hub.say(host, { type: 'seat', change: 'add', chosen: { level: 'easy' } })
    expect(chosenIn(host)).toEqual([undefined, hard, hard, { level: 'easy', archetype: 'random' }])
  })
  it('what Random became is told to nobody before the game is over, and then to everybody', () => {
    const hub = new Hub('taroker', 3, { wins: 1 })
    const [one, two] = [0, 1].map((i) => hub.join(`P${i}`, {}, tarokerBrain(i)))
    hub.say(one, { type: 'bot', seat: 2, chosen: hard })
    let sent = ''
    hub.onSent = (_, message) => {
      if (message.type === 'room' && !message.room.isPlaying) return
      sent += JSON.stringify(message)
    }
    hub.say(one, { type: 'start' })
    const { brains } = hub.room!.play!
    expect(brains!.slice(0, 2)).toEqual([null, null])
    expect(brains![2]!.level).toBe('hard')
    expect(BOT_KINDS.taroker.archetypes.map(({ id }) => id)).toContain(brains![2]!.archetype)
    hub.play()
    expect(sent).not.toContain('"brain')
    for (const { archetype } of brains!.slice(2) as { archetype: string }[]) expect(sent).not.toContain(`"archetype":"${archetype}"`)
    expect(two.room!.seats.map(({ brain }) => brain ?? null)).toEqual(brains)
    // Next time it is chosen anew.
    hub.say(one, { type: 'again' })
    expect(JSON.stringify(two.room)).not.toContain('"brain"')
    expect(chosenIn(two)[2]).toEqual(hard)
  })
  it('a game from before goes on, and nobody has anything to tell', () => {
    const hub = new Hub('taroker', 3, { wins: 1 })
    const one = hub.join('P0', {}, tarokerBrain(0))
    hub.say(one, { type: 'start' })
    const old = JSON.parse(JSON.stringify(hub.room)) as NonNullable<Hub['room']>
    delete old.play!.brains
    old.play!.memories = old.play!.memories.map((each) => each && { memory: null })
    for (const seat of old.seats) delete seat.chosen
    hub.room = upToDate(old)
    hub.play()
    expect(one.room!.isPlaying).toBe(false)
    expect(JSON.stringify(one.room)).not.toContain('"brain"')
    expect(chosenIn(one).slice(1)).toEqual([USUAL, USUAL, USUAL])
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
    expect(names(hub)).toEqual(['P0', 'P1', '-', '-'])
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

describe('head to head in Warot', () => {
  const warotState = (hub: Hub) => hub.room!.play!.state as WarotState
  const ready = (device: Device) => device.room!.ready
  const sayReady = (hub: Hub, device: Device, number = device.number) => hub.say(device, { type: 'ready', number })
  /** The game has begun, and the two stand across from each other. */
  function meeting(people = 2, settings = {}) {
    const hub = new Hub('warot', 5, settings)
    const devices = Array.from({ length: people }, (_, i) => hub.join(`P${i}`, {}, warotBrain(i)))
    hub.say(devices[0], { type: 'start' })
    return [hub, ...devices] as const
  }
  /** Both play until a round is over. */
  function untilRoundEnd(hub: Hub, devices: Device[]) {
    for (let i = 0; i < 3000 && warotState(hub).phase !== 'roundEnd'; i++) {
      for (const device of devices) {
        hub.say(device, { type: 'shown', number: device.number })
        const move = device.brain(device.view!)
        if (move) hub.say(device, { type: 'action', number: device.number, action: move })
      }
      hub.wait(500)
    }
    expect(warotState(hub).phase).toBe('roundEnd')
  }
  const pick = (hub: Hub, device: Device) => hub.say(device, { type: 'action', number: device.number, action: { type: 'pick', option: 0 } })

  it('nobody picks a Tarot before both are ready, and both see who is', () => {
    const [hub, one, two] = meeting()
    expect(ready(one)).toEqual([false, false])
    pick(hub, one)
    expect([one.refusals, warotState(hub).players[0].tarots]).toEqual([['move'], []])
    sayReady(hub, one)
    expect([ready(one), ready(two)]).toEqual([[true, false], [true, false]])
    sayReady(hub, one)
    hub.wait(20_000)
    expect(ready(two)).toEqual([true, false])
    sayReady(hub, two)
    expect([ready(one), ready(two)]).toEqual([null, null])
    pick(hub, one)
    expect(warotState(hub).players[0].tarots).toHaveLength(1)
    // Not once more while the other one still picks.
    expect(ready(two)).toBeNull()
  })
  it('after a round it goes on for both at the same moment, and not by itself', () => {
    const [hub, one, two] = meeting()
    for (const device of [one, two]) sayReady(hub, device)
    untilRoundEnd(hub, [one, two])
    expect(ready(one)).toEqual([false, false])
    hub.say(one, { type: 'action', number: one.number, action: { type: 'nextRound' } })
    hub.wait(20_000)
    expect(warotState(hub).phase).toBe('roundEnd')
    sayReady(hub, two)
    expect([warotState(hub).phase, ready(one)]).toEqual(['roundEnd', [false, true]])
    sayReady(hub, one)
    expect([one, two].map(({ view }) => (view as unknown as WarotState).phase)).toEqual(['between', 'between'])
    expect(ready(one)).toBeNull()
  })
  it('after a round nobody waits before they are ready, also with a slow connection', () => {
    // An auction is the one thing they do together.
    const [hub, one, two] = meeting(2, { auc: 0 })
    for (const device of [one, two]) sayReady(hub, device)
    untilRoundEnd(hub, [one, two])
    for (const device of [one, two]) sayReady(hub, device)
    const todo = (seat: number) => warotState(hub).players[seat].todo.length
    /** One goes through everything while the other still looks at the first view of it. */
    const numbers = [one.number, two.number]
    const finish = (device: Device, number?: number) => {
      const seat = device.you
      for (let i = 0; i < 60 && todo(seat) > 0; i++) {
        const move = device.brain(device.view!)
        expect(move).not.toBeNull()
        hub.say(device, { type: 'action', number: number ?? device.number, action: move })
        number = undefined
      }
      expect(todo(seat)).toBe(0)
    }
    finish(one)
    expect([warotState(hub).phase, warotState(hub).round]).toEqual(['between', 1])
    expect(two.view).toMatchObject({ phase: 'between' })
    finish(two, numbers[1])
    expect([one.refusals, two.refusals]).toEqual([[], []])
    // Whoever has War items by then picks one first.
    expect(['arming', 'placing']).toContain(warotState(hub).phase)
    expect(warotState(hub).round).toBe(2)
  })
  it('a word that comes too late counts for nothing, and an odd one does no harm', () => {
    const [hub, one, two] = meeting()
    const { number } = one
    for (const device of [one, two]) sayReady(hub, device)
    untilRoundEnd(hub, [one, two])
    sayReady(hub, one, number)
    for (const odd of [undefined, 'x', 1e9, -1]) hub.say(one, { type: 'ready', number: odd })
    expect(ready(one)).toEqual([false, false])
  })
  it('is kept while a connection is gone, and after half a minute the computer is ready for them', () => {
    const [hub, one, two] = meeting()
    sayReady(hub, two)
    hub.cut(two)
    hub.wait(10_000)
    hub.connect(two)
    expect(ready(two)).toEqual([false, true])
    // The other one is gone before they were ready.
    hub.cut(one)
    hub.wait(PATIENCE - 1000)
    expect(ready(two)).toEqual([false, true])
    hub.wait(1100)
    expect(ready(two)).toBeNull()
    hub.wait(20_000)
    expect(warotState(hub).players[0].tarots).toHaveLength(1)
  })
  it('a computer player is always ready, and does nothing before you are', () => {
    const [hub, one] = meeting(1)
    expect(ready(one)).toEqual([false, true])
    hub.wait(20_000)
    expect(warotState(hub).players[1].tarots).toEqual([])
    sayReady(hub, one)
    expect(ready(one)).toBeNull()
    hub.say(one, { type: 'shown', number: one.number })
    hub.wait(20_000)
    expect(warotState(hub).players[1].tarots).toHaveLength(1)
  })
  it('nothing goes on while nobody is there', () => {
    const [hub, one, two] = meeting()
    sayReady(hub, one)
    hub.cut(two)
    hub.wait(5_000)
    hub.cut(one)
    hub.wait(3 * PATIENCE)
    expect(hub.room!.play!.meeting).not.toBeNull()
    // Back before the computer has done anything for them. They still have their own say.
    hub.connect(two)
    expect(ready(two)).toEqual([true, false])
    expect(warotState(hub).players[1].tarots).toEqual([])
  })
  it('Taroker does not wait for that', () => expect(playing().devices[0].room!.ready).toBeNull())
})

describe('the password', () => {
  it('is short, and capital letters do not matter', () => {
    expect(typedPassword(' Bird  song\nis very long')).toBe('Birdsongisve')
    expect([isSamePassword('BIRD', 'bird '), isSamePassword('bird', 'birds')]).toEqual([true, false])
  })
  it('is set by the host, who alone is told. The others see that there is one', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    const heard: string[] = []
    hub.onSent = (device, message) => void heard.push(`${device.tab} ${JSON.stringify(message)}`)
    hub.say(host, { type: 'password', password: 'Bird song' })
    expect([hub.room!.password, sam.room!.isLocked]).toEqual(['Birdsong', true])
    expect(heard.filter((each) => each.includes('Birdsong')).every((each) => each.startsWith('Wyatt'))).toBe(true)
    hub.say(sam, { type: 'password', password: 'mine' })
    expect([hub.room!.password, sam.refusals]).toEqual(['Birdsong', ['move']])
    // The next host has to know it.
    hub.say(host, { type: 'leave' })
    expect(heard.some((each) => each.startsWith('Sam') && each.includes('Birdsong'))).toBe(true)
    hub.say(sam, { type: 'password', password: '' })
    expect(sam.room!.isLocked).toBe(false)
  })
  it('is not asked of anyone who has the link', () => {
    const hub = new Hub('taroker', 1)
    hub.say(hub.join('Wyatt'), { type: 'password', password: 'bird' })
    expect(hub.join('Sam').you).toBe(1)
  })
})

describe('on the list of open tables', () => {
  it('a table has its host first, and everyone who sits there', () => {
    const hub = new Hub('taroker', 1)
    expect(hub.listing).toBeNull()
    const host = hub.join('', { character: 2, color: 4 })
    expect(hub.listing).toEqual({ game: 'taroker', host: { name: 'Priestess', character: 2, color: 4 }, people: [{ character: 2, color: 4 }], size: 4, password: '' })
    hub.join('Sam', { character: 9, color: 0, wears: 6 })
    hub.say(host, { type: 'leave' })
    expect(hub.listing).toMatchObject({ host: { name: 'Sam', wears: 6 }, people: [{ character: 9, color: 0, wears: 6 }] })
  })
  it('it is there while there is room, and once it has begun it can be watched', () => {
    const hub = new Hub('taroker', 1)
    const [host] = ['A', 'B', 'C'].map((name) => hub.join(name))
    expect(hub.listing?.people.length).toBe(3)
    const last = hub.join('D')
    expect(hub.listing).toBeNull()
    hub.say(last, { type: 'leave' })
    expect(hub.listing).not.toBeNull()
    expect(hub.listing!.isPlayed).toBeUndefined()
    hub.say(host, { type: 'start' })
    expect(hub.listing).toMatchObject({ isPlayed: true, size: 4, people: [{}, {}, {}] })
  })
  it('it is not when nobody is there, and is again when they come back', () => {
    const hub = new Hub('warot', 1)
    const host = hub.join('Wyatt')
    hub.cut(host)
    expect(hub.listing).toBeNull()
    hub.connect(host)
    expect(hub.listing?.people.length).toBe(1)
  })
  it('it is again once everyone is back from the game', () => {
    const hub = new Hub('taroker', 3, { wins: 1 })
    const [one] = [0, 1].map((i) => hub.join(`P${i}`, {}, tarokerBrain(i)))
    hub.say(one, { type: 'start' })
    hub.play()
    expect(hub.listing).toBeNull()
    hub.say(one, { type: 'again' })
    expect(hub.listing?.people.length).toBe(2)
  })
})

describe('watching', () => {
  const people = (device: Device) => device.room!.seats.filter(({ kind }) => kind === 'person').map(({ person }) => person.name)
  const watchers = (device: Device) => device.room!.watchers.map(({ name }) => name)

  it('begins with giving up the seat, and a computer player sits down there', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    hub.say(sam, { type: 'stand' })
    expect(sam).toMatchObject({ you: -1, refusals: [], room: { eyes: 1, host: 0 } })
    expect([people(host), watchers(host), names(hub)]).toEqual([['Wyatt'], ['Sam'], ['Wyatt', '-', '-', '-']])
    hub.say(sam, { type: 'sit' })
    expect([sam.you, people(host), watchers(host), host.room!.eyes]).toEqual([1, ['Wyatt', 'Sam'], [], 0])
  })
  it('leaves the host the host, who can also start from there', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    hub.say(host, { type: 'stand' })
    expect([host.you, host.room!.host, sam.room!.host]).toEqual([-1, -1, -1])
    hub.say(sam, { type: 'start' })
    expect(sam.room!.isPlaying).toBe(false)
    hub.say(host, { type: 'settings', settings: { wins: 2 } })
    expect(sam.room!.settings).toMatchObject({ wins: 2 })
    hub.say(host, { type: 'start' })
    expect([sam.room!.isPlaying, viewOf(host).watching, viewOf(sam).watching]).toEqual([true, true, undefined])
  })
  it('ends with a new seat if the table has room for one, and not at a table full of people', () => {
    const hub = new Hub('taroker', 1)
    const [host, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    hub.say(sam, { type: 'stand' })
    for (const seat of [3, 2, 1]) hub.say(host, { type: 'seat', change: seat })
    const seats = host.room!.seats.length
    hub.say(sam, { type: 'sit' })
    expect([sam.you >= 0, host.room!.seats.length >= seats]).toEqual([true, true])
    hub.say(sam, { type: 'stand' })
    for (const name of ['A', 'B', 'C']) hub.join(name)
    hub.say(sam, { type: 'sit' })
    expect(sam).toMatchObject({ you: -1, refusals: ['move'] })
  })
  it('shows whoever comes too late the open cards, and never a hand', () => {
    const hub = playing()
    const late = hub.join('Late')
    expect(viewOf(late)).toMatchObject({ watching: true, hand: [], tarots: [], themes: null, nextCards: [] })
    expect(late.view!.log.length).toBeGreaterThan(0)
    // The others see that somebody looks on, but not who.
    expect(hub.devices[0].room).toMatchObject({ eyes: 1, watchers: [] })
    expect(JSON.stringify(hub.devices[0].room)).not.toContain('Late')
  })
  it('lets nobody move, sit down or get up in the middle of a game', () => {
    const hub = playing()
    const [host, , late] = [...hub.devices, hub.join('Late')]
    untilTurn(hub, 0)
    const before = JSON.stringify(stateOf(hub))
    for (const message of [{ type: 'action', number: late.number, action: tarokerBrain(1)(host.view!) }, { type: 'sit' }, { type: 'start' }, { type: 'settings', settings: { wins: 1 } }] as const) hub.say(late, message)
    hub.say(host, { type: 'stand' })
    hub.say(late, { type: 'raised', number: late.number, places: [0] })
    hub.say(late, { type: 'again' })
    expect(JSON.stringify(stateOf(hub))).toBe(before)
    expect([late.you, host.you, late.refusals.length > 0]).toEqual([-1, 0, true])
  })
  it('holds up nothing, and whoever loses the connection is gone', () => {
    const quick = playing()
    const slow = playing()
    slow.join('Late')
    // Never shows anything, and is not there after a while.
    for (const hub of [quick, slow]) {
      untilTurn(hub, 0)
      hub.wait(10_000)
    }
    expect(stateOf(slow).log.length).toBeGreaterThanOrEqual(stateOf(quick).log.length)
    const late = slow.devices[2]
    slow.cut(late)
    expect(slow.devices[0].room!.eyes).toBe(0)
    expect(slow.devices[0].room!.seats.every(({ away }) => away !== 'lost')).toBe(true)
  })
  it('notices a watcher who has gone quiet', () => {
    const hub = playing()
    hub.cut(hub.join('Late'), true)
    expect(hub.devices[0].room!.eyes).toBe(1)
    hub.wait(25_000)
    expect(hub.devices[0].room!.eyes).toBe(0)
  })
  it('goes on after a lost connection, and does not lead to a seat', () => {
    const hub = new Hub('taroker', 1)
    const [, sam] = [hub.join('Wyatt'), hub.join('Sam')]
    hub.say(sam, { type: 'stand' })
    hub.cut(sam)
    hub.connect(sam, true)
    expect([sam.you, hub.room!.watchers.length]).toEqual([-1, 1])
    // Also before the room has heard that the old connection is dead.
    hub.cut(sam, true)
    hub.connect(sam, true)
    expect([sam.you, hub.room!.watchers.length]).toEqual([-1, 1])
  })
  it('has room for eight', () => {
    const hub = playing()
    for (let i = 0; i < 8; i++) expect(hub.join(`W${i}`)).toMatchObject({ you: -1 - i, refusals: [] })
    expect(hub.listing).toBeNull()
    expect(hub.join('Ninth')).toMatchObject({ refusals: ['full'], link: null })
    hub.say(hub.devices[2], { type: 'leave' })
    expect([hub.devices[3].you, hub.listing?.isPlayed]).toEqual([-1, true])
  })
  it.each(['taroker', 'warot'] as const)('leads back to the table with everyone when a game of %s is over', (game) => {
    const hub = new Hub(game, 3, { wins: 1 })
    const brain = game === 'taroker' ? tarokerBrain : warotBrain
    const [one, two, three] = [0, 1, 2].map((i) => hub.join(`P${i}`, {}, brain(i)))
    if (three.you >= 0) hub.say(three, { type: 'stand' })
    if (game === 'warot') while (one.room!.seats.length > 2) hub.say(one, { type: 'seat', change: one.room!.seats.length - 1 })
    hub.say(one, { type: 'start' })
    hub.play()
    expect(three.view).toEqual(hub.truth(three))
    // Whoever watched cannot send the players away from the end of their game.
    hub.say(three, { type: 'again' })
    expect(hub.room!.play).not.toBeNull()
    hub.say(two, { type: 'again' })
    expect(three.room).toMatchObject({ isPlaying: false, table: null, watchers: [{ name: 'P2' }] })
  })
  it.each(['taroker', 'warot'] as const)('works without anybody who plays: a game of %s goes on by itself', (game) => {
    const hub = new Hub(game, 3, { wins: 2 })
    const one = hub.join('One')
    hub.say(one, { type: 'stand' })
    if (game === 'warot') expect(one.room!.seats.length).toBe(2)
    hub.say(one, { type: 'start' })
    hub.play()
    expect(one.view).toEqual(hub.truth(one))
    expect(one.view!.log.filter((entry) => (entry as { type: string }).type === 'round').length).toBeGreaterThan(1)
    // Everyone is back at the table a little later.
    expect(hub.room!.play).not.toBeNull()
    hub.wait(LOOKS + 100)
    expect(one.room).toMatchObject({ isPlaying: false, table: null, host: -1 })
    // And when nobody looks any more, the table is gone.
    hub.say(one, { type: 'leave' })
    expect(hub.room).toBeNull()
  })
  it('gives time to look at how a round ended when nobody plays', () => {
    const hub = new Hub('taroker', 3, { wins: 3 })
    const one = hub.join('One')
    hub.say(one, { type: 'stand' })
    hub.say(one, { type: 'start' })
    const until = (phase: string) => {
      for (let i = 0; i < 5000 && stateOf(hub).phase !== phase; i++) {
        hub.next()
        hub.say(one, { type: 'shown', number: one.number })
      }
      expect(stateOf(hub).phase).toBe(phase)
    }
    until('roundEnd')
    hub.wait(LOOKS - 500)
    expect(stateOf(hub).phase).toBe('roundEnd')
    hub.wait(1000)
    expect(stateOf(hub).phase).not.toBe('roundEnd')
  })
  it('keeps the table on the list with a host who watches', () => {
    const hub = new Hub('taroker', 1)
    const host = hub.join('Wyatt', { character: 2, color: 4 })
    hub.say(host, { type: 'stand' })
    expect(hub.listing).toEqual({ game: 'taroker', host: { name: 'Wyatt', character: 2, color: 4 }, people: [], size: 4, password: '' })
  })
})

it('knows who is in the middle of a game, by their key', () => {
  const hub = playing(2)
  const [host, sam] = hub.devices
  expect([host.key, sam.key, 'x', ''].map((key) => isInGame(hub.room!, key!))).toEqual([true, true, false, false])
  hub.say(sam, { type: 'leave' })
  expect(isInGame(hub.room!, sam.key!)).toBe(false)
  expect(isInGame(new Hub('taroker', 1).room!, '')).toBe(false)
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

describe('the raised places of a hand', () => {
  /** Three people. It is the turn of the first, and this is what the others hear when they say something. */
  function saying(message: (device: Device) => unknown, turn = 0) {
    const hub = playing(3)
    untilTurn(hub, turn)
    const heard: [who: number, message: FromRoom][] = []
    hub.onSent = (device, sent) => void (sent.type === 'raised' && heard.push([hub.devices.indexOf(device), sent]))
    const before = JSON.stringify(hub.room)
    hub.say(hub.devices[0], message(hub.devices[0]) as never)
    return { hub, heard, isSame: JSON.stringify(hub.room) === before }
  }
  it('are passed on to everybody else, and kept nowhere', () => {
    const { heard, isSame } = saying(({ number }) => ({ type: 'raised', number, places: [4, 1, 1] }))
    expect(heard).toEqual([1, 2].map((who) => [who, { type: 'raised', seat: 0, places: [1, 4] }]))
    expect(isSame).toBe(true)
  })
  it('can also be none at all', () => expect(saying(({ number }) => ({ type: 'raised', number, places: [] })).heard).toHaveLength(2))
  it('are only passed on in their own turn', () => expect(saying(({ number }) => ({ type: 'raised', number, places: [1] }), 1).heard).toEqual([]))
  it.each([
    ['too late', ({ number }: Device) => ({ number: number - 1, places: [1] })],
    ['a place that is not there', ({ number }: Device) => ({ number, places: [99] })],
    ['a card', ({ number }: Device) => ({ number, places: ['cups-1'] })],
    ['more than it can be', ({ number }: Device) => ({ number, places: Array.from({ length: 99 }, () => 1) })],
    ['nothing of the kind', ({ number }: Device) => ({ number, places: { length: 1 } })],
  ])('are dropped when they are %s', (_, what) => {
    const { hub, heard, isSame } = saying((device) => ({ type: 'raised', ...what(device) }))
    expect(heard).toEqual([])
    expect(isSame).toBe(true)
    expect(hub.devices[0].refusals).toEqual([])
  })
  it('do not exist in Warot', () => {
    const hub = new Hub('warot', 3)
    hub.join('A')
    hub.join('B')
    hub.say(hub.devices[0], { type: 'start' })
    const heard: FromRoom[] = []
    hub.onSent = (_, sent) => void (sent.type === 'raised' && heard.push(sent))
    hub.say(hub.devices[0], { type: 'raised', number: hub.devices[0].number, places: [0] })
    expect(heard).toEqual([])
  })
})
