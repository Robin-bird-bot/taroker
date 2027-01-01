import { afterEach, describe, expect, it } from 'vitest'
import { WAROT_PACKS, WAROT_SPELLS, WAROT_WAR_ITEMS, type SpellText } from '../../data'
import { chooseMove, newMemory, watch, type Memory } from './bots'
import { itemText, spellText } from './goods'
import { newTarot } from './picks'
import { createGame, warot, type WarotAction } from './rules'
import { STANDARD } from './settings'
import { withPlayer, type Lot, type Ware, type WarotState } from './state'
import { having, perk, spell, table, tomes, act } from './testing'

/** What the bot in seat 0 does, for some different moods. */
const choices = (state: WarotState, memory: Partial<Memory> = {}, count = 12): WarotAction[] =>
  Array.from({ length: count }, (_, i) => chooseMove(warot.viewFor(state, 0), { ...newMemory(i * 97 + 1), read: state.log.length, ...memory }).action)
const share = (list: WarotAction[], wanted: (item: any) => boolean) => list.filter(wanted).length / list.length
const isCast = (at?: number) => (action: any) => action.type === 'cast' && (at === undefined || action.at?.[0]?.lane === at)

/** Changes something in the data for one test. */
const changed: (() => void)[] = []
function change<T extends object>(thing: T, now: Partial<T>) {
  const before = { ...thing }
  Object.assign(thing, now)
  changed.push(() => void Object.assign(thing, before))
}
function invent(text: Partial<SpellText> & { id: string }) {
  WAROT_SPELLS.push({ name: text.id, element: 'chaos', stars: 1, copies: 3, cost: 'a', aim: 'rival', text: '', art: '', ...text })
  changed.push(() => void WAROT_SPELLS.pop())
}
afterEach(() => changed.splice(0).reverse().forEach((undo) => undo()))

const open = { glowing: true } as const

describe('spells of a bot', () => {
  const duel = (ids: string, mana = { red: 2, blue: 2 }) => tomes(table({ lanes: ['5C', '6W'], hand: ['8S'], mana }, { lanes: ['4S', 'KC'], marks: [open, open] }), ids)

  it('kill what they can kill', () => {
    expect(share(choices(duel('firebolt')), isCast(0))).toBe(1)
    // 4 damage is nothing to a King.
    expect(share(choices(duel('firebolt')), isCast(1))).toBe(0)
  })
  it('go by the numbers in the data: with more damage the King is the better target', () => {
    change(spellText('firebolt'), { damage: 13 })
    expect(share(choices(duel('firebolt')), isCast(1))).toBeGreaterThan(0.9)
  })
  it('are kept when they would do nothing', () => {
    change(spellText('firebolt'), { damage: 0 })
    expect(share(choices(duel('firebolt')), isCast())).toBe(0)
  })
  it('work for one that nobody told the bot about', () => {
    invent({ id: 'comet', damage: 30 })
    expect(share(choices(duel('comet')), isCast())).toBe(1)
    invent({ id: 'drizzle', damage: 0, strength: 0 })
    expect(share(choices(duel('drizzle')), isCast())).toBe(0)
    invent({ id: 'blessing', aim: 'own', strength: 6 })
    for (const action of choices(duel('blessing')).filter(isCast())) expect((action as any).at[0].seat).toBe(0)
  })
  it('remember a card that shrugged one off, and do not know of it before', () => {
    const start = tomes(table({ lanes: ['5C', '9W'], mana: { red: 2 } }, { lanes: ['7S', 'KC'], perks: ['shrug-off 7'] }), 'firebolt firebolt')
    const first = act(start, spell('firebolt', 0))
    const memory = watch({ ...newMemory(1), read: start.log.length }, warot.viewFor(first, 0))
    expect(memory.immune).toEqual([0])
    expect(share(choices(first, memory), isCast(0))).toBe(0)
    // Until the card in that lane is another one.
    const later = watch(memory, { ...warot.viewFor(first, 0), log: [...first.log, { type: 'shuffled', seat: 1 }] })
    expect(later.immune).toEqual([])
  })
})

describe('War items of a bot', () => {
  const arming = (items: string[]): WarotState => {
    const start = having(createGame(['You', 'Ash'], 11, STANDARD), { items }, 0)
    let state = having(start, { items: [] }, 1)
    for (let i = 0; i < 40 && state.phase !== 'arming'; i++) {
      const [seat] = warot.waitingFor(state)
      const { action } = chooseMove(warot.viewFor(state, seat), newMemory(i))
      state = act(state, action)
    }
    return having(state, { items }, 0)
  }
  const armed = (items: string[]) => choices(arming(items), {}, 8).map((action) => (action.type === 'arm' ? action.items : []))

  it('lie on the side where they help, by the numbers in the data', () => {
    change(itemText('storm'), { chance: 1, attack: -6, defense: -6 })
    const bad = armed(['storm']).flatMap((items) => items.map(({ side }) => side))
    expect(bad.every((side) => side === 1)).toBe(true)
    change(itemText('storm'), { attack: 6, defense: 6 })
    const good = armed(['storm']).flatMap((items) => items.map(({ side }) => side))
    expect(good.length).toBeGreaterThan(5)
    expect(good.every((side) => side === 0)).toBe(true)
  })
  it('that stop a Tarot stop one that matters in this round', () => {
    // Temperance is worth a lot in a whole game, but it only works after a round is lost.
    const state = withPlayer(arming(['null']), 1, { tarots: (['temperance', 'lovers', 'high-priestess'] as const).map(newTarot) })
    const picked = choices(state, {}, 8).flatMap((action) => (action.type === 'arm' ? action.items.map(({ tarot }) => tarot) : []))
    expect(picked.length).toBeGreaterThan(4)
    expect(picked.filter((tarot) => tarot === 'lovers').length).toBeGreaterThan(picked.length * 0.7)
  })
  it('are never more than the rules allow, with one Battlefield at most', () => {
    for (const items of armed(['icy', 'storm', 'battle', 'tactics', 'bnumbers', 'necrosis', 'void'])) {
      expect(items.length).toBeLessThanOrEqual(STANDARD.wper)
      expect(items.filter(({ item }) => itemText(item).kind === 'battlefield').length).toBeLessThanOrEqual(1)
    }
  })
})

