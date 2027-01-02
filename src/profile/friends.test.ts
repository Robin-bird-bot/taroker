import { beforeEach, describe, expect, it } from 'vitest'
import { A_MINUTE, SILENT } from './line'
import { MOST_ASKED, MOST_FRIENDS } from './friends'
import { newDevice, newOffice } from './signing.testing'

/* Friends: who may be one, and who is told what. docs/PROFILES.md, "Friends" */

let now = Date.UTC(2027, 0, 5, 12)
let office = newOffice(() => now, () => 0.5)
beforeEach(() => {
  now = Date.UTC(2027, 0, 5, 12)
  office = newOffice(() => now, () => 0.5)
})
const idOf = (name: string) => name.replace(/[^a-z0-9]/g, '').padEnd(32, 'x').slice(0, 32)
/** Somebody with a username, on a device of their own. */
async function person(username: string) {
  const device = newDevice(office)
  const id = idOf(username)
  await device.ask('/here', { bring: [{ id }] })
  await device.ask('/username', { id, username, passcode: '204681' })
  await device.ask('/face', { id, person: { name: username.toUpperCase().slice(0, 12), character: 3, color: 2 }, settings: null })
  const ask = (path: string, more: object = {}) => device.ask(`/friends/${path}`, { id, ...more })
  const connect = async (doing: object = { at: 'menu' }) => {
    const line = office.street.connect(id, username)
    await line.say({ type: 'hello', doing } as never)
    return line
  }
  const list = async () => {
    const line = office.street.connect(id, username)
    await line.say({ type: 'hello', doing: { at: 'menu' } })
    const { friends, asks, asked, blocked } = line.list!
    await line.leave()
    const names = (all: { username: string }[]) => all.map((each) => each.username)
    return { friends: names(friends), asks: names(asks), asked: names(asked), blocked: names(blocked) }
  }
  return { id, username, device, ask, connect, list }
}
const NOBODY = { friends: [], asks: [], asked: [], blocked: [] }
/** Time goes on, and every open app gives its signs of life. */
async function pass(time: number, ...lines: { ping(): void }[]) {
  for (let gone = 0; gone < time; gone += 30_000) {
    now += Math.min(30_000, time - gone)
    for (const each of lines) each.ping()
    await office.street.ring()
  }
}
async function friends(...names: string[]) {
  const all = await Promise.all(names.map(person))
  for (const one of all) for (const two of all) if (one !== two) await one.ask('add', { username: two.username })
  return all
}

