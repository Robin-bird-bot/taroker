import { beforeEach, describe, expect, it } from 'vitest'
import { newRecovery, readRecovery, WORDS } from './recovery'
import { lockOf, safeWith } from './safe'
import { newDevice, newOffice } from './signing.testing'
import { isReserved, isUsername, typedUsername } from './usernames'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
let now = Date.parse('2027-01-02T12:00:00Z')
let office = newOffice(() => now)
beforeEach(() => {
  now = Date.parse('2027-01-02T12:00:00Z')
  office = newOffice(() => now)
})
const idOf = (letter: string) => letter.repeat(32)
const hello = (id: string, n = 1, more: object = {}) => ({ id, device: 'aaaaaaaa', asks: [[n, { do: 'hello', day: Math.floor(now / 864e5) }]], ...more })

/** Somebody new with a username, on a device of their own. */
async function somebody(username: string, passcode = '123456', letter = username[0], device = newDevice(office)) {
  await device.ask('/here', { bring: [{ id: idOf(letter) }] })
  const { recovery } = await device.ask('/username', { id: idOf(letter), username, passcode })
  return { device, id: idOf(letter), recovery: recovery as string }
}

describe('a device', () => {
  it('gets a key in a cookie that no script can read, and is known by it', async () => {
    const device = newDevice(office)
    expect(await device.ask('/here', {})).toEqual({ profiles: [], isKnown: false })
    expect(device.setCookie).toMatch(/^__Host-profiles=[0-9a-f]{64}; Path=\/; Max-Age=34560000; HttpOnly; SameSite=Strict; Secure$/)
    const key = device.cookie
    expect(await device.ask('/here', { bring: [{ id: idOf('a') }] })).toMatchObject({ profiles: [{ id: idOf('a'), username: null, isAlwaysAsked: false }], isKnown: true })
    // Renewed at every visit, and still the same. The database has only what comes out of it.
    expect(device.setCookie).toContain(key)
    expect(JSON.stringify(office.base.rows('devices'))).not.toContain(key.split('=')[1])
    await device.ask('', hello(idOf('a')))
    expect(device.status).toBe(200)
  })
  it('finds its profiles again when everything else in the browser is gone', async () => {
    const { device, id } = await somebody('moonfox')
    await device.ask('/face', { id, person: { name: 'Tarot', character: 5, color: 3 }, settings: { music: 10 } })
    expect(await device.ask('/here', {})).toMatchObject({ profiles: [{ id, username: 'moonfox', face: { name: 'Tarot', character: 5, color: 3 }, settings: { music: 10 } }], isKnown: true })
  })
  it('opens nothing that is not its own, whatever it asks for', async () => {
    const { id } = await somebody('moonfox')
    const other = newDevice(office)
    await other.ask('/here', { bring: [{ id }, { id, secret: idOf('x') }] })
    expect(JSON.parse(other.raw)).toEqual({ profiles: [], isKnown: false })
    for (const [path, more] of [['', hello(id)], ['', hello(id, 1, { secret: idOf('x') })], ['/face', {}], ['/open', { passcode: '123456' }], ['/passcode', { passcode: '111111' }], ['/recovery', {}], ['/always', { isOn: true }], ['/username', { username: 'somebody', passcode: '111111' }]] as const) {
      await other.ask(path, { id, ...more })
      expect([path, other.status, other.raw]).toEqual([path, 403, 'Not yours'])
    }
  })
  it('holds three profiles and no fourth', async () => {
    const { device } = await somebody('moonfox')
    await device.ask('/here', { bring: [{ id: idOf('b') }, { id: idOf('c') }, { id: idOf('d') }] })
    expect((JSON.parse(device.raw).profiles as { id: string }[]).map(({ id }) => id[0])).toEqual(['m', 'b', 'c'])
    await somebody('zebra')
    expect(await device.ask('/sign-in', { username: 'zebra', passcode: '123456' })).toEqual({ no: 'full' })
  })
})