describe('a bot at an auction', () => {
  /** An auction with these lots, where it is seat 0's turn. */
  function hall(wares: Ware[], goods: { gems?: number[]; items?: string[]; spoils?: string[] }, worth: number | null = null, minimum = 0): WarotState {
    const base = table({ tarots: ['emperor'], deck: ['9S', '9C', '10W', '10P', '4C', 'KS', '7S', '8W', '6C', '3P'] }, { tarots: ['sun'], deck: ['9S', '9C', '10W', '10P', '4C', 'KS', '7S', '8W', '6C', '3P'] })
    const lots = wares.map((ware, i): Lot => ({ key: `lot-${i}`, ware, minimum, bids: [] }))
    const players = base.players.map((player) => ({ ...player, lanes: player.lanes.map(() => null), todo: [{ type: 'auction' as const }, { type: 'settled' as const }] }))
    const state: WarotState = {
      ...base, settings: STANDARD, phase: 'between', players,
      auction: {
        stage: 'bidding', lots, order: [0, 1], turn: 0, laid: 0, worth, minimum: 0, settled: [],
        bidders: [0, 1].map(() => ({ ready: true, out: false, fakes: 0, minimum: 0, sees: [] })),
      },
    }
    return having(having(state, { gems: [25, 50], ...goods }), { gems: [25, 50] }, 1)
  }
  const bids = (state: WarotState) => choices(state, {}, 20).flatMap((action) => (action.type === 'bid' ? [action] : []))

  it('bids on the perk that has a place and cards to work on', () => {
    // Strong is for Swords, and The Emperor has two places for those. Curse has none.
    const lots = bids(hall([{ perk: perk('strong 9 10') }, { perk: perk('curse 4') }], { gems: [50] })).map(({ lot }) => lot)
    expect(lots.length).toBeGreaterThan(15)
    expect(lots.every((lot) => lot === 'lot-0')).toBe(true)
  })
  it('does not bid what cannot reach the minimum', () => {
    expect(bids(hall([{ spell: 'firebolt', copies: 3 }], { gems: [25] }, null, 75))).toEqual([])
  })
  it('stops buying War items at six', () => {
    const ware = { item: 'battle' }
    expect(bids(hall([ware], { items: [] })).length).toBeGreaterThan(15)
    expect(bids(hall([ware], { items: ['storm', 'void', 'holy', 'aroma', 'chaos', 'null'] }))).toEqual([])
  })
  it('lays its lowest gems while all of them are worth the same', () => {
    const gems = bids(hall([{ tarot: 'strength' }], { gems: [100, 25, 75] }, 100)).map(({ gem }) => gem)
    expect(gems.length).toBeGreaterThan(15)
    expect(gems.every((gem) => gem === 25)).toBe(true)
  })
  it('wants cards more when it has few of them', () => {
    const pack = WAROT_PACKS.find(({ id }) => id === 'recruits')!
    const with_ = (count: number) => {
      const state = hall([{ pack: pack.id, count: 4 }], { gems: [25, 25, 50, 75] })
      const deck = Array.from({ length: count }, (_, i) => ({ key: `d${i}`, card: { suit: 'cups' as const, rank: '8' as const } }))
      const players = state.players.map((player, seat) => (seat === 0 ? { ...player, deck } : { ...player, deck: Array.from({ length: 20 }, (_, i) => ({ key: `e${i}`, card: { suit: 'wands' as const, rank: '8' as const } })) }))
      return bids({ ...state, players }).reduce((sum, { gem }) => sum + gem, 0)
    }
    expect(with_(6)).toBeGreaterThan(with_(40))
  })
  it('plays a spoil that helps', () => {
    const state = hall([{ tarot: 'strength' }, { item: 'battle' }], { gems: [25], spoils: ['major'] })
    expect(share(choices(state), (action) => action.type === 'spoil')).toBe(1)
  })
})

describe('the data', () => {
  it('is all a bot needs: it knows what each thing may be worth', () => {
    for (const { botValue } of WAROT_WAR_ITEMS) expect(botValue).toBeGreaterThan(0)
    for (const { botValueEach } of WAROT_PACKS) expect(botValueEach).toBeGreaterThan(0)
  })
})
