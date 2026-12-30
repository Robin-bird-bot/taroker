import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLOR_NAMES } from '../engine/people'
import { cardId, everyPlayingCard, SUITS } from '../engine/cards'
import { catalogue, nameLettering } from '../ui/cards/catalogue'
import { GAMES, LETTERING_ROWS, LETTERING_WIDTHS, PERKS, TAROTS } from './index'

const file = (path: string) => `public/${path.replace(/^\//, '')}`
/** Reads a PNG's size from its first bytes. */
const pngSize = (path: string) => {
  const bytes = readFileSync(file(path))
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

describe.each(GAMES)('%s tarots', (game) => {
  it('has all 22, in number order', () => {
    expect(TAROTS[game].map((card) => card.number)).toEqual(Array.from({ length: 22 }, (_, i) => i))
  })
  it.each(TAROTS[game].map((card) => [card.name, card] as const))('%s has text, colours and art', (_, card) => {
    expect(card.short.length).toBeGreaterThan(0)
    expect(card.short.length).toBeLessThanOrEqual(70)
    expect(card.full.length).toBeGreaterThan(0)
    for (const color of Object.values(card.colors)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
    // The card shows pictures 100 wide by 150 tall. Any other shape would be stretched.
    expect(pngSize(card.art)).toEqual([800, 1200])
  })
  it('has 1 to 4 perk slots in Warot, each for a real suit or any, and none in Taroker', () => {
    for (const { perkSlots } of TAROTS[game]) {
      expect(perkSlots.length).toBeGreaterThanOrEqual(game === 'warot' ? 1 : 0)
      expect(perkSlots.length).toBeLessThanOrEqual(game === 'warot' ? 4 : 0)
      for (const suit of perkSlots) expect([...SUITS, 'any']).toContain(suit)
    }
  })
})

describe('Warot’s perks', () => {
  it('are 62 different ones: one of every suit for each rank from Ace to 3 and Jack to King, and the rest for 4 to 10', () => {
    expect(new Set(PERKS.map(({ id }) => id)).size).toBe(62)
    // Thaw and Shrug Off wait for spells. With them every suit has 10.
    const wild = SUITS.map((suit) => PERKS.filter((perk) => perk.ranks === '4-10' && perk.suit === suit).length)
    expect(wild).toEqual(SUITS.map((suit) => (suit === 'swords' || suit === 'wands' ? 9 : 10)))
    for (const rank of ['A', '2', '3', 'J', 'Q', 'K']) expect(PERKS.filter(({ ranks }) => ranks === rank).map(({ suit }) => suit).sort()).toEqual([...SUITS].sort())
  })
  it.each(PERKS.map((perk) => [perk.name, perk] as const))('%s has text that fits its card, and numbers it can be made for', (_, perk) => {
    expect(perk.short.length).toBeGreaterThan(0)
    expect(perk.short.length).toBeLessThanOrEqual(70)
    expect(perk.full.length).toBeGreaterThan(0)
    expect(perk.ranks).toMatch(/^(4-10|[A23JQK])$/)
  })
  it('have all their pictures', () => {
    const names = [
      ...SUITS.flatMap((suit) => [`perk-${suit}`, `slot-${suit}`, `slot-${suit}-on`, `suit-${suit}`]),
      ...['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'].map((rank) => `rank-${rank}`),
      ...['perk-back', 'slot-any', 'mana-r', 'mana-b', 'mana-w', 'mana-none', 'shield', 'shield-cracked', 'm-mine', 'm-moon', 'm-eye', 'm-taunt', 'lamb', 'bomb', 'i-atk', 'i-def'],
    ]
    for (const name of names) expect(existsSync(file(`art/warot/${name}.png`)), name).toBe(true)
  })
})

describe('playing cards', () => {
  it('has 52 different cards and 2 Jokers', () => {
    expect(new Set(everyPlayingCard().map(cardId)).size).toBe(54)
  })
  it.each(GAMES)('%s has a picture for every card and both backs', (game) => {
    for (const card of everyPlayingCard()) {
      expect(pngSize(`art/playing/pixel/${game}/${cardId(card)}.png`)).toEqual([800, 1120])
    }
    expect(pngSize(`art/playing/pixel/${game}/back.png`)).toEqual([800, 1120])
    expect(pngSize(`art/playing/pixel/${game}/tarot-back.png`)).toEqual([800, 1320])
    if (game === 'warot') for (const color of COLOR_NAMES) expect(pngSize(`art/playing/pixel/warot/back-${color.toLowerCase()}.png`)).toEqual([800, 1120])
  })
})

describe('Most Wave lettering', () => {
  const used = GAMES.flatMap((game) =>
    (['tarots', 'playing'] as const).flatMap((set) => catalogue(game, set).flatMap((item) => nameLettering(item, game))),
  )
  const pieces = new Set([...used, ...Object.keys(LETTERING_WIDTHS).filter((key) => key !== '_rows')])

  it('has a file for every name, as wide as lettering.json says', () => {
    for (const piece of pieces) {
      const path = file(`art/lettering/${piece}.svg`)
      expect(existsSync(path), path).toBe(true)
      expect(readFileSync(path, 'utf8')).toContain(`viewBox="0 0 ${LETTERING_WIDTHS[piece]} ${LETTERING_ROWS}"`)
    }
  })
})
