import { describe, expect, it } from 'vitest'
import { EMPTY, knock, put, tablesOf } from './lobby'
import { FORGOTTEN, type Listing } from './room'

const table = (change: Partial<Listing> = {}): Listing => ({ game: 'taroker', host: { name: 'Sam', character: 1, color: 1 }, people: [{ character: 1, color: 1 }], size: 4, password: '', ...change })

describe('the list of open tables', () => {
  const two = put(put(EMPTY, 'aaaaaaaaaa', table(), 0, 'door-a'), 'bbbbbbbbbb', table({ password: 'Bird', game: 'warot', size: 2 }), 0, 'door-b')

  it('shows each game its own, without the address or the password', () => {
    expect(tablesOf(two, 'taroker').map(({ door, isLocked }) => [door, isLocked])).toEqual([['door-a', false]])
    expect(tablesOf(two, 'warot').map(({ door, isLocked }) => [door, isLocked])).toEqual([['door-b', true]])
    const shown = JSON.stringify([...tablesOf(two, 'taroker'), ...tablesOf(two, 'warot')])
    for (const secret of ['aaaaaaaaaa', 'bbbbbbbbbb', 'Bird', 'password']) expect(shown).not.toContain(secret)
  })
  it('changes a table where it is, and takes it away', () => {
    const more = put(two, 'aaaaaaaaaa', table({ people: [{ character: 1, color: 1 }, { character: 4, color: 2 }] }), 5, 'other')
    expect(tablesOf(more, 'taroker')).toMatchObject([{ door: 'door-a', people: [{}, {}] }])
    expect(tablesOf(put(more, 'aaaaaaaaaa', null, 6, 'other'), 'taroker')).toEqual([])
  })
  it('puts the tables that are being played below those that wait', () => {
    const played = put(put(two, 'aaaaaaaaaa', table({ isPlayed: true }), 5, 'other'), 'cccccccccc', table(), 6, 'door-c')
    expect(tablesOf(played, 'taroker').map(({ door, isPlayed }) => [door, isPlayed])).toEqual([['door-c', undefined], ['door-a', true]])
  })
  it('is the same list when nothing is new', () => {
    expect(put(two, 'aaaaaaaaaa', table(), 5, 'other')).toBe(two)
    expect(put(two, 'cccccccccc', null, 5, 'other')).toBe(two)
  })
  it('forgets a table that has said nothing for a day', () => {
    const later = put(two, 'cccccccccc', table(), FORGOTTEN, 'door-c')
    expect(later.map(({ id }) => id)).toEqual(['cccccccccc'])
  })

  it('opens the door of a table without a password', () => expect(knock(two, 'door-a', undefined)).toEqual({ type: 'enter', id: 'aaaaaaaaaa' }))
  it('asks for the password otherwise, whatever its capital letters', () => {
    expect([undefined, '', 'cat', 7, null, { length: 4 }].map((password) => knock(two, 'door-b', password))).toEqual(Array(6).fill({ type: 'closed', why: 'password' }))
    expect(knock(two, 'door-b', 'bIRD')).toEqual({ type: 'enter', id: 'bbbbbbbbbb' })
  })
  it.each(['door-x', undefined, null, 'aaaaaaaaaa'])('knows no table behind %j', (door) => expect(knock(two, door, 'Bird')).toEqual({ type: 'closed', why: 'gone' }))
})
