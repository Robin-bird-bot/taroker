import { describe, expect, it } from 'vitest'
import { answered, newAccount, reported } from '../profile/account'
import { BAD, Device, Hub, ID, tarokerBrain, warotBrain } from './hub.testing'
import type { Debt } from './room'

const DAY = Math.floor(1_000_000 / 864e5)
const debtsOf = (hub: Hub, { profile }: Device): Debt[] => hub.debts.filter((debt) => debt.profile === profile)
const isOver = (hub: Hub) => (hub.room?.play?.state as { phase: string } | undefined)?.phase
/** Everybody who is not there any more comes back and looks at how it ended. */
function comeBack(hub: Hub) {
  for (const device of hub.devices) if (!device.link && !device.hasLeft) hub.connect(device)
  hub.wait(1000)
}

describe('what is earned at a table with others', () => {
  it.each([['taroker', 1], ['taroker', 2], ['taroker', 3], ['warot', 4], ['warot', 5], ['warot', 6]] as const)('%s, seed %i: in any weather, everybody who stays hears of it once', (game, seed) => {
    const hub = new Hub(game, seed * 1237, game === 'taroker' ? { wins: 2 } : undefined, BAD)
    const brain = game === 'taroker' ? tarokerBrain : warotBrain
    const people = ['Ann', 'Ben'].map((name, i) => hub.join(name, {}, brain(seed + i)))
    hub.say(people[0], { type: 'start' })
    const begun = hub.room!.play !== null
    expect(begun).toBe(true)
    hub.play()
    const id = `${ID}.${hub.room!.games}`
    if (hub.room?.play && ['gameOver', 'over'].includes(isOver(hub)!)) comeBack(hub)
    for (const person of people) {
      const debts = debtsOf(hub, person)
      // One that was away for the whole game, or left before the first round was over, has nothing to tell.
      if (person.hasLeft) {
        expect(debts.length).toBeLessThanOrEqual(1)
        continue
      }
      expect(debts).toHaveLength(1)
      const [{ report, played }] = debts
      expect(report).toBe(id)
      expect(played.end).toMatchObject({ vs: 'people' })
      expect(played.day).toBe(DAY)
      expect(played.game).toBe(game)
      expect(played.rounds.every(({ vs }) => vs === 'people')).toBe(true)
    }
    const winners = people.flatMap((person) => debtsOf(hub, person)).filter(({ played }) => played.end?.won)
    expect(winners.length).toBeLessThanOrEqual(1)
  }, 60_000)

  const table = (seed = 11) => {
    const hub = new Hub('warot', seed)
    const people = ['Ann', 'Ben'].map((name, i) => hub.join(name, {}, warotBrain(seed + i)))
    hub.say(people[0], { type: 'start' })
    return { hub, people }
  }
  it('says what it was, also to somebody who has lost the connection meanwhile', () => {
    const { hub, people } = table()
    hub.play()
    comeBack(hub)
    const [debt] = debtsOf(hub, people[1])
    const [, answer] = reported(newAccount('', hub.now, DAY), debt.report, { do: 'played', played: debt.played }, hub.now)
    // Warot for two.
    expect(answer.tickets).toMatchObject({ finish: 15, rival: 23 })
    hub.step({ type: 'paid', report: debt.report, key: debt.key, answer })
    expect(people[1].earned).toEqual(answer)
    expect(people[0].earned).toBeNull()
    people[1].earned = null
    hub.cut(people[1])
    hub.connect(people[1])
    expect(people[1].earned).toEqual(answer)
    expect(debtsOf(hub, people[1])).toHaveLength(1)
  })
  it('whoever leaves before the end keeps the rounds, but it is no finished game', () => {
    const { hub, people } = table(12)
    expect(() =>
      hub.play(() => {
        if ((hub.room!.play!.tallies?.[people[0].you]?.rounds.length ?? 0) >= 1) throw new Error('enough')
      }),
    ).toThrow('enough')
    hub.say(people[0], { type: 'leave' })
    people[0].hasLeft = true
    const [{ played }] = debtsOf(hub, people[0])
    expect([played.rounds.length, played.end]).toEqual([1, undefined])
    // The other one goes on against the computer, and it still was a game with a person.
    hub.play()
    comeBack(hub)
    expect(debtsOf(hub, people[0])).toHaveLength(1)
    expect(debtsOf(hub, people[1])[0].played.end).toMatchObject({ vs: 'people', bots: [] })
  })
  it('the same profile on two seats is paid once', () => {
    const { hub, people } = table(13)
    hub.play()
    comeBack(hub)
    const debts = people.flatMap((person) => debtsOf(hub, person))
    let account = newAccount('', hub.now, DAY)
    for (const { report, played } of debts) [account] = reported(account, report, { do: 'played', played }, hub.now)
    expect(account.profile.stats.warot.people.games[0] + account.profile.stats.warot.people.games[1]).toBe(1)
    expect(answered(account, { device: 'aaaaaaaa', asks: [] }, hub.now, () => 0)[0]).toBe(account)
  })
  it('a device that sends no profile plays as before', () => {
    const hub = new Hub('warot', 14)
    const device = new Device('Old', { name: 'Old', character: 0, color: 0 } as never, warotBrain(1))
    hub.devices.push(device)
    device.link = 'old'
    hub.say(device, { type: 'hello', person: device.person, key: null, tab: 'old', version: '' })
    hub.say(device, { type: 'start' })
    hub.play()
    expect(hub.debts).toEqual([])
  })
})
