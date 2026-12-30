import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWCOMER } from '../engine/people'
import { Connection, RETRY, type Line, type Sight } from './connection'
import { CLOSED_FOR_GOOD, CLOSED_FOR_NOW, type FromRoom, type ToRoom } from './messages'
import { newRoom, step, type Input, type Room } from './room'

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => void vi.useRealTimers())

/** A room at the other end of lines that only exist here. */
class Far {
  room: Room | null
  lines = new Map<string, Line & { isDead?: boolean }>()
  dialled = 0
  isDown = false
  constructor(game: 'taroker' | 'warot' = 'taroker') {
    this.room = newRoom('m4kq7wd2xv', game, { rituals: false }, Date.now(), 1)
  }
  dial = (): Line => {
    const link = `link-${++this.dialled}`
    const line: Line & { isDead?: boolean } = {
      onopen: null, onmessage: null, onclose: null,
      send: (text) => {
        if (line.isDead) return
        if (text === 'ping') return void setTimeout(() => !line.isDead && line.onmessage?.({ data: 'pong' }), 5)
        setTimeout(() => this.step({ type: 'message', link, message: JSON.parse(text) as ToRoom }), 5)
      },
      close: () => {
        if (this.lines.delete(link) && !line.isDead) setTimeout(() => this.step({ type: 'closed', link }), 5)
      },
    }
    if (this.isDown) setTimeout(() => line.onclose?.({ code: 1006 }), 20)
    else {
      this.lines.set(link, line)
      setTimeout(() => line.onopen?.(), 5)
    }
    return line
  }
  step(input: Input) {
    const { room, send, close } = step(this.room, input, Date.now(), { seed: 5, key: `key-${this.dialled}` })
    this.room = room
    for (const { link, message } of send) this.tell(link, message)
    for (const { link, code } of close) this.cut(link, code)
  }
  tell(link: string, message: FromRoom) {
    const line = this.lines.get(link)
    const data = JSON.stringify(message)
    setTimeout(() => !line?.isDead && line?.onmessage?.({ data }), 5)
  }
  cut(link: string, code: number) {
    const line = this.lines.get(link)
    this.lines.delete(link)
    setTimeout(() => line?.onclose?.({ code }), 6)
  }
}
function connect(far: Far, tab = 'a') {
  const keys = new Map<string, string>()
  const heard: { changes: string[]; sights: Sight[]; refused: number } = { changes: [], sights: [], refused: 0 }
  const connection: Connection = new Connection(
    'm4kq7wd2xv',
    { dial: far.dial, person: () => ({ ...NEWCOMER, name: tab }), tab, version: '', keyFor: (id) => keys.get(id) ?? null, keepKey: (id, key) => void keys.set(id, key) },
    { onChange: () => heard.changes.push(connection.status), onSight: (sight) => heard.sights.push(sight), onRefused: () => heard.refused++ },
  )
  return { connection, heard, keys }
}