describe('asking somebody', () => {
  it('a request is seen by both, and accepting it makes two friends', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    expect(await ann.ask('add', { username: 'ben' })).toEqual({})
    expect(await ann.list()).toEqual({ ...NOBODY, asked: ['ben'] })
    expect(await ben.list()).toEqual({ ...NOBODY, asks: ['ann'] })
    expect(await ben.ask('accept', { username: 'ann' })).toEqual({})
    expect(await ann.list()).toEqual({ ...NOBODY, friends: ['ben'] })
    expect(await ben.list()).toEqual({ ...NOBODY, friends: ['ann'] })
    expect(await ann.ask('add', { username: 'ben' })).toEqual({ no: 'friends' })
  })
  it('two who ask each other at the same moment are friends, and nothing is left over', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await Promise.all([ann.ask('add', { username: 'ben' }), ben.ask('add', { username: 'ann' })])
    expect(await ann.list()).toEqual({ ...NOBODY, friends: ['ben'] })
    expect(await ben.list()).toEqual({ ...NOBODY, friends: ['ann'] })
    expect(office.base.rows('friends')).toHaveLength(2)
  })
  it('only somebody who exists, and not oneself', async () => {
    const ann = await person('ann')
    expect(await ann.ask('add', { username: 'nobody.here' })).toEqual({ no: 'nobody' })
    expect(await ann.ask('add', { username: 'x' })).toEqual({ no: 'nobody' })
    expect(await ann.ask('add', { username: 'ann' })).toEqual({ no: 'self' })
    expect(await ann.ask('accept', { username: 'ann' })).toEqual({ no: 'self' })
  })
  it('nobody is told that they were declined, and asking again changes nothing', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.ask('add', { username: 'ben' })
    const before = await ann.list()
    await ben.ask('decline', { username: 'ann' })
    expect(await ann.list()).toEqual(before)
    expect(await ben.list()).toEqual(NOBODY)
    expect(await ann.ask('add', { username: 'ben' })).toEqual({})
    expect(ann.device.raw).toBe('{}')
    expect(await ben.list()).toEqual(NOBODY)
    // Whoever has declined can still change their mind.
    await ben.ask('add', { username: 'ann' })
    expect(await ann.list()).toEqual({ ...NOBODY, friends: ['ben'] })
  })
  it('after a month they may ask once more', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.ask('add', { username: 'ben' })
    await ben.ask('decline', { username: 'ann' })
    now += 30 * 864e5 - 1
    await ann.ask('add', { username: 'ben' })
    expect((await ben.list()).asks).toEqual([])
    now += 1
    expect((await ann.list()).asked).toEqual([])
    await ann.ask('add', { username: 'ben' })
    expect((await ben.list()).asks).toEqual(['ann'])
  })
  it('a request can be taken back', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.ask('add', { username: 'ben' })
    await ann.ask('take-back', { username: 'ben' })
    expect([await ann.list(), await ben.list()]).toEqual([NOBODY, NOBODY])
    expect(await ben.ask('accept', { username: 'ann' })).toEqual({ no: 'gone' })
  })
  it(`no more than ${MOST_ASKED} open requests`, async () => {
    const ann = await person('ann')
    const others = await Promise.all(Array.from({ length: MOST_ASKED + 1 }, (_, i) => person(`other${i}`)))
    for (const { username } of others.slice(0, MOST_ASKED)) expect(await ann.ask('add', { username })).toEqual({})
    expect(await ann.ask('add', { username: others[MOST_ASKED].username })).toEqual({ no: 'requests' })
    // One that is answered makes room, and who has asked you is no request of yours.
    await others[0].ask('accept', { username: 'ann' })
    expect(await ann.ask('add', { username: others[MOST_ASKED].username })).toEqual({})
  })
  it(`no more than ${MOST_FRIENDS} friends, on either side`, async () => {
    const [ann, ben, cleo] = [await person('ann'), await person('ben'), await person('cleo')]
    const fill = (who: string, count: number) => Array.from({ length: count }, (_, i) => office.base.db.prepare(`INSERT INTO friends (profile, other, state, at) VALUES (?1, ?2, 'friends', 1)`).bind(who, `${who}${i}`))
    await office.base.db.batch(fill(ann.id, MOST_FRIENDS - 1))
    await ben.ask('add', { username: 'ann' })
    await cleo.ask('add', { username: 'ann' })
    expect(await ann.ask('accept', { username: 'ben' })).toEqual({})
    expect(await ann.ask('accept', { username: 'cleo' })).toEqual({ no: 'full' })
    expect(await cleo.ask('add', { username: 'ben' })).toEqual({})
    expect(await cleo.ask('take-back', { username: 'ann' })).toEqual({})
    expect(await cleo.ask('add', { username: 'ann' })).toEqual({ no: 'full' })
  })
  it('only for whoever is signed in and has a username', async () => {
    const [ann] = [await person('ann'), await person('ben')]
    const stranger = newDevice(office)
    await stranger.ask('/here', {})
    await stranger.ask('/friends/add', { id: ann.id, username: 'ben' })
    expect(stranger.status).toBe(403)
    const guest = newDevice(office)
    await guest.ask('/here', { bring: [{ id: 'g'.repeat(32) }] })
    await guest.ask('/friends/add', { id: 'g'.repeat(32), username: 'ben' })
    expect(guest.status).toBe(403)
    await ann.ask('everything', { username: 'ben' })
    expect(ann.device.status).toBe(404)
  })
})

