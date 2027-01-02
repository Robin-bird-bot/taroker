import { describe, expect, it } from 'vitest'
import { BOT_CHARACTERS } from '../data'
import { castBots, markDoubles, newBot, type Sitter } from './cast'
import { CHARACTERS, computerPlayer, nameOf, NEWCOMER, type Person } from './people'
import { random } from './random'

function luck(seed: number) {
  return () => {
    const [value, next] = random(seed)
    seed = next
    return value
  }
}
const person = (character: number, color = 1): Sitter => ({ person: { ...NEWCOMER, character, color } })
const bot = (level: string, character = 1, color = 2): Sitter => ({ person: computerPlayer(character, color), level })
const cast = (all: Sitter[], seed = 1) => markDoubles(castBots(all, BOT_CHARACTERS, luck(seed)))
const names = (people: Person[]) => people.map(nameOf)

describe('the characters of computer players', () => {
  it('belong to one difficulty each, and the Fool is for the random ones', () => {
    expect(Object.values(BOT_CHARACTERS).flat().sort((a, b) => a - b)).toEqual(Array.from({ length: CHARACTERS }, (_, i) => i))
    expect(BOT_CHARACTERS.random).toEqual([0])
  })
  it('go with the difficulty, nobody is there twice as long as somebody is free, and people stay who they are', () => {
    for (let seed = 0; seed < 300; seed++) {
      const levels = ['easy', 'normal', 'hard']
      const all = [person(seed % CHARACTERS), person((seed * 7) % CHARACTERS), ...Array.from({ length: 5 }, (_, i) => bot(levels[(seed + i * i) % 3], (seed * 3 + i) % CHARACTERS))]
      const people = cast(all, seed)
      expect(people.slice(0, 2)).toEqual(all.slice(0, 2).map(({ person }) => person))
      for (const [i, { level }] of all.entries()) if (level) expect(BOT_CHARACTERS[level]).toContain(people[i].character)
      const bots = people.slice(2).map(({ character }) => character)
      expect(new Set(bots).size).toBe(5)
      expect(people.some(({ isDouble }) => isDouble)).toBe(false)
    }
  })
  it('stay the same when they fit, whoever comes', () => {
    const all = [person(1), bot('normal', 2), bot('hard', 13)]
    expect(cast(all)).toEqual(all.map(({ person }) => person))
    const people = cast([person(13), ...all.slice(1)])
    expect(people[1].character).toBe(2)
    expect(people[2].character).not.toBe(13)
  })
  it('make way for one whose character was picked, wherever they sit', () => {
    for (let seed = 0; seed < 50; seed++) {
      const people = cast([person(3), bot('normal', 12), { ...bot('normal', 12), isChosen: true }, bot('normal', 5)], seed)
      expect([people[2].character, people[3].character]).toEqual([12, 5])
      expect(new Set(people.map(({ character }) => character)).size).toBe(4)
    }
  })
  it('say their colour only when there are two, people included, and a person never does', () => {
    expect(names(cast([person(1), bot('random', 0, 1), bot('hard', 13, 2)]))).toEqual(['Magician', 'Fool', 'Death'])
    expect(names(cast([person(1), bot('random', 0, 1), bot('random', 0, 0)]))).toEqual(['Magician', 'Red Fool', 'Blue Fool'])
    expect(names(cast([person(0, 3), bot('random', 0, 1)]))).toEqual(['Fool', 'Red Fool'])
    // Seven Normal ones and a Magician: one of them has to be somebody who is there already.
    const eight = cast([person(1), ...Array.from({ length: 7 }, (_, i) => bot('normal', 1, i))])
    expect(eight.filter(({ isDouble }) => isDouble).length).toBeGreaterThan(0)
    expect(new Set(names(eight)).size).toBe(8)
  })
  it('say it no longer once the other one has gone', () => {
    const two = cast([person(1), bot('random', 0, 1), bot('random', 0, 0)])
    expect(nameOf(markDoubles(two.slice(0, 2))[1])).toBe('Fool')
  })
  it('anybody of the difficulty can come as a new one', () => {
    const seen = new Set(Array.from({ length: 300 }, (_, seed) => newBot([person(14)], 'easy', 3, BOT_CHARACTERS, luck(seed * 99991)).character))
    expect([...seen].sort((a, b) => a - b)).toEqual([6, 10, 16, 17, 18, 19])
  })
})