describe('a profile from before A 1.0', () => {
  const [id, secret] = [idOf('p'), idOf('s')]
  const old = { id, secret }
  it('keeps everything: the secret brings it under the cookie, and is not needed any more', async () => {
    const device = newDevice(office)
    // As the app before A 1.0 did it, without a cookie.
    const first = await device.ask('', hello(id, 1, { secret }))
    office.accounts.set(id, { ...office.accounts.get(id)!, profile: { ...first.profile, tickets: 777, colors: ['fiery'] } })
    expect((await device.ask('/here', { bring: [old] })).profiles).toHaveLength(1)
    const after = await device.ask('', hello(id, 2))
    expect(after.profile).toMatchObject({ tickets: 777, colors: ['fiery'] })
  })
  it('broken off in the middle and begun again, nothing is missing', async () => {
    const device = newDevice(office)
    await device.ask('/here', { bring: [old] })
    // The answer never arrived, and with it the cookie.
    device.cookie = ''
    expect(await device.ask('/here', { bring: [old] })).toMatchObject({ profiles: [{ id }], isKnown: false })
    expect(await device.ask('/here', { bring: [old] })).toMatchObject({ profiles: [{ id }], isKnown: true })
  })
  it('on two devices, both keep it, also when one has chosen a username already', async () => {
    const [one, two] = [newDevice(office), newDevice(office)]
    await one.ask('/here', { bring: [old] })
    await one.ask('/username', { id, username: 'moonfox', passcode: '123456' })
    expect(await two.ask('/here', { bring: [old] })).toMatchObject({ profiles: [{ username: 'moonfox' }] })
  })
  it('an app that is still open from before goes on, until there is a new passcode', async () => {
    const [before, one] = [newDevice(office), newDevice(office)]
    await one.ask('/here', { bring: [old] })
    await one.ask('/username', { id, username: 'moonfox', passcode: '123456' })
    await before.ask('', hello(id, 1, { secret }))
    expect(before.status).toBe(200)
    await one.ask('/passcode', { id, passcode: '654321' })
    await before.ask('', hello(id, 2, { secret }))
    expect(before.status).toBe(403)
    expect(await newDevice(office).ask('/here', { bring: [old] })).toMatchObject({ profiles: [] })
  })
  it('without the secret of the server everything goes on, only without passcodes', async () => {
    office.secret.now = undefined
    const device = newDevice(office)
    await device.ask('/here', { bring: [old] })
    await device.ask('', hello(id))
    expect(device.status).toBe(200)
    await device.ask('/username', { id, username: 'moonfox', passcode: '123456' })
    expect(device.status).toBe(503)
  })
})

describe('usernames', () => {
  it('have 3 to 16 of a to z, 0 to 9, _ and .', () => {
    expect(['abc', 'a.b_9', 'a'.repeat(16)].map(isUsername)).toEqual([true, true, true])
    expect(['ab', 'a'.repeat(17), 'Abc', 'a b c', 'äbc', 7].map(isUsername)).toEqual(Array(6).fill(false))
    expect(typedUsername('@Moon Fox! 1')).toBe('moonfox1')
  })
  it('nobody can be taken for Wyatt or for the game', () => {
    for (const name of ['wyatt', 'w.y.a.t.t', 'real_wyatt', 'wy4tt', 'taroker', 'tar0ker_team', 'warot', 'admin1', 'support', 'bot']) expect([name, isReserved(name)]).toEqual([name, true])
    for (const name of ['moonfox', 'supporter', 'botanist', 'tarot_fan', 'sam', 'playerone']) expect([name, isReserved(name)]).toEqual([name, false])
  })
  it('two people at the same moment: one gets it', async () => {
    const [one, two] = [newDevice(office), newDevice(office)]
    await one.ask('/here', { bring: [{ id: idOf('a') }] })
    await two.ask('/here', { bring: [{ id: idOf('b') }] })
    const answers = await Promise.all([one.ask('/username', { id: idOf('a'), username: 'moonfox', passcode: '111111' }), two.ask('/username', { id: idOf('b'), username: 'moonfox', passcode: '222222' })])
    expect(answers.map(({ no, recovery }) => no ?? typeof recovery).sort()).toEqual(['string', 'taken'])
  })
  it('never change, and not every one is free', async () => {
    const { device, id } = await somebody('moonfox')
    expect(await device.ask('/username', { id, username: 'sunfox', passcode: '123456' })).toEqual({ no: 'has' })
    expect(await device.ask('/free', { username: 'moonfox' })).toEqual({ no: 'taken' })
    expect(await device.ask('/free', { username: 'wyatt' })).toEqual({ no: 'taken' })
    expect(await device.ask('/free', { username: 'x' })).toEqual({ no: 'name' })
    expect(await device.ask('/free', { username: 'sunfox' })).toEqual({})
  })
  it('a passcode has six digits', async () => {
    const device = newDevice(office)
    await device.ask('/here', { bring: [{ id: idOf('a') }] })
    for (const passcode of ['12345', '1234567', 'abcdef', 123456, null]) expect(await device.ask('/username', { id: idOf('a'), username: 'moonfox', passcode })).toEqual({ no: 'passcode' })
  })
})