describe('a connection to a room', () => {
  it('sits down and hears of the others', () => {
    const far = new Far()
    const { connection } = connect(far)
    vi.advanceTimersByTime(50)
    connect(far, 'b')
    vi.advanceTimersByTime(50)
    expect(connection).toMatchObject({ status: 'here', you: 0 })
    expect(connection.news!.seats.filter(({ kind }) => kind === 'person').map(({ person }) => person.name)).toEqual(['a', 'b'])
  })
  it('builds the whole log from the lines that are new', () => {
    const far = new Far()
    const { connection, heard } = connect(far)
    vi.advanceTimersByTime(50)
    connection.say({ type: 'start' })
    vi.advanceTimersByTime(50)
    connection.say({ type: 'action', number: 1, action: { type: 'themes', themes: [] } })
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(1000)
      far.step({ type: 'time', quiet: [] })
      connection.say({ type: 'shown', number: heard.sights.at(-1)!.number })
    }
    const last = heard.sights.at(-1)!
    expect(heard.sights.length).toBeGreaterThan(2)
    expect(heard.sights.map(({ isFresh }) => isFresh)).toEqual(heard.sights.map(() => false))
    expect(last.view.log.length).toBe((far.room!.play!.state as { log: unknown[] }).log.length)
  })
  it('comes back at once into the same seat, and is told everything again', () => {
    const far = new Far()
    const { connection, heard } = connect(far)
    vi.advanceTimersByTime(50)
    connection.say({ type: 'start' })
    vi.advanceTimersByTime(50)
    far.cut('link-1', 1006)
    far.step({ type: 'closed', link: 'link-1' })
    vi.advanceTimersByTime(7)
    expect(connection.status).toBe('lost')
    expect(connection.say({ type: 'start' })).toBe(false)
    vi.advanceTimersByTime(50)
    expect(connection).toMatchObject({ status: 'here', you: 0 })
    expect(heard.sights.map(({ isFresh }) => isFresh)).toEqual([false, true])
  })
  it('keeps trying every few seconds while there is no network, and at once when there is one again', () => {
    const far = new Far()
    const { connection } = connect(far)
    vi.advanceTimersByTime(50)
    far.isDown = true
    far.cut('link-1', CLOSED_FOR_NOW)
    vi.advanceTimersByTime(10_500)
    expect(far.dialled).toBeGreaterThanOrEqual(5)
    expect(far.dialled).toBeLessThanOrEqual(3 + 10_500 / RETRY)
    far.isDown = false
    connection.wake()
    vi.advanceTimersByTime(30)
    expect(connection.status).toBe('here')
  })
  it('finds out that a line is dead: by itself after a while, and quickly when the page is back in view', () => {
    const far = new Far()
    const { connection } = connect(far)
    vi.advanceTimersByTime(50)
    far.lines.get('link-1')!.isDead = true
    vi.advanceTimersByTime(30_000)
    expect([connection.status, far.dialled]).toEqual(['here', 2])
    far.lines.get('link-2')!.isDead = true
    connection.wake()
    vi.advanceTimersByTime(2_600)
    expect([connection.status, far.dialled]).toEqual(['here', 3])
  })
  it('hangs up when the page is put away, and is back when it is shown again', () => {
    const far = new Far()
    const { connection } = connect(far)
    vi.advanceTimersByTime(50)
    connection.rest()
    vi.advanceTimersByTime(20_000)
    expect([connection.status, far.dialled, far.room!.seats[0].link]).toEqual(['lost', 1, null])
    connection.wake()
    vi.advanceTimersByTime(50)
    expect([connection.status, far.dialled]).toEqual(['here', 2])
  })
  it('does not give up a line on which nobody says anything', () => {
    const far = new Far()
    const { connection } = connect(far)
    vi.advanceTimersByTime(10 * 60_000)
    expect([connection.status, far.dialled]).toEqual(['here', 1])
  })
  it('stays away when it is refused, and when it leaves', () => {
    const far = new Far()
    // Four sit down, eight look on, and then there is no room for anyone.
    const all = [...'abcdefghijklm'].map((tab) => {
      const each = connect(far, tab)
      vi.advanceTimersByTime(50)
      return each.connection
    })
    vi.advanceTimersByTime(20_000)
    expect([all[4].status, all[4].you, all[11].you]).toEqual(['here', -1, -8])
    expect([all[12].status, all[12].why, far.dialled]).toEqual(['refused', 'full', 13])
    all[1].leave()
    vi.advanceTimersByTime(20_000)
    expect([all[1].status, far.dialled]).toEqual(['left', 13])
    expect(all[0].news!.seats.filter(({ kind }) => kind === 'person').length).toBe(3)
    expect(CLOSED_FOR_GOOD).not.toBe(CLOSED_FOR_NOW)
  })
  it('hands a refused move on, and stays', () => {
    const far = new Far()
    const { connection, heard } = connect(far)
    vi.advanceTimersByTime(50)
    connection.say({ type: 'seat', change: 0 })
    vi.advanceTimersByTime(50)
    expect([heard.refused, connection.status]).toEqual([1, 'here'])
  })
})
