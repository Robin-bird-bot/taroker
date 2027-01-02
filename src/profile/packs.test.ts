import { describe, expect, it } from 'vitest'
import { GAMES } from '../data'
import shop from '../data/shop.json'
import { random } from '../engine/random'
import { CARDS, COPIES, idIn, isThemed, KINDS, kindIn, PARTS, startOf, type CardKey, type Kind } from './cards'
import { cardsIn, emptied, filled, isReady, limitsOf, problemIn, readDecks, startDeck, strengthOf, themedIn, whyNot, withCard, worthOf, type Deck, type Has } from './decks'
import { DAY_PACK, burdenOf, drawPack, isEmpty, PACKS, packOf, shelfOf, type Drawn } from './packs'

function luck(seed: number) {
  let now = seed
  return () => {
    const [value, next] = random(now)
    now = next
    return value
  }
}
const rankOf = (key: CardKey) => idIn(key).split('-')[1]
const suitOf = (key: CardKey) => idIn(key).split('-')[0]
const isHigh = (key: CardKey) => 'JQKA'.includes(rankOf(key))
const DAY = 20823
/** What every card in it has to be, and what has to be true of all of them together. */
const FITS: Record<string, [each: (key: CardKey) => boolean, all?: (keys: CardKey[]) => boolean]> = {
  tarot: [(key) => kindIn(key) === 'tarot' && !isThemed(key)],
  burden: [(key) => kindIn(key) === 'tarot' && isThemed(key)],
  bday: [(key) => kindIn(key) === 'tarot' && idIn(key).startsWith(`${burdenOf(DAY)}-`)],
  ritual: [(key) => kindIn(key) === 'ritual'],
  cards: [(key) => kindIn(key) === 'card' && key !== 'card:joker'],
  suit: [(key) => kindIn(key) === 'card' && key !== 'card:joker', (keys) => new Set(keys.map(suitOf)).size === 1],
  royal: [(key) => kindIn(key) === 'card' && key !== 'card:joker' && isHigh(key)],
  quad: [(key) => kindIn(key) === 'card' && key !== 'card:joker', (keys) => new Set(keys.map(rankOf)).size === 1 && new Set(keys.map(suitOf)).size === 4],
  wnum: [(key) => kindIn(key) === 'card' && key !== 'card:joker' && !isHigh(key)],
  chest: [() => true, (keys) => keys.map(kindIn).join() === 'wtarot,perk,spell,item'],
  wtarot: [(key) => kindIn(key) === 'wtarot'],
  perk: [(key) => kindIn(key) === 'perk'],
  spell: [(key) => kindIn(key) === 'spell'],
  item: [(key) => kindIn(key) === 'item'],
}
const fitFor = (id: string) => FITS[id] ?? FITS[id.replace(/2$/, '')] ?? FITS[id.replace(/^w/, '').replace(/2$/, '')]