describe('another device', () => {
  it('gets the profile with username and passcode, and nothing of them is kept as it is', async () => {
    const { id, recovery } = await somebody('moonfox', '480261')
    const two = newDevice(office)
    expect(await two.ask('/sign-in', { username: 'moonfox', passcode: '480261' })).toMatchObject({ profile: { id, username: 'moonfox' }, pass: null })
    await two.ask('', hello(id))
    expect(two.status).toBe(200)
    const all = JSON.stringify(['people', 'devices', 'tries'].map(office.base.rows))
    expect(all).not.toContain('480261')
    expect(all).not.toContain(recovery)
    expect(all).not.toContain('10.0.0.1')
  })
  it('a new passcode signs out all others, and not the one it was made on', async () => {
    const { device, id } = await somebody('moonfox')
    const two = newDevice(office)
    await two.ask('/sign-in', { username: 'moonfox', passcode: '123456' })
    await device.ask('/passcode', { id, passcode: '654321' })
    await two.ask('', hello(id))
    expect(two.status).toBe(403)
    await device.ask('', hello(id))
    expect(device.status).toBe(200)
    expect(await two.ask('/sign-in', { username: 'moonfox', passcode: '123456' })).toEqual({ no: 'wrong' })
    expect(await two.ask('/sign-in', { username: 'moonfox', passcode: '654321' })).toMatchObject({ profile: { id } })
  })
  it('three profiles on one device never answer for each other', async () => {
    const { device } = await somebody('moonfox')
    await device.ask('/here', { bring: [{ id: idOf('b') }] })
    await device.ask('', hello(idOf('m')))
    office.accounts.set(idOf('m'), { ...office.accounts.get(idOf('m'))!, profile: { ...office.accounts.get(idOf('m'))!.profile, tickets: 9999 } })
    expect((await device.ask('', hello(idOf('b')))).profile.tickets).toBe(100)
  })
})

