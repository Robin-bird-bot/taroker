import { describe, expect, it } from 'vitest'
import { WAROT_ECONOMY } from '../../data'
import { cardId } from '../../engine/cards'
import { WATCHER, type Seat } from '../../engine/turns'
import { cardsOf, copiesIn, leftFor, seenBy, withDecks, type OwnDeck } from './decks'
import { goodsOf } from './goods'
import { createGame, warot, type WarotAction } from './rules'
import { NORMAL, readSettings } from './settings'
import { checkItemGames, checkItemTournaments } from './itemGames'
import { anyDeck, emptyDeck } from './testing'
import type { Lot, OwnKind, Ware, WarotState } from './state'
import { newLot, openPack, seenByAll } from './wares'

const SETTINGS = withDecks(NORMAL)
const game = (seed: number, ...decks: OwnDeck[]) => createGame(['You', 'Ash'], seed, SETTINGS, decks)
const act = (state: WarotState, action: WarotAction): WarotState => {
  const result = warot.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const idsIn = (own: OwnDeck | undefined, kind: OwnKind) => new Set(own ? copiesIn(own, kind) : [])
const nameIn = (ware: Ware) => ('tarot' in ware ? ware.tarot : 'perk' in ware ? ware.perk.id : 'spell' in ware ? ware.spell : 'item' in ware ? ware.item : null)
/** Both are at an auction, with these lots. */
function auctionOf(seed: number, decks: OwnDeck[], kinds: (OwnKind | 'pack' | 'cards')[]): WarotState {
  let state: WarotState = { ...game(seed, ...decks), round: 1 }
  state = {
    ...state, before: undefined, players: state.players.map((player) => ({ ...player, todo: [{ type: 'auction' }, { type: 'settled' }], goods: { ...goodsOf(player), gems: [10, 10, 10, 50] } })),
    auction: { stage: 'bidding', lots: [], order: [0, 1], turn: 0, laid: 0, worth: null, minimum: 0, settled: [], bidders: [0, 1].map(() => ({ ready: true, out: false, fakes: 0, minimum: 0, sees: [] })) },
  }
  for (const kind of kinds) {
    const [lot, next] = newLot(state, kind)
    state = { ...next, auction: { ...next.auction!, lots: [...next.auction!.lots, { ...lot, minimum: 0 }] } }
  }
  return state
}
const settleFor = (state: WarotState, bids: [Seat, number, number][]): WarotState => {
  let next = state
  for (const [seat, lot, gem] of bids) next = { ...next, auction: { ...next.auction!, turn: seat, laid: 0, lots: next.auction!.lots.map((one, at): Lot => (at === lot ? { ...one, bids: [...one.bids, { by: seat, gem, worth: gem }] } : one)) } }
  return act(act({ ...next, auction: { ...next.auction!, turn: 0 } }, { type: 'pass', seat: 0 }), { type: 'pass', seat: 1 })
}

describe('a deck of your own in Warot', () => {
  it('is the draw pile: its thirty playing cards, every copy of them, and nothing else', () => {
    const [one, two] = [anyDeck(1), anyDeck(2)]
    const state = game(3, one, two)
    for (const [seat, deck] of [one, two].entries()) {
      const { deck: cards } = state.players[seat]
      expect(cards).toHaveLength(30)
      expect(cards.map(({ card }) => cardId(card)).sort()).toEqual(cardsOf(deck).map(cardId).sort())
      expect(new Set(cards.map(({ key }) => key)).size).toBe(30)
    }
  })
  it('the settings about what is in the game say nothing about it, and the others stay', () => {
    const settings = withDecks({ ...NORMAL, deck: 20, joke: 0, tar: 0, perk: 0, spell: 0, field: 0, lots: 5, off: { ...NORMAL.off, tarots: ['sun'], perks: ['strong'], spells: ['arrow'], warItems: ['storm'], packs: ['royals'] } })
    expect(settings).toMatchObject({ decks: true, deck: NORMAL.deck, joke: NORMAL.joke, tar: 1, perk: 1, spell: 1, field: 1, lots: 5, off: { tarots: [], perks: [], spells: [], warItems: [], packs: ['royals'] } })
    // Nobody can switch it on from outside.
    expect(readSettings(settings)).not.toHaveProperty('decks')
  })
  it('the first Tarot comes from it, and the one that was taken is gone', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const deck = anyDeck(seed)
      const state = game(seed, deck, anyDeck(seed + 500))
      const step = state.players[0].todo[0]
      if (step.type !== 'pick') throw new Error('There is no first Tarot')
      const offered = step.options.map((offer) => ('tarot' in offer ? offer.tarot : null))
      expect(offered).toHaveLength(3)
      expect(new Set(offered).size).toBe(3)
      for (const id of offered) expect(idsIn(deck, 'tarot')).toContain(id)
      const after = act(state, { type: 'pick', seat: 0, option: 1 })
      const id = offered[1]!
      expect(after.players[0].own!.tarots[id] ?? 0).toBe(deck.tarots[id]! - 1)
      expect(copiesIn(after.players[0].own!, 'tarot')).toHaveLength(copiesIn(deck, 'tarot').length - 1)
      // Somebody who has a Tarot is not offered another one of it.
      expect(leftFor(after, 0, 'tarot')).not.toContain(id)
    }
  })
  it('War items at the start come from it as well', () => {
    const deck = { ...anyDeck(4), items: { storm: 3, icy: 1 } }
    for (let seed = 1; seed < 20; seed++) {
      const { items } = goodsOf(game(seed, deck, anyDeck(9)).players[0])
      expect(items.length).toBe(NORMAL.wstart)
      for (const id of items) expect(['storm', 'icy']).toContain(id)
      const left = game(seed, deck, anyDeck(9)).players[0].own!.items
      expect((left.storm ?? 0) + (left.icy ?? 0)).toBe(4 - items.length)
    }
  })
})

