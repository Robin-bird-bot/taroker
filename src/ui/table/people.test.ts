import { afterEach, describe, expect, it } from 'vitest'
import { COMPUTERS, NEWCOMER } from '../../engine/people'
import { awayAt, colorOf, COLORS, changePerson, myPeople, mySeat, parsePeople, personAt, sitDown, withNames, type Guest } from './people'

afterEach(() => sitDown(null))
const guest = (name: string, color: number, away: Guest['away'] = null): Guest => ({ ...NEWCOMER, name, color, away })

describe('the people of this device', () => {
  it('are you and three computer players at first', () => expect(parsePeople(null)).toEqual([NEWCOMER, ...COMPUTERS]))
  it.each(['{', '[]', '7', '[null, 3]'])('are as normal when what was saved is damaged: %s', (saved) => expect(parsePeople(saved)).toEqual([NEWCOMER, ...COMPUTERS]))
  it('never share a colour', () => {
    const colors = parsePeople(JSON.stringify([{ ...NEWCOMER, color: 1 }, ...COMPUTERS])).map(({ color }) => color)
    expect(new Set(colors).size).toBe(4)
  })
  it('swap colours when you take one of theirs', () => {
    changePerson(0, { color: 1, name: 'Wyatt' })
    expect(myPeople().map(({ color }) => color)).toEqual([1, 2, 3, 0])
    expect(myPeople()[0].name).toBe('Wyatt')
    changePerson(0, { color: 2, name: '' })
  })
})

describe('the people at the table', () => {
  const view = { you: 1, players: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }
  it('are your own when you play alone', () => {
    expect(withNames({ ...view, you: 0 }).players.map(({ name }) => name)).toEqual(['You', 'Ash', 'Vesper'])
    expect(colorOf(1)).toBe(COLORS[1])
    expect(mySeat()).toBe(0)
  })
  it('are those of the room when there is one', () => {
    sitDown([guest('Bob', 4), guest('Ann', 5), guest('', 0, 'lost')], 1)
    expect(withNames(view).players.map(({ name }) => name)).toEqual(['Bob', 'You', 'Tower'])
    expect([mySeat(), awayAt(2), awayAt(0), personAt(0).color, colorOf(0)]).toEqual([1, 'lost', null, 4, COLORS[4]])
    sitDown(null)
    expect(personAt(1).name).toBe('Ash')
  })
})