describe('wrong passcodes', () => {
  const wrong = { username: 'moonfox', passcode: '000000' }
  const right = { username: 'moonfox', passcode: '123456' }
  it('the sixth in a row is not looked at any more, from one address or from several, and neither is the right one', async () => {
    await somebody('moonfox')
    for (let i = 0; i < 4; i++) expect(await newDevice(office, `10.0.1.${i}`).ask('/sign-in', wrong)).toEqual({ no: 'wrong' })
    expect(await newDevice(office, '10.0.1.9').ask('/sign-in', wrong)).toEqual({ no: 'locked', until: now + 15 * MINUTE })
    expect(await newDevice(office).ask('/sign-in', right)).toEqual({ no: 'locked', until: now + 15 * MINUTE })
    now += 15 * MINUTE - 1
    expect(await newDevice(office).ask('/sign-in', right)).toMatchObject({ no: 'locked' })
    now += 1
    expect(await newDevice(office).ask('/sign-in', right)).toMatchObject({ profile: { username: 'moonfox' } })
  })
  it('15 minutes, then an hour, then a day, and a right one begins anew', async () => {
    await somebody('moonfox')
    const five = async () => {
      let last
      for (let i = 0; i < 5; i++) last = await newDevice(office, `10.0.2.${Math.random()}`).ask('/sign-in', wrong)
      const wait = last!.until - now
      now += wait
      return wait
    }
    expect([await five(), await five(), await five(), await five()]).toEqual([15 * MINUTE, HOUR, 24 * HOUR, 24 * HOUR])
    expect(await newDevice(office).ask('/sign-in', right)).toMatchObject({ profile: {} })
    expect(await five()).toBe(15 * MINUTE)
  })
  it('a hundred at the same moment are five', async () => {
    await somebody('moonfox')
    const answers = await Promise.all(Array.from({ length: 100 }, (_, i) => newDevice(office, `10.0.3.${i}`).ask('/sign-in', { username: 'moonfox', passcode: String(123407 + i) })))
    expect(answers.filter(({ no }) => no === 'wrong')).toHaveLength(4)
    expect(answers.filter(({ no }) => no === 'locked')).toHaveLength(96)
    expect(answers.some(({ profile }) => profile)).toBe(false)
  })
  it('20 in an hour from one address, whoever they are for, and a right one in between does not help', async () => {
    await somebody('moonfox')
    const from = newDevice(office, '10.9.9.9')
    for (let i = 0; i < 19; i++) {
      expect(await from.ask('/sign-in', { username: `nobody${i}`, passcode: '000000' })).toEqual({ no: 'wrong' })
      if (i === 10) expect(await from.ask('/sign-in', right)).toMatchObject({ profile: {} })
    }
    expect(await from.ask('/sign-in', { username: 'nobody19', passcode: '000000' })).toMatchObject({ no: 'locked' })
    expect(await from.ask('/sign-in', right)).toMatchObject({ no: 'locked' })
    expect(await newDevice(office, '10.9.9.8').ask('/sign-in', right)).toMatchObject({ profile: {} })
    now += HOUR
    expect(await from.ask('/sign-in', right)).toMatchObject({ profile: {} })
  })
  it('somebody who does not exist gets the very same answers', async () => {
    await somebody('moonfox')
    const answers = async (username: string) => {
      const list = []
      for (let i = 0; i < 6; i++) {
        const device = newDevice(office, `${username}${i}`)
        await device.ask('/sign-in', { username, passcode: '000000' })
        list.push(`${device.status} ${device.raw}`)
      }
      return list
    }
    expect(await answers('moonfox')).toEqual(await answers('not.there'))
  })
  it('do not lock out a device that is signed in', async () => {
    const { device, id } = await somebody('moonfox')
    for (let i = 0; i < 6; i++) await newDevice(office, `10.0.4.${i}`).ask('/sign-in', wrong)
    await device.ask('', hello(id))
    expect(device.status).toBe(200)
    await device.ask('/passcode', { id, passcode: '222222' })
    expect(await newDevice(office, '10.0.4.9').ask('/sign-in', { username: 'moonfox', passcode: '222222' })).toMatchObject({ profile: {} })
  })
})

