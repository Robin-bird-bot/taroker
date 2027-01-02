import { describe, expect, it } from 'vitest'
import SKINS from '../../data/skins.json'
import { CHARACTERS, COLOR_NAMES, computerPlayer, NEWCOMER, PLACES, readPerson, REAPER, SCHEMES, SLOTS, type Person } from '../../engine/people'
import { colorName, colorsOf, fromHsv, mainColorOf, nearestColor, ownColors, PALETTE, paints, wornBy, SCHEME_NAMES, SHADES, shadeOf, slotsOf, squareColors, tailor, toHsv } from './looks'
import { fill, SQUARE, STRIP } from './painted'
import { COLORS } from './people'
import { cut, readPng } from './png.testing'

const CAST = Array.from({ length: CHARACTERS }, (_, character) => character)
const PLAYERS = COLORS.slice(0, COLOR_NAMES.length)
const [numbers, table, squares] = ['skins', 'table-sheet', 'square-sheet'].map((name) => readPng(`public/art/portraits/${name}.png`))
const someone = (change: Partial<Person> = {}): Person => ({ ...NEWCOMER, ...change })
/** The numbers of a character's picture, as the game reads them. */
const numbersOf = (character: number, top: number, wide: number, tall: number) => {
  const piece = cut(numbers, character * STRIP.wide, top, wide, tall)
  return Array.from({ length: wide * tall }, (_, i) => piece[i * 4] / 10)
}

/** How many points of two pictures are not the same. */
const differing = (one: ArrayLike<number>, two: ArrayLike<number>) => {
  expect(one.length).toBe(two.length)
  let count = 0
  for (let i = 0; i < one.length; i += 4) if ([0, 1, 2, 3].some((part) => one[i + part] !== two[i + part])) count++
  return count
}

describe('the colours of a portrait', () => {
  it('are five for everybody, but four for Judgement, and there are as many schemes and places as the rooms let through', () => {
    expect(CAST.filter((character) => slotsOf(character) !== SLOTS)).toEqual([20])
    expect(slotsOf(20)).toBe(4)
    expect(SCHEME_NAMES).toHaveLength(SCHEMES)
    const all = PALETTE.flatMap(([, shades]) => shades)
    expect([PALETTE.length, new Set(PALETTE.map(([, shades]) => shades.length)), new Set(all).size]).toEqual([20, new Set([9]), 180])
    expect(all.length + SKINS.who[0].k.length).toBe(PLACES)
    for (const [, colors] of SKINS.sets) for (const color of colors) expect(all).toContain(color)
  })
  it.each(CAST)('painting the colours of the card gives exactly the old picture: character %i', (character) => {
    const colors = paints(character, SKINS.who[character].s)
    const strip = fill(numbersOf(character, 0, STRIP.wide, STRIP.tall), colors)
    expect(differing(strip, cut(table, character * STRIP.wide, 0, STRIP.wide, STRIP.tall))).toBe(0)
    const square = fill(numbersOf(character, STRIP.tall, SQUARE, SQUARE), colors)
    expect(differing(square, cut(squares, character * SQUARE, 0, SQUARE, SQUARE))).toBe(0)
  })
  it('every number in the picture has a colour, and is a whole one', () => {
    for (const character of CAST) {
      const used = new Set([...numbersOf(character, 0, STRIP.wide, STRIP.tall), ...numbersOf(character, STRIP.tall, SQUARE, SQUARE)])
      for (const number of used) expect(number === 0 || number === 25 || (Number.isInteger(number) && number <= SKINS.who[character].m.length), `${character}: ${number}`).toBe(true)
    }
  })
  it('a shadow stays as much darker as it was, and never disappears', () => {
    expect(shadeOf('#fc7818', '#fc7818', '#ffb050')).toEqual([255, 176, 80])
    const light = ([r, g, b]: readonly number[]) => r + g + b
    expect(light(shadeOf('#1d74ba', '#fc7818', '#8a3000'))).toBeLessThan(light([0x1d, 0x74, 0xba]))
    // Under black there is nothing darker, so it is lighter.
    expect(light(shadeOf('#010101', '#fc7818', '#8a3000'))).toBeGreaterThan(30)
  })
})

