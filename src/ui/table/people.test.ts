import { afterEach, describe, expect, it } from 'vitest'
import { BOT_CHARACTERS } from '../../data'
import { nameOf, NEWCOMER, type Person } from '../../engine/people'
import { chooseBot, resetBots } from './bots'
import { awayAt, changePerson, colorOf, COLORS, myPeople, mySeat, parsePeople, personAt, resetComputers, rollComputers, seatComputers, sitAlone, sitDown, withNames, type Guest, type Local } from './people'

afterEach(() => {
  sitDown(null)
  resetComputers()
})
const guest = (name: string, color: number, away: Guest['away'] = null): Guest => ({ ...NEWCOMER, name, color, away })
const charactersOf = (people: { character: number }[]) => people.map(({ character }) => character)
const colorsOf = (people: { color: number }[]) => people.map(({ color }) => color)
/** Everyone is somebody else, and none of the computer players has a name of its own. */
function areNormal(people: Local[]) {
  expect(people.length).toBe(4)
  expect(new Set(charactersOf(people)).size).toBe(4)
  expect(people.slice(1).map(({ name, isChosen }) => [name, isChosen])).toEqual(Array(3).fill(['', false]))
}

describe('the people of this device', () => {
  it.each([null, '{', '[]', '7', '[null, 3]'])('are the red Magician and three random computer players at first, also when what was saved is damaged: %s', (saved) => {
    for (let i = 0; i < 30; i++) {
      const people = parsePeople(saved)
      areNormal(people)
      expect(people[0]).toEqual({ ...NEWCOMER, isChosen: true })
      expect(colorsOf(people)).toEqual([1, 2, 3, 0])
    }
  })
  it('keep who you were before phase 10b, but not the old computer players', () => {
    const [you, ...others] = parsePeople(JSON.stringify([{ name: 'Sam', character: 9, color: 4, inCardColors: true }, { name: 'Ash', character: 13, color: 1 }, { name: 'Vesper', character: 2, color: 2 }, { name: 'Rook', character: 7, color: 3 }]))
    expect(you).toEqual({ name: 'Sam', character: 9, color: 4, inCardColors: true, isChosen: true })
    expect(others.map(({ name }) => name)).toEqual(['', '', ''])
    expect(colorsOf(others)).toEqual([2, 3, 0])
  })
  it('keep the colours you chose for yourself and for them, and Reset takes only theirs away', () => {
    changePerson(0, { wears: 12 })
    changePerson(2, { wears: [95, 112, 128, 127, 6], character: 13 })
    const worn = (people: Local[]) => people.map(({ wears }) => wears)
    const those = [12, undefined, [95, 112, 128, 127, 6], undefined]
    expect(worn(myPeople())).toEqual(those)
    expect(worn(parsePeople(JSON.stringify(myPeople())))).toEqual(those)
    rollComputers()
    expect(worn(myPeople())).toEqual(those)
    resetComputers()
    expect(worn(myPeople())).toEqual([12, undefined, undefined, undefined])
    changePerson(0, { wears: undefined })
    expect(JSON.stringify(myPeople()[0])).not.toContain('wears')
  })
  it('are known as computer players wherever they come from, so that some of them wear two colours', () => {
    const bots = (people: Person[]) => people.map(({ isBot }) => !!isBot)
    expect(bots(parsePeople(null))).toEqual([false, true, true, true])
    // Saved before there were such colours.
    const before = myPeople().map(({ isBot, ...person }) => person)
    expect(bots(parsePeople(JSON.stringify(before)))).toEqual([false, true, true, true])
    seatComputers('warot')
    expect([personAt(0), personAt(1)].map(({ isBot }) => !!isBot)).toEqual([false, true])
  })
  it('swap colours when you take one of theirs', () => {
    changePerson(0, { color: 2, name: 'Wyatt' })
    expect(colorsOf(myPeople())).toEqual([2, 1, 3, 0])
    expect(myPeople()[0].name).toBe('Wyatt')
    changePerson(0, { color: 1, name: '' })
  })
  it('make room when you take one of their characters', () => {
    for (let i = 0; i < 30; i++) {
      const [, two, three, four] = charactersOf(myPeople())
      changePerson(0, { character: three })
      const now = charactersOf(myPeople())
      expect([now[0], now[1], now[3]]).toEqual([three, two, four])
      expect(new Set(now).size).toBe(4)
    }
    changePerson(0, { character: 1 })
  })
  it('stay as you chose them, name and all, while the others change for every game', () => {
    changePerson(2, { character: 12 })
    changePerson(1, { name: 'Bones' })
    const seen = new Set<number>()
    for (let i = 0; i < 60; i++) {
      rollComputers()
      const now = charactersOf(myPeople())
      expect([now[0], now[2], new Set(now).size]).toEqual([1, 12, 4])
      seen.add(now[1])
    }
    // Everybody who is left for a Normal one.
    expect([...seen].sort((a, b) => a - b)).toEqual([2, 5, 7, 8, 11])
    expect(myPeople()[1].name).toBe('Bones')
    resetComputers()
    areNormal(myPeople())
  })
})