describe('Always Ask', () => {
  it('being signed in opens nothing by itself, on every device', async () => {
    const { device, id } = await somebody('moonfox')
    const two = newDevice(office)
    await two.ask('/sign-in', { username: 'moonfox', passcode: '123456' })
    const { pass } = await device.ask('/always', { id, isOn: true })
    for (const each of [device, two]) {
      expect((await each.ask('/here', {})).profiles).toMatchObject([{ username: 'moonfox', isAlwaysAsked: true }])
      for (const path of ['', '/face', '/recovery', '/passcode', '/always'] as const) {
        await each.ask(path, { ...hello(id), passcode: '111111', isOn: false })
        expect([path, each.status]).toEqual([path, 403])
      }
    }
    await device.ask('', hello(id, 2, { pass }))
    expect(device.status).toBe(200)
    // The pass of one device is worth nothing on another.
    await two.ask('', hello(id, 2, { pass }))
    expect(two.status).toBe(403)
    const opened = await two.ask('/open', { id, passcode: '123456' })
    await two.ask('', hello(id, 2, opened))
    expect(two.status).toBe(200)
  })
  it('a new passcode asks for the old one, and ends what was open', async () => {
    const { device, id } = await somebody('moonfox')
    const { pass } = await device.ask('/always', { id, isOn: true })
    expect(await device.ask('/passcode', { id, pass, passcode: '222222' })).toEqual({ no: 'wrong' })
    expect(await device.ask('/passcode', { id, pass, old: '999999', passcode: '222222' })).toEqual({ no: 'wrong' })
    const next = await device.ask('/passcode', { id, pass, old: '123456', passcode: '222222' })
    await device.ask('', hello(id, 1, { pass }))
    expect(device.status).toBe(403)
    await device.ask('', hello(id, 1, next))
    expect(device.status).toBe(200)
  })
  it('wrong ones here are counted here, and nobody elsewhere can lock this device out', async () => {
    const { device, id } = await somebody('moonfox')
    await device.ask('/always', { id, isOn: true })
    for (let i = 0; i < 6; i++) await newDevice(office, `10.0.5.${i}`).ask('/sign-in', { username: 'moonfox', passcode: '000000' })
    expect(await device.ask('/open', { id, passcode: '123456' })).toMatchObject({ pass: expect.any(String) })
    for (let i = 0; i < 5; i++) await device.ask('/open', { id, passcode: '000000' })
    expect(await device.ask('/open', { id, passcode: '123456' })).toMatchObject({ no: 'locked' })
  })
  it('the secret from before does not get around it', async () => {
    const [id, secret] = [idOf('p'), idOf('s')]
    const device = newDevice(office)
    await device.ask('/here', { bring: [{ id, secret }] })
    await device.ask('/username', { id, username: 'moonfox', passcode: '123456' })
    await device.ask('/always', { id, isOn: true })
    await newDevice(office).ask('', hello(id, 1, { secret }))
    const other = newDevice(office)
    await other.ask('', hello(id, 1, { secret }))
    expect(other.status).toBe(403)
  })
})

describe('an empty profile', () => {
  it('makes room when somebody comes to the device, but never one with a username', async () => {
    const device = newDevice(office)
    const empty = 'e'.repeat(32)
    await device.ask('/here', { bring: [{ id: empty }] })
    expect((await device.ask('/here', { drop: empty })).profiles).toEqual([])
    const { device: other, id } = await somebody('moonfox')
    expect((await other.ask('/here', { drop: id })).profiles).toHaveLength(1)
  })
})

describe('the profile page', () => {
  it('has for others only what somebody shows: a hidden part is not in the answer at all', async () => {
    const { device, id } = await somebody('moonfox')
    const other = (await somebody('zebra')).device
    await device.ask('', { ...hello(id), asks: [[1, { do: 'hide', part: 'people', isHidden: true }], [2, { do: 'hide', part: 'best', isHidden: true }]] })
    const page = await other.ask('/page', { username: 'moonfox' })
    expect(Object.keys(page)).toEqual(['username', 'face', 'pages'])
    for (const game of ['taroker', 'warot']) expect(Object.keys(page.pages[game])).toEqual(['games', 'bots', 'used'])
    for (const word of ['people', 'best', 'hidden', 'tickets', 'decks', id]) expect(other.raw).not.toContain(word)
    await device.ask('', { ...hello(id), asks: [[3, { do: 'hide', part: 'people', isHidden: false }]] })
    expect(Object.keys((await other.ask('/page', { username: 'moonfox' })).pages.warot)).toEqual(['games', 'people', 'bots', 'used'])
  })
  it('nobody who has not been here, and nobody who does not exist', async () => {
    await somebody('moonfox')
    expect(await newDevice(office).ask('/page', { username: 'moonfox' })).toEqual({ no: 'wrong' })
    expect(await (await somebody('zebra')).device.ask('/page', { username: 'nobody' })).toEqual({ no: 'wrong' })
  })
})