describe('what somebody wears', () => {
  it('is one of the looks that are drawn as long as they have not chosen anything, and also in a profile from before', () => {
    const before = readPerson({ name: 'Sam', character: 9, color: 4, inCardColors: true })
    for (const character of CAST) for (let color = 0; color < 6; color++) expect(ownColors(someone({ character, color }))).toBeNull()
    expect(ownColors(before)).toBeNull()
    expect(colorsOf(before)).toEqual(SKINS.who[9].k[0])
    expect(ownColors({ ...REAPER, wears: 3 })).toBeNull()
    // Teal and pink are painted, but at the table they too can have the colours of their card.
    for (const character of CAST) for (const color of [6, 7]) {
      expect(ownColors(someone({ character, color }))!.slice(0, slotsOf(character))).toEqual(SKINS.who[character].k[color + 1])
      expect(ownColors(someone({ character, color, inCardColors: true }))).toBeNull()
      // The square picture has the player's colour all the same.
      expect(squareColors(someone({ character, color, inCardColors: true }))).toEqual(ownColors(someone({ character, color })))
    }
  })
  it('a scheme is cut to every character: the largest part in the main colour, dark parts dark and pale ones pale', () => {
    for (let scheme = 0; scheme < SCHEMES; scheme++) {
      const [main, , , pale, dark] = SKINS.sets[scheme][1] as string[]
      for (const character of CAST) {
        const colors = tailor(scheme, character)
        const parts = SKINS.who[character].r
        expect(colors).toHaveLength(SLOTS)
        expect(colors.every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(true)
        expect(colors[0]).toBe(parts[0] === 'B' ? dark : main)
        if (parts.includes('P')) expect(colors).toContain(pale)
        if (parts.includes('B')) expect(colors[parts.indexOf('B')]).toBe(dark)
      }
    }
    // As in design/phase-10f/schemes-computer.jpg: the Magician in Galaxy.
    expect(ownColors(someone({ wears: SCHEME_NAMES.indexOf('Galaxy') }))).toEqual(tailor(12, 1))
  })
  it('changing one part leaves the others exactly as they were, whatever they wore before', () => {
    const wearing = [{}, { inCardColors: true }, { color: 4 }, { wears: 5 }, { wears: 12, color: 0 }, { isBot: true as const, color: 2 }]
    for (const character of CAST) {
      for (const before of wearing) {
        const person = someone({ character, ...before })
        const colors = colorsOf(person)
        for (let slot = 0; slot < slotsOf(character); slot++) {
          const now = ownColors({ ...person, wears: wornBy(person).with(slot, 95) })!
          expect(now[slot]).toBe('#1d74ba')
          now.forEach((color, i) => i !== slot && expect(color).toBe(colors[i]))
          expect(readPerson({ ...person, wears: wornBy(person) }).wears).toEqual(wornBy(person))
        }
      }
    }
  })
  it('the nearest player colour comes along', () => {
    expect(PLAYERS.map((color) => nearestColor(color, PLAYERS))).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(['#010101', '#ffffff', '#686868'].map((color) => nearestColor(color, PLAYERS))).toEqual([5, 5, 5])
    const names = Object.fromEntries(SCHEME_NAMES.map((name, scheme) => [name, COLOR_NAMES[nearestColor(mainColorOf(scheme), PLAYERS)]]))
    expect(names).toMatchObject({ Ocean: 'Blue', Forest: 'Green', Ember: 'Red', Gold: 'Yellow', Galaxy: 'Purple', Blood: 'Red' })
  })
})

describe('choosing a colour', () => {
  it('every colour of the palette has a name of its own, in rows from light to dark', () => {
    const shades = SHADES.flatMap(([, row]) => row)
    expect(SHADES.map(([hue, row]) => [hue, row.length])).toEqual(PALETTE.map(([hue]) => [hue, 9]))
    expect(new Set(shades.map(({ name }) => name)).size).toBe(180)
    // Places stay what they were, so that colours chosen before are still the same.
    for (const { place, color, name } of shades) {
      expect(PALETTE.flatMap(([, row]) => row)[place]).toBe(color)
      expect(colorName(color)).toEqual({ name, isNear: false })
    }
    expect(SHADES[19][1].map(({ name }) => name)).toEqual(['White', 'Pearl', 'Silver', 'Ash', 'Stone', 'Iron', 'Graphite', 'Charcoal', 'Black'])
  })
  it('one from the wheel goes by the name that is nearest', () => {
    expect(colorName('#ee2337')).toEqual({ name: 'Scarlet', isNear: true })
    expect(colorName('#000000')).toEqual({ name: 'Black', isNear: true })
  })
  it('the wheel gives back the colour it was set to', () => {
    for (const color of [...PALETTE.flatMap(([, row]) => row), '#000000', '#ffffff', '#808080', '#00ff00', '#123456']) expect(fromHsv(toHsv(color))).toBe(color)
  })
  it('any colour can be worn on one part, and the others stay as they were', () => {
    const person = someone({ character: 7, wears: 12 })
    const before = colorsOf(person)
    const worn = readPerson({ ...person, wears: wornBy(person).with(2, '#123456') })
    expect(ownColors(worn)).toEqual(before.with(2, '#123456'))
  })
})

describe('computer players', () => {
  it('two in five wear a second colour on one part, always the same one', () => {
    let two = 0
    for (const character of CAST) {
      for (let color = 0; color < 8; color++) {
        const bot = computerPlayer(character, color)
        const colors = colorsOf(bot)
        expect(colorsOf(bot)).toEqual(colors)
        const alone = colorsOf(someone({ character, color }))
        expect(colors.filter((each, i) => i < slotsOf(character) && each !== alone[i]).length).toBeLessThanOrEqual(1)
        if (colors.some((each, i) => each !== alone[i])) two++
      }
    }
    expect(two / (CHARACTERS * 8)).toBeCloseTo(0.4, 1)
  })
  it('wear what you chose for them, and the colours of their card when you want that', () => {
    const bot = CAST.map((character) => computerPlayer(character, 2)).find((each) => ownColors(each))!
    expect(ownColors({ ...bot, wears: 3 })).toEqual(tailor(3, bot.character))
    expect(ownColors({ ...bot, inCardColors: true })).toBeNull()
  })
})