describe('packs', () => {
  it('are all sold somewhere, and only in the shop of their own game', () => {
    expect(PACKS).toHaveLength(26)
    for (const game of GAMES) for (const pack of shelfOf(game)) expect(pack.games).toContain(game)
    const shelved = new Set(GAMES.flatMap((game) => shelfOf(game).map(({ id }) => id)))
    // The pack of the day is sold on the Daily page instead.
    expect(PACKS.filter(({ id }) => !shelved.has(id)).map(({ id, soldOn }) => [id, soldOn])).toEqual([[DAY_PACK.pack, 'daily']])
    for (const { id } of PACKS) expect(fitFor(id), id).toBeDefined()
  })

  // 100,000 of each: one after the other into the same collection, which begins anew when it is full.
  it.each(PACKS.map((pack) => [pack.id, pack] as const))('100,000 of %s: the right number and kind of cards, and never a fifth copy', (id, pack) => {
    const chance = luck(id.length * 7919 + id.charCodeAt(0))
    const [each, all] = fitFor(id)
    const size = pack.draw ?? pack.keep
    const own = new Map<CardKey, number>()
    const has = (key: CardKey) => own.get(key) ?? startOf(key)
    const wrong: string[] = []
    const check = (isFine: boolean, what: string, drawn: Drawn[]) => void (!isFine && wrong.length < 5 && wrong.push(`${what}: ${JSON.stringify(drawn)}`))
    let [tarots, golden, short, full] = [0, 0, 0, 0]
    for (let i = 0; i < 100_000; i++) {
      const drawn = drawPack(pack, has, DAY, chance)
      const keys = drawn.map(({ card }) => card)
      if (drawn.length === 0) {
        check(isEmpty(pack, has, DAY), 'nothing, although there was something left', drawn)
        full++
        own.clear()
        continue
      }
      // Of a chest, a kind is missing as long as there is nothing left of it.
      const isOut = id === 'chest' && (['wtarot', 'perk', 'spell', 'item'] as const).every((kind) => keys.some((key) => kindIn(key) === kind) || CARDS[kind].every((key) => has(key) >= COPIES))
      if (drawn.length < size && !isOut) short++
      check(drawn.length <= size, 'too many', drawn)
      check(keys.every(each), 'a wrong kind', drawn)
      if (drawn.length === size && all) check(all(keys), 'not together', drawn)
      for (const { card, golden: isGolden } of drawn) {
        own.set(card, has(card) + 1)
        check(has(card) <= COPIES, 'a fifth copy', drawn)
        const isTarot = kindIn(card) === 'tarot' || kindIn(card) === 'wtarot'
        if (isTarot) tarots++
        if (isGolden) golden++
        check(!isGolden || isTarot, 'golden, but no Tarot', drawn)
      }
    }
    expect(wrong).toEqual([])
    // A collection that is nearly full gives what is left, and a full one nothing. Both happen now and then, and not often.
    expect(full).toBeGreaterThan(0)
    expect(short).toBeLessThanOrEqual(full * 5)
    if (tarots > 0) expect(golden / tarots).toBeCloseTo(shop.goldenChance, 2)
  }, 60_000)

  it('the day’s Burden goes round', () => {
    expect([0, 1, 2, 3, 4, 5].map((more) => burdenOf(DAY - (DAY % 5) + more))).toEqual([...shop.burdenOrder, shop.burdenOrder[0]])
  })
  it('a full collection leaves nothing to buy', () => {
    for (const pack of PACKS) {
      expect(isEmpty(pack, () => COPIES, DAY)).toBe(true)
      expect(isEmpty(pack, startOf, DAY)).toBe(false)
    }
  })
  it('luck reaches every card', () => {
    const chance = luck(5)
    const seen = new Set<CardKey>()
    for (const { id } of PACKS) for (let i = 0; i < 1500; i++) for (const { card } of drawPack(packOf(id)!, startOf, DAY + i, chance)) seen.add(card)
    expect(KINDS.flatMap((kind) => CARDS[kind]).filter((key) => !seen.has(key))).toEqual(['card:joker'])
  })
})