describe('a lot when everyone has brought a deck', () => {
  it('only has a kind, and everybody sees a card of their own deck in it', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const decks = [anyDeck(seed), anyDeck(seed + 900)]
      const state = auctionOf(seed, decks, ['perk', 'spell', 'item', 'tarot', 'perk', 'spell', 'item'])
      for (const lot of state.auction!.lots) {
        const { ware, theirs } = lot
        if (!('each' in ware)) throw new Error('Everybody sees the same')
        for (const seat of [0, 1]) {
          expect(theirs![seat]).toHaveProperty(ware.each)
          expect([...idsIn(decks[seat], ware.each)]).toContain(nameIn(theirs![seat]!))
        }
      }
      // And never the same twice, as long as there is something else.
      for (const seat of [0, 1]) {
        const names = state.auction!.lots.map((lot) => `${Object.keys(seenBy(lot, seat))[0]} ${nameIn(seenBy(lot, seat))}`)
        expect(new Set(names).size).toBe(names.length)
      }
    }
  })
  it('packs and playing cards are the same for everybody', () => {
    const state = auctionOf(8, [anyDeck(1), anyDeck(2)], ['pack', 'cards'])
    for (const lot of state.auction!.lots) expect([seenBy(lot, 0), lot.theirs]).toEqual([seenBy(lot, 1), undefined])
  })
  it('goes for no less than the cheapest that anybody sees in it', () => {
    const { minimumBids: least } = WAROT_ECONOMY
    const seen = new Set<number>()
    for (let seed = 1; seed < 80; seed++) {
      const [lot] = newLot({ ...auctionOf(seed, [anyDeck(seed), anyDeck(seed + 70)], []), round: 9 }, 'perk')
      const all = lot.theirs!.map((ware) => {
        const { ranks } = (ware as Extract<Ware, { perk: unknown }>).perk
        return ranks.length > 2 ? least.perkForThreeRanks : ranks.length > 1 || ['J', 'Q', 'K'].includes(ranks[0]) ? least.perkForTwoRanksOrFaces : least.perk
      })
      expect(lot.minimum).toBe(Math.min(...all))
      seen.add(lot.minimum)
    }
    expect(seen.size).toBeGreaterThan(1)
  })
  it('the winner gets the card they saw, and it is gone from their deck', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const before = auctionOf(seed, [anyDeck(seed), anyDeck(seed + 300)], ['perk', 'spell', 'item', 'tarot'])
      const after = settleFor(before, [[1, 0, 10], [1, 1, 10], [1, 2, 10], [1, 3, 50]])
      const [perk, spell, item, tarot] = before.auction!.lots.map((lot) => seenBy(lot, 1))
      const { spare, tarots, goods, own } = after.players[1]
      expect(spare).toEqual([(perk as { perk: object }).perk])
      expect(goods!.tomes.map(({ id }) => id)).toEqual(Array((spell as { copies: number }).copies).fill(nameIn(spell)))
      expect(goods!.items.at(-1)).toBe(nameIn(item))
      expect(tarots.map(({ id }) => id)).toEqual([nameIn(tarot)])
      for (const [kind, ware] of [['perk', perk], ['spell', spell], ['item', item], ['tarot', tarot]] as const) {
        const count = (state: WarotState) => copiesIn(state.players[1].own!, kind).filter((id) => id === nameIn(ware)).length
        expect([kind, count(after)]).toEqual([kind, count(before) - 1])
      }
      // Nothing happens to the deck of the other one.
      expect(after.players[0].own).toEqual(before.players[0].own)
      expect(own).not.toEqual(before.players[1].own)
    }
  })
  it('the others only learn its kind', () => {
    const before = auctionOf(5, [anyDeck(5), anyDeck(6)], ['perk', 'spell'])
    const after = settleFor(before, [[1, 0, 10], [1, 1, 10]])
    const lotsFor = (seat: Seat) => warot.viewFor(after, seat).log.filter(({ type }) => type === 'lot')
    expect(lotsFor(1)).toMatchObject(before.auction!.lots.map((lot) => ({ ware: seenBy(lot, 1), winner: 1 })))
    for (const seat of [0, WATCHER]) {
      const seen = seat === WATCHER ? warot.watch!(after).log.filter(({ type }) => type === 'lot') : lotsFor(seat)
      expect(seen).toMatchObject([{ ware: { each: 'perk' }, winner: 1 }, { ware: { each: 'spell' }, winner: 1 }])
      expect(JSON.stringify(seen)).not.toContain('got')
    }
    // In the lot itself everybody goes on seeing only their own card.
    const { lots } = warot.viewFor(after, 0).auction!
    expect(lots.map(({ ware }) => ware)).toEqual(before.auction!.lots.map((lot) => seenBy(lot, 0)))
    expect(JSON.stringify(lots)).not.toContain('theirs')
    expect(warot.watch!(before).auction!.lots.map(({ ware }) => ware)).toEqual([{ each: 'perk' }, { each: 'spell' }])
  })
  it('a tied lot comes back with the same cards in it, and those are not offered meanwhile', () => {
    const before = auctionOf(12, [anyDeck(12), anyDeck(13)], ['tarot', 'perk'])
    const after = settleFor(before, [[0, 0, 10], [1, 0, 10], [0, 1, 10], [1, 1, 10]])
    expect(after.unsold!.map(({ theirs }) => theirs)).toEqual(before.auction!.lots.map(({ theirs }) => theirs))
    const tarot = nameIn(seenBy(after.unsold![0], 0))!
    const perk = nameIn(seenBy(after.unsold![1], 0))!
    expect(leftFor(after, 0, 'tarot')).not.toContain(tarot)
    const count = (list: string[]) => list.filter((id) => id === perk).length
    expect(count(leftFor(after, 0, 'perk'))).toBe(count(copiesIn(after.players[0].own!, 'perk')) - 1)
    // In a tournament somebody may come who was not there. They see a card of theirs.
    const [back] = seenByAll(after, { ...after.unsold![1], theirs: [after.unsold![1].theirs![0], null] })
    expect(back.theirs![0]).toEqual(after.unsold![1].theirs![0])
    expect([...idsIn(anyDeck(13), 'perk')]).toContain(nameIn(back.theirs![1]!))
  })
  it('is any card of its kind once there is none left in a deck', () => {
    const empty = { ...emptyDeck(), cards: anyDeck(1).cards }
    const state = auctionOf(21, [empty, anyDeck(22)], ['tarot', 'perk', 'spell', 'item'])
    for (const lot of state.auction!.lots) expect(seenBy(lot, 0)).toHaveProperty((lot.ware as { each: OwnKind }).each)
    const after = settleFor(state, [[0, 0, 10], [0, 1, 10], [0, 2, 10], [0, 3, 50]])
    expect(after.players[0].own).toEqual({ tarots: {}, perks: {}, spells: {}, items: {} })
    expect(after.players[0].tarots).toHaveLength(1)
  })
})

describe('whole games with decks of their own', () => {
  it('packs still hold anything there is', () => {
    const state = auctionOf(3, [{ ...anyDeck(3), perks: { strong: 4 } }, anyDeck(4)], [])
    const ids = new Set(Array.from({ length: 40 }, (_, i) => openPack({ ...state, seed: i * 7919 }, 0, { pack: 'training', count: 3 })[0]).flat().map((one) => ('perk' in one ? one.perk.id : '')))
    expect(ids.size).toBeGreaterThan(10)
  })
  it('all end, and nobody ever takes more out of a deck than is in it', () => {
    const games = checkItemGames(1, 31, SETTINGS, (i, seat) => anyDeck(i * 31 + seat))
    const own = games.flatMap(({ log }) => log.filter((entry) => entry.type === 'lot' && entry.got))
    expect(own.length).toBeGreaterThan(20)
  }, 120_000)
  it('the same for tournaments, where the Reaper has none', () => checkItemTournaments(5, 1, 7, SETTINGS, (i, seat) => anyDeck(i * 71 + seat)), 120_000)
})
