import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GAMES, TAROTS } from '../../data'
import lines from '../../data/shopkeeper-lines.json'
import { random } from '../../engine/random'
import { PACKS, shelfOf } from '../../profile/packs'
import { nextPose, sheetOf } from './keepers'
import { keeperOf, lineFor, type Keeper, type Occasion } from './lines'
import { openingKind } from './openingSky'
import { packLook, pictureNow, picturesOf } from './packLooks'
import { KEEPER, placesIn } from './places'

const KEEPERS = ['righty', 'lefty', 'oracle'] satisfies Keeper[]
const OCCASIONS = ['enter', 'bought', 'boughtSpecial', 'clicked', 'tooExpensive', 'hasItAlready'] satisfies Occasion[]
function luck(seed: number) {
  let now = seed
  return () => {
    const [value, next] = random(now)
    now = next
    return value
  }
}

describe('what they say', () => {
  it('has something for every occasion, with every gap filled in', () => {
    const chance = luck(3)
    for (const keeper of KEEPERS) {
      for (const occasion of OCCASIONS) {
        for (let i = 0; i < 60; i++) {
          const line = lineFor(keeper, occasion, 'Robin', chance)
          expect(line, `${keeper} ${occasion}`).toMatch(/\S/)
          expect(line).not.toMatch(/[{}]/)
        }
      }
    }
  })
  it('never says the same twice in a row, and most of a list before one comes again', () => {
    const chance = luck(8)
    for (const keeper of KEEPERS) {
      const own = lines[keeper].enter.filter((line) => !line.includes('{'))
      const all = lines[keeper].enter.length
      const said = Array.from({ length: 400 }, () => lineFor(keeper, 'enter', 'Robin', chance))
      for (const line of own) {
        const at = said.flatMap((each, i) => (each === line ? [i] : []))
        expect(at.length, line).toBeGreaterThan(0)
        for (const [i, place] of at.entries()) if (i > 0) expect(place - at[i - 1], line).toBeGreaterThan(Math.floor(all * 0.6))
      }
    }
  })
  it('names a Tarot with a small "the", and calls people by their name', () => {
    const chance = luck(5)
    const names = TAROTS.taroker.map(({ name }) => name.replace(/^The /, 'the '))
    const withCharacter = KEEPERS.flatMap((keeper) => OCCASIONS.map((occasion) => [keeper, occasion] as const)).filter(([keeper, occasion]) => ((lines[keeper] as Record<string, string[]>)[occasion] ?? []).some((line) => line.includes('{character}')))
    expect(withCharacter.length).toBeGreaterThan(0)
    for (const [keeper, occasion] of withCharacter) {
      const said = Array.from({ length: 80 }, () => lineFor(keeper, occasion, 'Robin', chance))
      expect(said.some((line) => names.some((name) => line.includes(name)))).toBe(true)
      expect(said.join(' ')).not.toMatch(/\S The (Fool|Sun|Moon|World|Star|Tower|Devil)/)
    }
  })
  it('the Oracle has the packs of both games, and each game somebody of its own for the rest', () => {
    expect(GAMES.map((game) => keeperOf(game, 'packs'))).toEqual(['oracle', 'oracle'])
    expect([keeperOf('warot', 'daily'), keeperOf('warot', 'unlocks'), keeperOf('taroker', 'daily'), keeperOf('taroker', 'unlocks')]).toEqual(['righty', 'righty', 'lefty', 'lefty'])
  })
})

describe('what it looks like', () => {
  it('has a picture for every pose, and never the same pose twice in a row', () => {
    for (const keeper of ['righty', 'lefty'] as const) {
      let pose = ''
      for (let i = 0; i < 60; i++) {
        const next = nextPose(keeper, pose)
        expect(next).not.toBe(pose)
        for (const game of GAMES) expect(existsSync(`public/${sheetOf(keeper, next, game)}`), sheetOf(keeper, next, game)).toBe(true)
        pose = next
      }
    }
    for (const game of GAMES) for (const end of ['.png', '-g.png']) expect(existsSync(`public/${sheetOf('oracle', '', game).replace('.png', end)}`)).toBe(true)
  })
  it('every pack has a wrapper, a name and a text, on every day', () => {
    for (const pack of PACKS) {
      for (let day = 20820; day < 20825; day++) {
        const { name, text, color, wrapper } = packLook(pack, day)
        expect(existsSync(`public/art/shop/packs/${wrapper}.png`), wrapper).toBe(true)
        expect(picturesOf(wrapper)).toBeGreaterThan(0)
        expect(`${name}${text}`).not.toMatch(/[{}]/)
        expect(color).toMatch(/^#[0-9a-f]{6}$/)
        if (!pack.soldOut) expect(openingKind(wrapper)).toBeTruthy()
      }
    }
    const pack = PACKS.find(({ id }) => id === 'bday')!
    expect(new Set([0, 1, 2, 3, 4].map((day) => packLook(pack, 20820 + day).name)).size).toBe(5)
    // What it says about tomorrow is true.
    for (let day = 20820; day < 20830; day++) expect(packLook(pack, day).text).toContain(packLook(pack, day + 1).name.replace(' Pack', ''))
  })
  it('packs with several pictures show all of them, one after the other', () => {
    for (const pack of GAMES.flatMap(shelfOf)) {
      const { wrapper } = packLook(pack, 20820)
      const seen = new Set<number>()
      for (let i = 0, now = 5000; i < picturesOf(wrapper); i++) {
        const { picture, left } = pictureNow(wrapper, now)
        seen.add(picture)
        now += left + 1
      }
      expect(seen.size).toBe(picturesOf(wrapper))
    }
  })
  it('whoever sells fits between the signs and the counter on every screen, in whole pixels', () => {
    for (const [width, height, shape, u, density] of [[1440, 900, 'computer', 9, 1], [1920, 1080, 'computer', 10.8, 2], [844, 390, 'sideways', 3.9, 3], [667, 331, 'sideways', 3.3, 2], [390, 720, 'upright', 3.9, 3], [375, 640, 'upright', 3.7, 2]] as const) {
      const { pixel, counter, keeper, deep } = placesIn(width, height, shape, u, density)
      expect(Number.isInteger(Math.round(pixel * density * 1000) / 1000)).toBe(true)
      expect(counter - (KEEPER.edge - 3) * pixel).toBeGreaterThanOrEqual(0)
      expect(keeper - 81 * pixel).toBeGreaterThanOrEqual(-1)
      expect(counter + deep).toBeLessThan(height)
    }
  })
})