describe('the difficulty of a computer player', () => {
  afterEach(() => resetBots('taroker'))
  const levels = (...those: string[]) => those.forEach((level, i) => chooseBot('taroker', i, { level, archetype: 'random' }))
  const fits = (i: number, level: string) => expect(BOT_CHARACTERS[level]).toContain(myPeople()[i].character)
  it('decides who it is, and another one makes somebody else of it at once', () => {
    levels('hard', 'easy', 'normal')
    for (const [i, level] of (['hard', 'easy', 'normal'] as const).entries()) fits(i + 1, level)
    const before = charactersOf(myPeople())
    levels('easy')
    fits(1, 'easy')
    expect(charactersOf(myPeople()).slice(2)).toEqual(before.slice(2))
  })
  it('makes a character that was chosen for it give way, and that is not chosen any more', () => {
    changePerson(1, { character: 12 })
    expect(myPeople()[1]).toMatchObject({ character: 12, isChosen: true })
    levels('hard')
    fits(1, 'hard')
    expect(myPeople()[1].isChosen).toBe(false)
  })
  it('is the Fool if it is random, and with several of them each says its colour, but only those who really play', () => {
    levels('random', 'random', 'random')
    expect(charactersOf(myPeople())).toEqual([1, 0, 0, 0])
    seatComputers('taroker', 2)
    expect([1, 2].map((seat) => nameOf(personAt(seat)))).toEqual(['Yellow Fool', 'Green Fool'])
    seatComputers('taroker', 1)
    expect(nameOf(personAt(1))).toBe('Fool')
  })
  it('survives a reload', () => {
    levels('hard', 'random', 'easy')
    const before = myPeople()
    changePerson(1, { name: 'Bones' })
    expect(charactersOf(parsePeople(JSON.stringify(before))).slice(0, 1)).toEqual([1])
    for (const [i, level] of (['hard', 'random', 'easy'] as const).entries()) expect(BOT_CHARACTERS[level]).toContain(parsePeople(JSON.stringify(before))[i + 1].character)
  })
})

describe('the people at the table', () => {
  const view = { you: 1, players: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }
  it('are your own when you play alone, called after their Tarots', () => {
    seatComputers('taroker')
    expect(withNames({ ...view, you: 0 }).players.map(({ name }) => name)).toEqual(['You', ...myPeople().slice(1, 3).map(nameOf)])
    expect(colorOf(1)).toBe(COLORS[myPeople()[1].color])
    expect(mySeat()).toBe(0)
  })
  it('stay the same until the game is over, whatever is changed meanwhile', () => {
    seatComputers('taroker')
    const before = personAt(1)
    rollComputers()
    rollComputers()
    expect(personAt(1)).toEqual(before)
  })
  it('are somebody new in every game of Warot, in a new colour, and never you', () => {
    const seen = new Set<number>()
    let last = personAt(1)
    for (let i = 0; i < 100; i++) {
      seatComputers('warot')
      const rival = personAt(1)
      expect([rival.character === 1, rival.color === 1, rival.name]).toEqual([false, false, ''])
      if (i > 0) expect([rival.character === last.character, rival.color === last.color]).toEqual([false, false])
      seen.add(rival.character)
      last = rival
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([2, 5, 7, 8, 11, 12])
    // Each game remembers its own.
    seatComputers('taroker')
    expect(personAt(1)).not.toBe(last)
    sitAlone('warot')
    expect(personAt(1)).toEqual(last)
  })
  it('are those of the room when there is one', () => {
    seatComputers('taroker')
    sitDown([guest('Bob', 4), guest('Ann', 5), guest('', 0, 'lost')], 1)
    expect(withNames(view).players.map(({ name }) => name)).toEqual(['Bob', 'You', 'Magician'])
    expect([mySeat(), awayAt(2), awayAt(0), personAt(0).color, colorOf(0)]).toEqual([1, 'lost', null, 4, COLORS[4]])
    sitDown(null)
    expect(nameOf(personAt(1))).toBe(nameOf(myPeople()[1]))
  })
})