describe('no longer friends', () => {
  it('removing one takes it away on both sides', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    await ann.ask('remove', { username: 'ben' })
    expect([await ann.list(), await ben.list()]).toEqual([NOBODY, NOBODY])
    expect(await ben.ask('add', { username: 'ann' })).toEqual({})
  })
  it('somebody who is blocked is no friend, can ask without being heard, and is not told', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    await ann.ask('block', { username: 'ben' })
    expect(await ann.list()).toEqual({ ...NOBODY, blocked: ['ben'] })
    expect(await ben.list()).toEqual(NOBODY)
    expect(await ben.ask('add', { username: 'ann' })).toEqual({})
    expect(await ben.list()).toEqual({ ...NOBODY, asked: ['ann'] })
    expect(await ann.list()).toEqual({ ...NOBODY, blocked: ['ben'] })
    expect(await ann.ask('add', { username: 'ben' })).toEqual({ no: 'blocked' })
    await ann.ask('unblock', { username: 'ben' })
    expect(await ann.list()).toEqual(NOBODY)
    await ann.ask('add', { username: 'ben' })
    expect((await ann.list()).friends).toEqual(['ben'])
  })
  it('two who have blocked each other each only see their own', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    await ann.ask('block', { username: 'ben' })
    await ben.ask('block', { username: 'ann' })
    await ann.ask('unblock', { username: 'ben' })
    await ann.ask('add', { username: 'ben' })
    expect(await ann.list()).toEqual({ ...NOBODY, asked: ['ben'] })
    expect(await ben.list()).toEqual({ ...NOBODY, blocked: ['ann'] })
  })
})