describe('decks', () => {
  const plenty = () => COPIES
  const change = (deck: Deck, cards: Deck['cards']): Deck => ({ ...deck, cards: { ...deck.cards, ...cards } })
  const only = (deck: Deck, kind: Kind, cards: [CardKey, number][]): Deck => ({ ...deck, cards: { ...Object.fromEntries(Object.entries(deck.cards).filter(([key]) => kindIn(key) !== kind)), ...Object.fromEntries(cards) } })
  const regular = CARDS.tarot.filter((key) => !isThemed(key))
  const themed = CARDS.tarot.filter(isThemed)
  const ones = (keys: readonly CardKey[]) => keys.map((key): [CardKey, number] => [key, 1])

  it.each(GAMES)('%s: the first deck is ready with what everybody has', (game) => {
    expect(PARTS[game].map((kind) => problemIn(game, startDeck(game), kind, startOf))).toEqual(PARTS[game].map(() => null))
  })
  it('Taroker: 21 to 42 Tarots, 30 Rituals or more, 40 to 60 playing cards', () => {
    const deck = startDeck('taroker')
    const tarots = (keys: [CardKey, number][]) => problemIn('taroker', only(deck, 'tarot', keys), 'tarot', plenty)
    expect(tarots(ones(regular.slice(0, 21)))).toBeNull()
    expect(tarots(ones(regular.slice(0, 20)))).toEqual({ why: 'few', count: 1 })
    expect(tarots(regular.slice(0, 21).map((key) => [key, 2]))).toBeNull()
    expect(tarots([...regular.slice(0, 21).map((key): [CardKey, number] => [key, 2]), [regular[21], 1]])).toEqual({ why: 'many', count: 1 })
    expect(problemIn('taroker', only(deck, 'ritual', ones(CARDS.ritual.slice(0, 30))), 'ritual', plenty)).toBeNull()
    expect(problemIn('taroker', only(deck, 'ritual', ones(CARDS.ritual.slice(0, 29))), 'ritual', plenty)).toEqual({ why: 'few', count: 1 })
    const cards = (count: number) => problemIn('taroker', only(deck, 'card', CARDS.card.slice(0, 20).map((key, i) => [key, Math.floor(count / 20) + (i < count % 20 ? 1 : 0)])), 'card', plenty)
    expect([39, 40, 60, 61].map((count) => cards(count)?.why ?? 'ready')).toEqual(['few', 'ready', 'ready', 'many'])
  })
  it('Taroker: each Burden Tarot needs two regular ones', () => {
    const deck = startDeck('taroker')
    const tarots = (plain: number, burden: number) => problemIn('taroker', only(deck, 'tarot', [...ones(regular.slice(0, plain)), ...ones(themed.slice(0, burden))]), 'tarot', plenty)
    expect(tarots(14, 7)).toBeNull()
    expect(tarots(13, 8)).toEqual({ why: 'regular', count: 3 })
    expect(themedIn(only(deck, 'tarot', ones(themed.slice(0, 3))))).toBe(3)
  })
  it('Warot: exactly 30 playing cards with a strength of 230 at most', () => {
    const deck = only(startDeck('warot'), 'card', [...ones(['card:cups-K', 'card:swords-K', 'card:wands-K', 'card:pentagrams-K', 'card:cups-Q', 'card:swords-Q', 'card:wands-Q', 'card:pentagrams-Q']), ['card:cups-7', 4], ['card:swords-7', 4], ['card:wands-7', 4], ['card:cups-5', 4], ['card:swords-5', 2], ['card:joker', 2], ['card:cups-A', 2]])
    expect(strengthOf(deck)).toBe(4 * 13 + 4 * 12 + 12 * 7 + 6 * 5 + 2 * 5 + 2 * 8)
    expect(strengthOf(deck)).toBe(240)
    expect(problemIn('warot', deck, 'card', plenty)).toEqual({ why: 'strength', count: 10 })
    const at = (strength: number) => change(deck, { 'card:cups-Q': undefined, 'card:cups-2': 1, ...(strength === 231 ? { 'card:swords-5': 3, 'card:cups-5': 3, 'card:cups-7': 4 } : { 'card:swords-5': 2, 'card:swords-4': 1, 'card:cups-5': 3 }) })
    expect([230, 231].map((strength) => [strengthOf(at(strength)), problemIn('warot', at(strength), 'card', plenty)?.why ?? 'ready'])).toEqual([[229, 'ready'], [230, 'ready']])
    const over = change(at(231), { 'card:cups-5': 2, 'card:cups-6': 1 })
    expect([strengthOf(over), problemIn('warot', over, 'card', plenty)]).toEqual([231, { why: 'strength', count: 1 }])
    expect(problemIn('warot', change(over, { 'card:cups-6': undefined }), 'card', plenty)).toEqual({ why: 'few', count: 1 })
    expect(problemIn('warot', change(at(230), { 'card:cups-3': 1 }), 'card', plenty)).toEqual({ why: 'many', count: 1 })
  })
  it('counts the strength of a card the way the notes say', () => {
    expect((['card:cups-A', 'card:cups-K', 'card:cups-Q', 'card:cups-J', 'card:joker', 'card:cups-10', 'card:cups-2'] as CardKey[]).map(worthOf)).toEqual([8, 13, 12, 11, 5, 10, 2])
  })
  it('Warot: 11 Tarots, 30 perks, 12 spells and 12 War items at least', () => {
    expect((['wtarot', 'perk', 'spell', 'item'] as const).map((kind) => limitsOf('warot', kind).min)).toEqual([11, 30, 12, 12])
    for (const kind of ['wtarot', 'perk', 'spell', 'item'] as const) {
      const { min } = limitsOf('warot', kind)
      const some = (count: number) => problemIn('warot', only(startDeck('warot'), kind, ones(CARDS[kind].slice(0, count))), kind, plenty)
      expect([some(min), some(min - 1)]).toEqual([null, { why: 'few', count: 1 }])
    }
  })
  it('says why a card does not go in, just before a limit and at it', () => {
    const no = (game: 'taroker' | 'warot', deck: Deck, key: CardKey, has: Has = plenty) => whyNot(game, deck, key, has)
    const taroker = startDeck('taroker')
    const warot = startDeck('warot')
    // Who has none of a card is sent to the shop, and who has used up their own is told how many they have.
    expect(no('taroker', taroker, themed[0], startOf)).toBe('shop')
    expect(no('taroker', taroker, 'tarot:sun', startOf)).toBe('owned')
    expect(no('taroker', change(taroker, { 'tarot:sun': 3 }), 'tarot:sun')).toBeNull()
    expect(no('taroker', change(taroker, { 'tarot:sun': 4 }), 'tarot:sun')).toBe('four')
    // A Burden Tarot needs two regular ones of its own: with fourteen there is room for seven.
    const burdens = (count: number) => only(taroker, 'tarot', [...ones(regular.slice(0, 14)), ...ones(themed.slice(0, count))])
    expect([6, 7].map((count) => no('taroker', burdens(count), themed[9]))).toEqual([null, 'regular'])
    expect(no('taroker', burdens(7), regular[20])).toBeNull()
    const tarots = (count: number) => only(taroker, 'tarot', [...regular.slice(0, 20).map((key): [CardKey, number] => [key, 2]), ...ones(regular.slice(20, 20 + count - 40))])
    expect([41, 42].map((count) => no('taroker', tarots(count), 'tarot:fool'))).toEqual([null, 'full'])
    // Strength stops at 230, and thirty cards are thirty.
    const thirty = (cards: [CardKey, number][]) => only(warot, 'card', cards)
    const strong = thirty([['card:cups-K', 4], ['card:swords-K', 4], ['card:wands-K', 4], ['card:pentagrams-K', 4], ['card:cups-4', 3]])
    expect(strengthOf(strong)).toBe(220)
    expect((['card:wands-10', 'card:wands-J'] as CardKey[]).map((key) => no('warot', strong, key))).toEqual([null, 'strength'])
    const weak = (last: number) => thirty([['card:cups-2', 4], ['card:swords-2', 4], ['card:wands-2', 4], ['card:pentagrams-2', 4], ['card:cups-3', 4], ['card:swords-3', 4], ['card:wands-3', 4], ['card:pentagrams-3', last]])
    expect([1, 2].map((last) => no('warot', weak(last), 'card:cups-4'))).toEqual([null, 'full'])
  })
  it('a card goes in and out, and a part can be emptied', () => {
    const deck: Deck = { name: 'Mine', cards: { 'tarot:sun': 1, 'ritual:58': 2 } }
    expect(withCard(deck, 'tarot:sun', 1).cards).toEqual({ 'tarot:sun': 2, 'ritual:58': 2 })
    expect(withCard(deck, 'tarot:sun', -1).cards).toEqual({ 'ritual:58': 2 })
    expect(withCard(deck, 'tarot:moon', -1).cards).toEqual(deck.cards)
    expect(emptied(deck, 'ritual')).toEqual({ name: 'Mine', cards: { 'tarot:sun': 1 } })
    expect(deck.cards).toEqual({ 'tarot:sun': 1, 'ritual:58': 2 })
  })
  it('never more copies than somebody has', () => {
    const deck = change(startDeck('taroker'), { [CARDS.ritual[0]]: 3 })
    expect(problemIn('taroker', deck, 'ritual', startOf)).toEqual({ why: 'missing', count: 2, card: CARDS.ritual[0] })
    expect(problemIn('taroker', deck, 'ritual', (key) => (key === CARDS.ritual[0] ? 3 : 1))).toBeNull()
  })
  it.each(GAMES)('%s: Fill makes any part ready, whatever is in it', (game) => {
    const chance = luck(3)
    for (let i = 0; i < 60; i++) {
      const messy: Deck = { name: '', cards: Object.fromEntries(PARTS[game].flatMap((kind) => CARDS[kind].filter(() => chance() < i / 60).map((key) => [key, 1 + Math.floor(chance() * 4)]))) }
      const has = i % 2 ? plenty : startOf
      const deck = PARTS[game].reduce((now, kind) => (problemIn(game, now, kind, has)?.why === 'regular' ? now : filled(game, now, kind, has, chance)), messy)
      for (const kind of PARTS[game]) expect([null, 'regular', 'many']).toContain(problemIn(game, deck, kind, has)?.why ?? null)
      if (i === 0) expect(isReady(game, deck, has)).toBe(true)
    }
  })
  it('a deck from a device has nothing in it that is no card', () => {
    const box = readDecks('warot', { at: 7, decks: [{ name: '  My   deck that has a very long name ', cards: { 'perk:lamb': 2, 'ritual:1': 1, 'spell:none': 1, 'card:cups-A': 9, 'card:cups-K': 4 } }, 3] })
    expect(box).toEqual({ at: 0, decks: [{ name: 'My deck that has a very', cards: { 'perk:lamb': 2, 'card:cups-K': 4 } }] })
    expect(readDecks('warot', { decks: [] })).toBeNull()
    expect(cardsIn(box!.decks[0], 'card')).toEqual([['card:cups-K', 4]])
  })
})
