import { describe, expect, it } from 'vitest'
import { anyCharacter, CHARACTERS, COMPUTER_COLORS, computerPlayer, freeColor, nameOf, NEWCOMER, ownerOf, PLACES, readPerson, SCHEMES, typedName, withColor, type Person } from './people'

const someone = (change: Partial<Person> = {}): Person => ({ ...NEWCOMER, ...change })

describe('names', () => {
  it('keeps letters of any language, numbers, spaces, apostrophes and dashes', () => {
    expect(typedName("Zoë O'Neil-3")).toBe("Zoë O'Neil-3")
    expect(typedName('<b>Bob</b> & "co"')).toBe('bBobb  co')
    expect(typedName('😀Ada')).toBe('Ada')
  })
  it('stops after twelve, and never starts with a space', () => expect(typedName('  Maximilian the Great')).toBe('Maximilian t'))
  it('calls someone without a name after their character, without "The"', () => {
    expect(nameOf(someone())).toBe('Magician')
    expect([2, 10, 12].map((character) => nameOf(someone({ character })))).toEqual(['Priestess', 'Wheel', 'Hanged Man'])
    expect(nameOf(someone({ name: '   ' }))).toBe('Magician')
    for (let character = 0; character < CHARACTERS; character++) expect(typedName(nameOf(someone({ character })))).toBe(nameOf(someone({ character })))
    expect(nameOf(someone({ name: 'Bob ' }))).toBe('Bob')
  })
  it('own things', () => expect(['Sam', 'Lovers', 'Jules'].map(ownerOf)).toEqual(["Sam's", "Lovers'", "Jules's"]))
})

describe('what a device sends about a person', () => {
  it('is read as it is when it is right', () => {
    const bob = { name: 'Bob', character: 21, color: 5, inCardColors: true }
    expect(readPerson(bob)).toEqual(bob)
  })
  it.each([null, undefined, 7, 'Bob', [], { character: 22, color: -1 }, { character: 1.5, color: '3', name: 9, inCardColors: 1 }])('is the newcomer where it is not: %j', (from) =>
    expect(readPerson(from)).toEqual(NEWCOMER),
  )
  it('may have colours of their own: a scheme, or five places in the palette', () => {
    for (const wears of [0, SCHEMES - 1, [0, 0, 0, 0, 0], [179, 180, PLACES - 1, 3, 95], ['#1d74ba', 4, '#000000', 5, '#ffffff']]) expect(readPerson({ ...NEWCOMER, wears })).toEqual({ ...NEWCOMER, wears })
  })
  it.each([-1, SCHEMES, 1.5, '3', '#ff0000', null, true, {}, [], [1, 2, 3, 4], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, PLACES], [1, 2, 3, 4, -1], [1, 2, 3, 4, '#fff'], [1, 2, 3, 4, '#FFFFFF'], [1, 2, 3, 4, '#12345g'], [1, 2, 3, 4, '#ffffff;'], ['url(x)', 1, 2, 3, 4]])('has none when they are not: %j', (wears) => {
    expect(readPerson({ ...NEWCOMER, wears }, { ...NEWCOMER, wears: 4 })).toEqual(NEWCOMER)
    expect('wears' in readPerson({ ...NEWCOMER, wears })).toBe(false)
  })
  it('may have moving colours on the character, but the special one of a name is never believed', () => {
    const wears = ['#ff9024~fiery', 4, '#000000', 5, '#ffffff~champion']
    expect(readPerson({ ...NEWCOMER, wears, special: 'gold' })).toEqual({ ...NEWCOMER, wears })
    for (const wrong of ['#ff9024~', '#ff9024~Fiery', '#ff9024~a;b', '#ff9024~fiery~gold', '~fiery']) expect(readPerson({ ...NEWCOMER, wears: [wrong, 1, 2, 3, 4] })).toEqual(NEWCOMER)
  })
  it('leaves nothing else in it', () => expect(Object.keys(readPerson({ name: 'x', admin: true, isBot: true, special: 'gold' })).sort()).toEqual(['character', 'color', 'inCardColors', 'name']))
})

describe('colours', () => {
  it('gives the one that is wanted, or the next that is free', () => {
    expect(freeColor(2, [0, 1])).toBe(2)
    expect(freeColor(2, [2, 3])).toBe(4)
    expect(freeColor(7, [7, 0])).toBe(1)
  })
  it('are swapped with whoever has it', () => {
    const people = [NEWCOMER, ...COMPUTER_COLORS.map((color) => computerPlayer(0, color))]
    expect(withColor(people, 0, 2).map(({ color }) => color)).toEqual([2, 1, 3, 0])
    expect(withColor(people, 0, 5).map(({ color }) => color)).toEqual([5, 2, 3, 0])
    expect(withColor(people, 0, 1)).toEqual(people)
  })
})

describe('a random character', () => {
  it('is never one that is taken', () => {
    const taken = [1, 4, 21]
    const all = Array.from({ length: 500 }, (_, i) => anyCharacter(i / 500, taken))
    expect(new Set(all).size).toBe(CHARACTERS - 3)
    expect(all.some((each) => taken.includes(each))).toBe(false)
    expect(anyCharacter(1, taken)).toBe(20)
  })
})
