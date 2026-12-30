import { describe, expect, it } from 'vitest'
import { COMPUTERS, freeColor, nameOf, NEWCOMER, readPerson, typedName, withColor, type Person } from './people'

const someone = (change: Partial<Person> = {}): Person => ({ ...NEWCOMER, ...change })

describe('names', () => {
  it('keeps letters of any language, numbers, spaces, apostrophes and dashes', () => {
    expect(typedName("Zoë O'Neil-3")).toBe("Zoë O'Neil-3")
    expect(typedName('<b>Bob</b> & "co"')).toBe('bBobb  co')
    expect(typedName('😀Ada')).toBe('Ada')
  })
  it('stops after twelve, and never starts with a space', () => expect(typedName('  Maximilian the Great')).toBe('Maximilian t'))
  it('calls someone without a name after their character, without "The"', () => {
    expect(nameOf(someone())).toBe('Tower')
    expect(nameOf(someone({ character: 2 }))).toBe('High Priestess')
    expect(nameOf(someone({ name: '   ' }))).toBe('Tower')
    expect(nameOf(someone({ name: 'Bob ' }))).toBe('Bob')
  })
})

describe('what a device sends about a person', () => {
  it('is read as it is when it is right', () => {
    const bob = { name: 'Bob', character: 21, color: 5, inCardColors: true }
    expect(readPerson(bob)).toEqual(bob)
  })
  it.each([null, undefined, 7, 'Bob', [], { character: 22, color: -1 }, { character: 1.5, color: '3', name: 9, inCardColors: 1 }])('is the newcomer where it is not: %j', (from) =>
    expect(readPerson(from)).toEqual(NEWCOMER),
  )
  it('leaves nothing else in it', () => expect(Object.keys(readPerson({ name: 'x', admin: true })).sort()).toEqual(['character', 'color', 'inCardColors', 'name']))
})

describe('colours', () => {
  it('gives the one that is wanted, or the next that is free', () => {
    expect(freeColor(2, [0, 1])).toBe(2)
    expect(freeColor(2, [2, 3])).toBe(4)
    expect(freeColor(5, [5, 0])).toBe(1)
  })
  it('are swapped with whoever has it', () => {
    const people = [NEWCOMER, ...COMPUTERS]
    expect(withColor(people, 0, 1).map(({ color }) => color)).toEqual([1, 2, 3, 0])
    expect(withColor(people, 0, 5).map(({ color }) => color)).toEqual([5, 1, 3, 0])
    expect(withColor(people, 0, 2)).toEqual(people)
  })
})