describe('who is online', () => {
  it('friends are told once when somebody comes, and once when they have been gone for a minute', async () => {
    const [ann, ben, cleo] = await friends('ann', 'ben', 'cleo')
    await cleo.ask('remove', { username: 'ben' })
    const [a, c] = [await ann.connect(), await cleo.connect()]
    expect(a.list!.friends.map(({ username, isOnline }) => [username, isOnline]).sort()).toEqual([['ben', false], ['cleo', false]])
    const b = await ben.connect({ at: 'alone', game: 'warot' })
    expect(a.heard('friend').at(-1)).toEqual({ type: 'friend', how: 'come', friend: { username: 'ben', face: expect.objectContaining({ name: 'BEN', character: 3 }), isOnline: true, doing: { at: 'alone', game: 'warot' }, seen: null } })
    // No friend of theirs hears anything.
    expect(JSON.stringify(c.socket.heard)).not.toContain('"ben"')
    expect(b.list!.friends).toMatchObject([{ username: 'ann', isOnline: true, doing: { at: 'menu' }, bell: true }])
    const heard = a.heard('friend').length
    const goneAt = now
    await b.leave()
    await pass(59_000, a, c)
    expect(a.heard('friend')).toHaveLength(heard)
    await pass(1000, a, c)
    expect(a.heard('friend').at(-1)).toMatchObject({ how: 'gone', friend: { username: 'ben', isOnline: false, doing: null, seen: goneAt } })
    expect(a.heard('friend')).toHaveLength(heard + 1)
  })
  it('gone for less than a minute is not noticed by anybody', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const a = await ann.connect()
    const b = await ben.connect()
    const heard = a.heard('friend').length
    await b.leave()
    await pass(40_000, a)
    const again = await ben.connect()
    await pass(300_000, a, again)
    expect(a.heard('friend')).toHaveLength(heard)
    // And then they are gone for good.
    await again.leave()
    await pass(60_000, a)
    expect(a.heard('friend')).toHaveLength(heard + 1)
  })
  it('a second window makes no noise, and closing one of two neither', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const a = await ann.connect()
    const [one, two] = [await ben.connect(), await ben.connect({ at: 'alone', game: 'taroker' })]
    const heard = a.heard('friend').length
    expect(heard).toBe(1)
    await one.leave()
    await pass(120_000, a, two)
    expect(a.heard('friend')).toHaveLength(heard)
  })
  it('a new version of the server cuts every line, and nobody is announced when they are all back', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const [a, b] = [await ann.connect(), await ben.connect()]
    await pass(3_600_000, a, b)
    a.socket.isOpen = b.socket.isOpen = false
    now += 2000
    const again = await ann.connect()
    // The other one is not back yet, and still counts as there.
    expect(again.list!.friends).toMatchObject([{ username: 'ben', isOnline: true }])
    now += 2000
    await ben.connect()
    expect(again.heard('friend')).toEqual([])
  })
  it('a phone that falls asleep without a word is found out', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const a = await ann.connect()
    const b = await ben.connect()
    b.ping()
    const last = now
    await pass(SILENT, a)
    await a.say({ type: 'look', isLooking: true })
    expect(a.list!.friends).toMatchObject([{ username: 'ben', isOnline: false, seen: last }])
    expect(b.socket.closedWith).toBe(1001)
    await pass(30_000, a)
    expect(a.heard('friend').at(-1)).toMatchObject({ how: 'gone', friend: { username: 'ben', seen: last } })
    // Back after all that time, they are announced again.
    await ben.connect()
    expect(a.heard('friend').at(-1)).toMatchObject({ how: 'come' })
  })
  it('what somebody does is told to friends who are looking, and to nobody else', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const [a, b] = [await ann.connect(), await ben.connect()]
    await b.say({ type: 'doing', doing: { at: 'table', game: 'warot', room: 'm4kq7wd2xv' } })
    expect(a.heard('friend').filter((each) => each.type === 'friend' && each.how === 'else')).toEqual([])
    await a.say({ type: 'look', isLooking: true })
    expect(a.list!.friends).toMatchObject([{ doing: { at: 'table', game: 'warot' } }])
    await b.say({ type: 'doing', doing: { at: 'playing', game: 'warot', room: 'm4kq7wd2xv' } })
    expect(a.heard('friend').at(-1)).toMatchObject({ how: 'else', friend: { username: 'ben', isOnline: true, doing: { at: 'playing', game: 'warot' } } })
    // At which table is never said.
    expect(JSON.stringify(a.socket.heard)).not.toContain('m4kq7wd2xv')
    const heard = a.socket.heard.length
    await b.say({ type: 'doing', doing: { at: 'playing', game: 'warot', room: 'aaaaaaaaaa' } })
    expect(a.socket.heard).toHaveLength(heard)
    await a.say({ type: 'look', isLooking: false })
    await b.say({ type: 'doing', doing: { at: 'menu' } })
    await b.say({ type: 'doing', doing: { at: 'alone', game: 'taroker' } })
    expect(a.socket.heard).toHaveLength(heard)
  })
  it('nothing that makes no sense gets any further', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const a = await ann.connect()
    const b = office.street.connect(ben.id, 'ben')
    for (const wrong of [null, 7, {}, { type: 'look', isLooking: true }, { type: 'doing', doing: {} }]) await b.say(wrong as never)
    expect([a.heard('friend').length, b.socket.heard.length]).toEqual([0, 0])
    await b.say({ type: 'hello', doing: { at: 'table', game: 'chess', room: '<b>' } } as never)
    expect(a.heard('friend').at(-1)).toMatchObject({ friend: { doing: { at: 'menu' } } })
  })
  it('a bell is switched off for one friend, and the other one does not learn of it', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    await ann.ask('bell', { username: 'ben', isOn: false })
    const [a, b] = [await ann.connect(), await ben.connect()]
    expect(a.list!.friends[0].bell).toBe(false)
    expect(b.list!.friends[0].bell).toBe(true)
  })
  it('somebody who is removed or blocked during a game is told nothing more', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const a = await ann.connect({ at: 'playing', game: 'warot', room: 'm4kq7wd2xv' })
    const b = await ben.connect()
    await ann.ask('remove', { username: 'ben' })
    expect(b.list!.friends).toEqual([])
    expect(a.list!.friends).toEqual([])
    const heard = b.socket.heard.length
    await a.leave()
    await pass(120_000, b)
    await ann.connect()
    expect(b.socket.heard).toHaveLength(heard)
  })
  it('a new passcode closes the lines of all other devices', async () => {
    const ann = await person('ann')
    const other = office.street.connect(ann.id, 'ann', 'another device')
    await other.say({ type: 'hello', doing: { at: 'menu' } })
    await ann.device.ask('/passcode', { id: ann.id, passcode: '111222' })
    expect(other.socket.closedWith).toBe(4003)
  })
})

