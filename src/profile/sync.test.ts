import { describe, expect, it } from 'vitest'
import { random } from '../engine/random'
import { answered, newAccount, readLetter, type Account } from './account'
import { copiesOf, newProfile, type Answer, type Ask, type Profile } from './profile'
import { alone, arrived, failed, newKept, packed, shown, wished, type Kept } from './sync'

const NOW = Date.UTC(2027, 0, 5, 12)
const DAY = Math.floor(NOW / 864e5)
function luck(seed: number) {
  let now = seed
  return () => {
    const [value, next] = random(now)
    now = next
    return value
  }
}
const game = (won = true): Ask => ({ do: 'played', played: { game: 'taroker', rounds: [], day: DAY, end: { won, vs: 'hard', bots: [], was: [] } } })
const BUY: Ask = { do: 'buy', pack: 'ritual', day: DAY }

/** A server and the devices that talk to it, over a line that loses letters and answers. */
class World {
  time = NOW
  account: Account
  devices: { kept: Kept; answers: Map<string, Answer>; lost: Set<string>; awaited: Set<string> }[]
  private names = 0
  constructor(readonly chance: () => number, readonly loses: number, count = 1, tickets = 100) {
    this.account = newAccount('lock', NOW, DAY)
    this.account = { ...this.account, profile: { ...this.account.profile, tickets } }
    this.devices = Array.from({ length: count }, (_, i) => ({ kept: newKept('a'.repeat(32), 's'.repeat(32), 'abcdefgh'[i].repeat(8), NOW, DAY), answers: new Map(), lost: new Set(), awaited: new Set() }))
  }
  put(ask: Ask, at = 0) {
    const device = this.devices[at]
    const key = `${++this.names}`
    const [kept, answer] = wished(device.kept, { key, ask }, this.time, DAY)
    device.kept = kept
    if (ask.do === 'buy') device.awaited.add(key)
    return { key, answer }
  }
  /** Tries to send once. */
  send(at = 0) {
    const device = this.devices[at]
    const [kept, letter] = packed(device.kept)
    device.kept = kept
    const fail = () => {
      const [next, given] = failed(device.kept)
      device.kept = next
      for (const key of given) {
        device.lost.add(key)
        device.awaited.delete(key)
      }
      return false
    }
    if (this.chance() < this.loses) return fail()
    const read = readLetter(JSON.parse(JSON.stringify(letter)))!
    const [account, reply] = answered(this.account, read, this.time, this.chance)
    this.account = account
    if (this.chance() < this.loses) return fail()
    const [next, done] = arrived(device.kept, JSON.parse(JSON.stringify(reply)), (key) => device.awaited.has(key))
    device.kept = next
    for (const { key, answer } of done) {
      expect(device.answers.has(key)).toBe(false)
      device.answers.set(key, answer)
      device.awaited.delete(key)
    }
    return true
  }
  sendAll(at = 0) {
    while (this.devices[at].kept.sent.length + this.devices[at].kept.queue.length > 0) this.send(at)
    while (!this.send(at));
  }
}
const extra = (profile: Profile) => Object.values(profile.cards).reduce<number>((sum, count) => sum + (count ?? 0), 0)

describe('the copy on the device', () => {
  it('shows a game at once, and the server comes to the same', () => {
    const world = new World(luck(1), 0)
    const { answer } = world.put(game())
    expect(answer.tickets).toEqual({ finish: 10, win: 20, rival: 15 })
    const before = shown(world.devices[0].kept, NOW, DAY)
    expect(before.tickets).toBe(145)
    world.send()
    expect(world.devices[0].kept.copy.tickets).toBe(145)
    expect(shown(world.devices[0].kept, NOW, DAY)).toEqual(before)
  })
  it('games without a connection wait, however long, and are each paid once', () => {
    const world = new World(luck(2), 1)
    for (let i = 0; i < 40; i++) {
      world.time += 10 * 60_000
      world.put(game(i % 2 === 0))
      world.send()
    }
    expect(shown(world.devices[0].kept, world.time, DAY).earned).toBe(40 * 25 + 20 * 20)
    expect(world.account.profile.earned).toBe(0)
    ;(world as { loses: number }).loses = 0
    world.sendAll()
    expect(world.account.profile.earned).toBe(40 * 25 + 20 * 20)
  })
  it('a visit on the same day is not sent twice, and of the same colour only the last word', () => {
    const world = new World(luck(3), 0)
    for (let i = 0; i < 3; i++) world.put({ do: 'hello', day: DAY })
    expect(world.devices[0].kept.queue).toHaveLength(1)
  })
})

describe('buying', () => {
  it('is not done later when nobody expects it any more', () => {
    const world = new World(luck(4), 1)
    const { key } = world.put(BUY)
    world.send()
    expect(world.devices[0].lost.has(key)).toBe(true)
    ;(world as { loses: number }).loses = 0
    world.sendAll()
    expect(world.account.profile.tickets).toBe(100)
    expect(world.devices[0].kept.missed).toBeUndefined()
  })
  it('nothing is lost if only the answer did not arrive: the pack can still be opened', () => {
    const world = new World(luck(5), 0)
    world.put(BUY)
    // The server has it, but the line breaks before the answer.
    const [kept, letter] = packed(world.devices[0].kept)
    world.devices[0].kept = failed(kept)[0]
    world.devices[0].awaited.clear()
    world.account = answered(world.account, readLetter(letter)!, NOW, world.chance)[0]
    expect(world.account.profile.tickets).toBe(20)
    world.sendAll()
    const { missed, copy } = world.devices[0].kept
    expect(missed).toMatchObject({ pack: 'ritual' })
    expect(missed!.drawn).toHaveLength(5)
    expect(copy.tickets).toBe(20)
    for (const { card } of missed!.drawn) expect(copiesOf(copy, card)).toBeGreaterThan(copiesOf(newProfile(NOW, DAY), card))
  })
  it('with two devices on a bad line every ticket and every card is accounted for', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const chance = luck(seed * 991)
      const world = new World(chance, 0.35, 2, 2000)
      let played = 0
      for (let i = 0; i < 60; i++) {
        world.time += 5 * 60_000
        const at = chance() < 0.5 ? 0 : 1
        const what = chance()
        if (what < 0.4) {
          world.put(game(), at)
          played++
        } else if (what < 0.7) world.put(BUY, at)
        world.send(at)
      }
      ;[0, 1].forEach((at) => world.sendAll(at))
      const { profile } = world.account
      expect(profile.earned).toBe(played * 45)
      const spent = 2000 + profile.earned - profile.tickets
      expect(spent % 80).toBe(0)
      expect(extra(profile)).toBe((spent / 80) * 5)
      world.sendAll(0)
      expect(world.devices[0].kept.copy).toEqual(profile)
      for (const { awaited, answers, lost } of world.devices) {
        expect(awaited.size).toBe(0)
        for (const key of lost) expect(answers.get(key)?.drawn === undefined || world.devices.some(({ kept }) => kept.missed)).toBe(true)
      }
    }
  })
  it('without any server the device answers by itself', () => {
    const [queued] = wished(newKept('a', 's', 'd', NOW, DAY), { key: '1', ask: BUY }, NOW, DAY)
    const [kept, done] = alone(queued, NOW, luck(6))
    expect(done[0].answer.drawn).toHaveLength(5)
    expect([kept.copy.tickets, kept.queue.length, extra(kept.copy)]).toEqual([20, 0, 5])
  })
})
