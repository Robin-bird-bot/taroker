import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeEach, describe, expect, it } from 'vitest'
import { A_GROUP, FRIEND_AGAIN, isPushAddress, nextWeek, passFor, publicKey } from './push'
import { newDevice, newOffice, PUSH } from './signing.testing'

/* Notifications: who is told what, and how often. docs/PROFILES.md, "Notifications" */

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** A Tuesday at noon, in Greenwich. */
const TUESDAY = Date.UTC(2027, 0, 5, 12)
const SUNDAY = Date.UTC(2027, 0, 10)
let now = TUESDAY
let office = newOffice(() => now)
beforeEach(() => {
  now = TUESDAY
  office = newOffice(() => now)
})
const address = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`
const idOf = (name: string) => name.replace(/[^a-z0-9]/g, '').padEnd(32, 'x').slice(0, 32)
async function person(username: string, device = newDevice(office)) {
  const id = idOf(username)
  await device.ask('/here', { bring: [{ id }] })
  await device.ask('/username', { id, username, passcode: '204681' })
  await device.ask('/face', { id, person: { name: username.toUpperCase(), character: 3, color: 2 }, settings: null })
  return {
    id, device,
    wants: (more: object, where = address(username)) => device.ask('/push/set', { id, address: where, zone: 0, ...more }),
    friend: (path: string, other: string, more: object = {}) => device.ask(`/friends/${path}`, { id, username: other, ...more }),
    async comes() {
      const line = office.street.connect(id, username)
      await line.say({ type: 'hello', doing: { at: 'menu' } })
      await office.arrived()
      return line
    },
    /** What the device shows after something has arrived. */
    news: async () => ((await device.ask('/push/news', {})) as { news: { kind: string; username?: string }[] }).news.map(({ kind, username }) => username ?? kind),
  }
}
const sent = () => office.post.sent.map((letter) => letter.address.split('/').at(-1))
async function goneFor(line: { leave(): Promise<void> }, time: number) {
  await line.leave()
  now += time
  await office.street.ring()
}

describe('a new week', () => {
  it('comes on Sunday at ten in the morning, by the clock of the device', () => {
    expect(nextWeek(TUESDAY, 0)).toBe(SUNDAY + 10 * HOUR)
    // California is eight hours behind, Tokyo nine ahead.
    expect(nextWeek(TUESDAY, 480)).toBe(SUNDAY + 18 * HOUR)
    expect(nextWeek(TUESDAY, -540)).toBe(SUNDAY + HOUR)
    // Just before, and at that moment.
    expect(nextWeek(SUNDAY + 10 * HOUR - 1, 0)).toBe(SUNDAY + 10 * HOUR)
    expect(nextWeek(SUNDAY + 10 * HOUR, 0)).toBe(SUNDAY + 10 * HOUR + 7 * DAY)
    // In Tokyo it is Sunday already while it is still Saturday in Greenwich.
    expect(nextWeek(SUNDAY - 9 * HOUR, -540)).toBe(SUNDAY + HOUR)
  })
  it('whoever wants it is told once, and again a week later', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.wants({ week: true })
    await ben.wants({ friends: true })
    expect(office.post.wakes).toBe(SUNDAY + 10 * HOUR)
    now = office.post.wakes! - 1
    await office.sunday()
    expect(sent()).toEqual([])
    now = office.post.wakes!
    await office.sunday()
    expect(sent()).toEqual(['ann'])
    expect(await ann.news()).toEqual(['week'])
    expect(office.post.wakes).toBe(SUNDAY + 10 * HOUR + 7 * DAY)
    now += HOUR
    await office.sunday()
    expect(sent()).toEqual(['ann'])
    now = office.post.wakes!
    await office.sunday()
    expect(sent()).toEqual(['ann', 'ann'])
  })
  it('many people are told in small groups, one after the other', async () => {
    const many = A_GROUP * 2 + 5
    const device = newDevice(office)
    const db = office.base.db
    const ann = await person('ann', device)
    await ann.wants({ week: true })
    await db.batch(Array.from({ length: many - 1 }, (_, i) => db.prepare('INSERT INTO pushes (device, profile, address, week) VALUES (?1, ?1, ?2, ?3)').bind(`d${i}`, address(`d${i}`), SUNDAY + 10 * HOUR)))
    now = SUNDAY + 10 * HOUR
    const counts = []
    while (office.post.wakes! < SUNDAY + DAY) {
      now = Math.max(now, office.post.wakes!)
      const before = sent().length
      await office.sunday()
      counts.push(sent().length - before)
    }
    expect(counts).toEqual([A_GROUP, A_GROUP, 5])
    expect(new Set(sent()).size).toBe(many)
  })
  it('a device that has moved away is forgotten, and one that could not be reached is not', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.wants({ week: true })
    await ben.wants({ week: true })
    office.post.gone.add(address('ann'))
    now = SUNDAY + 10 * HOUR
    await office.sunday()
    expect(office.base.rows('pushes')).toMatchObject([{ address: address('ben') }])
    office.post.isDown = true
    now += 7 * DAY
    await office.sunday()
    expect(office.base.rows('pushes')).toHaveLength(1)
  })
  it('two profiles on one device are told once', async () => {
    const device = newDevice(office)
    const [ann, ben] = [await person('ann', device), await person('ben', device)]
    await ann.wants({ week: true }, address('phone'))
    await ben.wants({ week: true }, address('phone'))
    now = SUNDAY + 10 * HOUR
    await office.sunday()
    expect(sent()).toEqual(['phone'])
    expect(await ann.news()).toEqual(['week'])
  })
})

describe('a friend comes online', () => {
  async function two() {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.friend('add', 'ben')
    await ben.friend('accept', 'ann')
    await ann.wants({ friends: true })
    return [ann, ben] as const
  }
  it('is told when the game is not open, and only to who wants it', async () => {
    const [ann, ben] = await two()
    await ben.comes()
    expect(sent()).toEqual(['ann'])
    expect(await ann.news()).toEqual(['ben'])
    await ann.comes()
    // Ben has asked for nothing.
    expect(sent()).toEqual(['ann'])
  })
  it('not while the game is open', async () => {
    const [ann, ben] = await two()
    await ann.comes()
    await ben.comes()
    expect(sent()).toEqual([])
  })
  it('at most once in four hours for each friend', async () => {
    const [ann, ben] = await two()
    const cleo = await person('cleo')
    await ann.friend('add', 'cleo')
    await cleo.friend('accept', 'ann')
    let line = await ben.comes()
    await goneFor(line, FRIEND_AGAIN - 1)
    line = await ben.comes()
    expect(sent()).toEqual(['ann'])
    await cleo.comes()
    expect(sent()).toEqual(['ann', 'ann'])
    await goneFor(line, 60_000)
    await ben.comes()
    expect(sent()).toHaveLength(3)
  })
  it('not with the bell off, and not when they are no friends any more', async () => {
    const [ann, ben] = await two()
    await ann.friend('bell', 'ben', { isOn: false })
    await goneFor(await ben.comes(), 60_000)
    await ann.friend('bell', 'ben', { isOn: true })
    await ann.friend('remove', 'ben')
    await ben.comes()
    expect(sent()).toEqual([])
  })
  it('a phone that was off does not say hours later that somebody is online', async () => {
    const [ann, ben] = await two()
    await ben.comes()
    now += 16 * 60_000
    expect(await ann.news()).toEqual([])
  })
})

describe('the device and its key', () => {
  it('only learns what is meant for it, and each thing once', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.wants({ week: true })
    now = SUNDAY + 10 * HOUR
    await office.sunday()
    expect(await ben.news()).toEqual([])
    expect(await ann.news()).toEqual(['week'])
    // A second letter that arrived at the same moment shows the same again, in the same place.
    now += 30_000
    expect(await ann.news()).toEqual(['week'])
    now += 60_000
    expect(await ann.news()).toEqual([])
    const stranger = newDevice(office)
    await stranger.ask('/push/news', {})
    expect(stranger.status).toBe(403)
  })
  it('nothing that is sent says who it is for or why', async () => {
    const ann = await person('ann')
    await ann.wants({ week: true })
    now = SUNDAY + 10 * HOUR
    await office.sunday()
    const [{ headers }] = office.post.sent
    expect(Object.keys(headers).sort()).toEqual(['Authorization', 'Content-Length', 'TTL', 'Urgency'])
    expect(headers['Content-Length']).toBe('0')
    expect(JSON.stringify(office.post.sent)).not.toContain(ann.id)
  })
  it('switching it off, a new passcode and another profile end it', async () => {
    const ann = await person('ann')
    await ann.wants({ week: true })
    await ann.wants({ week: false })
    expect(office.base.rows('pushes')).toEqual([])
    const other = newDevice(office)
    await other.ask('/sign-in', { username: 'ann', passcode: '204681' })
    await other.ask('/push/set', { id: ann.id, address: address('other'), friends: true, zone: 0 })
    await ann.wants({ friends: true })
    await ann.device.ask('/passcode', { id: ann.id, passcode: '111222' })
    expect(office.base.rows('pushes')).toMatchObject([{ address: address('ann') }])
    const ben = await person('ben')
    await ben.device.ask('/push/set', { id: ann.id, address: address('ben'), week: true, zone: 0 })
    expect(ben.device.status).toBe(403)
  })
  it('a new address takes the place of the old one', async () => {
    const [ann, ben] = [await person('ann'), await person('ben')]
    await ann.wants({ week: true })
    await ben.device.ask('/push/moved', { old: address('ann'), address: address('ben') })
    expect(office.base.rows('pushes')).toMatchObject([{ address: address('ann') }])
    await ann.device.ask('/push/moved', { old: address('ann'), address: address('new') })
    expect(office.base.rows('pushes')).toMatchObject([{ address: address('new') }])
  })
  it('is only ever sent to the makers of browsers', async () => {
    const good = ['https://fcm.googleapis.com/fcm/send/abc:def', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc', 'https://wns2-by3p.notify.windows.com/w/?token=abc']
    const bad = ['http://fcm.googleapis.com/fcm/send/abc', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://notpush.apple.com/x', 'https://127.0.0.1/', 'nothing', null, 7]
    expect(good.filter(isPushAddress)).toEqual(good)
    expect(bad.filter(isPushAddress)).toEqual([])
    const ann = await person('ann')
    await ann.wants({ week: true }, 'https://evil.example/')
    expect(office.base.rows('pushes')).toEqual([])
  })
  it('the pass is signed with the key that browsers are told, and is for this maker only', async () => {
    const pass = await passFor(PUSH, 'https://web.push.apple.com/abc', now)
    const [, token, key] = pass.match(/^vapid t=(.+), k=(.+)$/)!
    expect(key).toBe(publicKey(PUSH))
    const bytes = (text: string) => Uint8Array.from(Buffer.from(text, 'base64url'))
    expect(bytes(key)).toHaveLength(65)
    const [head, body, mark] = token.split('.')
    const words = JSON.parse(Buffer.from(body, 'base64url').toString())
    expect(words).toEqual({ aud: 'https://web.push.apple.com', exp: now / 1000 + 12 * 3600, sub: 'https://multiplayer.taroker.workers.dev' })
    const open = await crypto.subtle.importKey('raw', bytes(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, open, bytes(mark), new TextEncoder().encode(`${head}.${body}`))).toBe(true)
    // The secret part is in nothing that leaves the server.
    expect(pass).not.toContain(PUSH.split('.')[2])
  })
})

describe('the service worker', () => {
  function worker(answer: () => unknown, windows: { url: string }[] = []) {
    const listeners = new Map<string, (event: object) => void>()
    const shown: { title: string; body: string; tag: string; to: string }[] = []
    const did: string[] = []
    const self = {
      registration: { scope: 'https://game.example/', showNotification: async (title: string, { body, tag, data }: { body: string; tag: string; data: { to: string } }) => void shown.push({ title, body, tag, to: data.to }) },
      clients: { matchAll: async () => windows.map(({ url }) => ({ url, postMessage: ({ to }: { to: string }) => did.push(`told ${to}`), focus: async () => did.push('focus') })), openWindow: async (to: string) => did.push(`open ${to}`) },
      addEventListener: (name: string, listener: (event: object) => void) => listeners.set(name, listener),
      skipWaiting() {},
    }
    runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), { self, URL, fetch: async () => ({ ok: true, json: async () => answer() }) })
    const happens = async (name: string, event: object = {}) => {
      let wait: unknown
      listeners.get(name)!({ ...event, waitUntil: (work: unknown) => (wait = work) })
      await wait
    }
    return { listeners, shown, did, happens }
  }
  it('never answers for a page or a file', () => {
    expect([...worker(() => null).listeners.keys()].sort()).toEqual(['install', 'notificationclick', 'push', 'pushsubscriptionchange'])
  })
  it('shows what there is', async () => {
    const { shown, happens } = worker(() => ({ news: [{ kind: 'week' }, { kind: 'friend', username: 'samwise', face: { name: 'Sam' } }, { kind: 'friend', username: 'noor', face: null }] }))
    await happens('push')
    expect(shown.map(({ title, to }) => [title, to])).toEqual([['New weekly bounties', '#/bounties/taroker'], ['Sam is online', '#/friends/taroker'], ['@noor is online', '#/friends/taroker']])
  })
  it('always shows something, also without a connection or when there is nothing', async () => {
    for (const answer of [() => ({ news: [] }), () => { throw new Error('No connection') }]) {
      const { shown, happens } = worker(answer)
      await happens('push')
      expect(shown).toHaveLength(1)
    }
  })
  it('a tap goes to the game if it is open, and opens it if it is not', async () => {
    const tap = { notification: { close() {}, data: { to: '#/friends/taroker' } } }
    const closed = worker(() => null, [{ url: 'https://other.example/' }])
    await closed.happens('notificationclick', tap)
    expect(closed.did).toEqual(['open https://game.example/#/friends/taroker'])
    const open = worker(() => null, [{ url: 'https://game.example/t/m4kq7wd2xv' }])
    await open.happens('notificationclick', tap)
    expect(open.did).toEqual(['told #/friends/taroker', 'focus'])
  })
})