describe('coming to a friend', () => {
  const room = 'm4kq7wd2xv'
  it('an open table opens without a password, and one with a password only with the right one', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    await ben.connect({ at: 'table', game: 'warot', room })
    expect(await ann.ask('visit', { username: 'ben' })).toEqual({ no: 'gone' })
    office.tables.set(room, 'bird')
    expect(await ann.ask('visit', { username: 'ben' })).toEqual({ no: 'password' })
    expect(ann.device.raw).not.toContain(room)
    expect(await ann.ask('visit', { username: 'ben', password: 'cat' })).toEqual({ no: 'password' })
    expect(await ann.ask('visit', { username: 'ben', password: 'bird' })).toEqual({ room })
    office.tables.set(room, '')
    expect(await ann.ask('visit', { username: 'ben' })).toEqual({ room })
  })
  it('only friends may, and only while they are at a table', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const cleo = await person('cleo')
    office.tables.set(room, '')
    const b = await ben.connect({ at: 'table', game: 'warot', room })
    expect(await cleo.ask('visit', { username: 'ben' })).toEqual({ no: 'gone' })
    await b.say({ type: 'doing', doing: { at: 'menu' } })
    expect(await ann.ask('visit', { username: 'ben' })).toEqual({ no: 'gone' })
  })
  it('an invitation reaches every window of a friend who is there', async () => {
    const [ann, ben] = await friends('ann', 'ben')
    const cleo = await person('cleo')
    expect(await ann.ask('invite', { username: 'ben', room, game: 'warot' })).toEqual({ no: 'gone' })
    const [one, two] = [await ben.connect(), await ben.connect()]
    expect(await ann.ask('invite', { username: 'ben', room, game: 'warot' })).toEqual({})
    for (const line of [one, two]) expect(line.heard('invite')).toEqual([{ type: 'invite', from: { username: 'ann', face: expect.objectContaining({ name: 'ANN' }) }, game: 'warot', room }])
    expect(await cleo.ask('invite', { username: 'ben', room, game: 'warot' })).toEqual({ no: 'gone' })
    expect(await ann.ask('invite', { username: 'ben', room: '../x', game: 'warot' })).toEqual({ no: 'gone' })
    expect(one.heard('invite')).toHaveLength(1)
  })
})

it('fifty people with ten friends each stay far below what the free plan has', async () => {
  const people = await Promise.all(Array.from({ length: 50 }, (_, i) => person(`p${i}.x`)))
  for (const [i, { id }] of people.entries()) for (let n = 1; n <= 5; n++) for (const [one, two] of [[id, people[(i + n) % 50].id], [people[(i + n) % 50].id, id]]) await office.base.db.prepare(`INSERT INTO friends (profile, other, state, at) VALUES (?1, ?2, 'friends', 1)`).bind(one, two).run()
  office.street.calls.count = 0
  const writes = () => people.reduce((sum, { id }) => sum + office.street.at(id).kept.writes, 0)
  const before = writes()
  for (const who of people) {
    const line = await who.connect()
    await line.say({ type: 'look', isLooking: true })
    await line.say({ type: 'look', isLooking: false })
    await pass(60_000, line)
    await line.leave()
    await pass(60_000)
  }
  // One visit each, in which everybody looks at their list once: ten friends are greeted, asked and told.
  expect(office.street.calls.count / 50).toBeLessThanOrEqual(31)
  expect((writes() - before) / 50).toBeLessThanOrEqual(4)
}, 30_000)
A_MINUTE satisfies number