describe('the recovery code', () => {
  it('is two words and four digits, however it is typed', () => {
    expect(newRecovery(new Uint32Array([0, 1, 42]))).toBe(`${WORDS[0]} ${WORDS[1]} 0042`)
    expect(new Set(WORDS).size).toBe(WORDS.length)
    expect(WORDS.length).toBeGreaterThan(256)
    expect([' raven crown  7314 ', 'RavenCrown7314', 'raven-crown-7314'].map(readRecovery)).toEqual(Array(3).fill('RAVENCROWN7314'))
    expect(['raven crown', '7314', 'raven crown 731', 7, null, 'a'.repeat(99)].map(readRecovery)).toEqual(Array(6).fill(null))
  })
  it('is shown again on a device that is signed in, and the same each time', async () => {
    const { device, id, recovery } = await somebody('moonfox')
    expect(recovery).toMatch(/^[A-Z]+ [A-Z]+ \d{4}$/)
    expect(await device.ask('/recovery', { id })).toEqual({ recovery })
  })
  it('lets somebody choose a new passcode, once, and a new one takes its place', async () => {
    const { device, id, recovery } = await somebody('moonfox')
    const two = newDevice(office)
    // First it is only looked at.
    expect(await two.ask('/recover', { username: 'moonfox', code: recovery.toLowerCase() })).toEqual({})
    const done = await two.ask('/recover', { username: 'moonfox', code: recovery, passcode: '777777' })
    expect(done).toMatchObject({ profile: { id, username: 'moonfox' }, recovery: expect.stringMatching(/\d{4}$/) })
    expect(done.recovery).not.toBe(recovery)
    await device.ask('', hello(id))
    expect(device.status).toBe(403)
    expect(await two.ask('/recover', { username: 'moonfox', code: recovery, passcode: '888888' })).toEqual({ no: 'wrong' })
    expect(await device.ask('/sign-in', { username: 'moonfox', passcode: '777777' })).toMatchObject({ profile: { id } })
  })
  it('wrong ones are counted apart from passcodes, in the same way', async () => {
    const { recovery } = await somebody('moonfox')
    for (let i = 0; i < 5; i++) await newDevice(office, `10.0.6.${i}`).ask('/recover', { username: 'moonfox', code: 'RAVEN CROWN 0000' })
    expect(await newDevice(office).ask('/recover', { username: 'moonfox', code: recovery })).toMatchObject({ no: 'locked', until: now + 15 * MINUTE })
    expect(await newDevice(office).ask('/sign-in', { username: 'moonfox', passcode: '123456' })).toMatchObject({ profile: {} })
  })
  it('one from Wyatt works the same way for a day, and once', async () => {
    const { id } = await somebody('moonfox')
    const give = async (code: string) => void (await office.base.db.prepare('INSERT OR REPLACE INTO resets (username, code, until) VALUES (?1, ?2, ?3)').bind('moonfox', await lockOf(`moonfox ${readRecovery(code)}`), now + 24 * HOUR).run())
    await give('OWL RIVER 1234')
    now += 24 * HOUR
    expect(await newDevice(office).ask('/recover', { username: 'moonfox', code: 'OWL RIVER 1234', passcode: '777777' })).toEqual({ no: 'wrong' })
    await give('OWL RIVER 1234')
    expect(await newDevice(office).ask('/recover', { username: 'moonfox', code: 'OWL RIVER 1234', passcode: '777777' })).toMatchObject({ profile: { id } })
    expect(await newDevice(office).ask('/recover', { username: 'moonfox', code: 'OWL RIVER 1234', passcode: '777777' })).toEqual({ no: 'wrong' })
  })
})

describe('the safe', () => {
  it('what is sealed is opened with the same secret and for the same one only', async () => {
    const [safe, other] = [safeWith('one'), safeWith('two')]
    const sealed = await safe.seal('RAVEN CROWN 7314', 'me')
    expect(sealed).not.toContain('RAVEN')
    expect([await safe.open(sealed, 'me'), await safe.open(sealed, 'you'), await other.open(sealed, 'me'), await safe.open('nonsense', 'me')]).toEqual(['RAVEN CROWN 7314', null, null, null])
    expect(await safe.mark('a', 'b')).not.toBe(await other.mark('a', 'b'))
  })
})
