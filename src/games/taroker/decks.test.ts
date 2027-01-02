import { describe, expect, it } from 'vitest'
import { playBotGame } from './bots'
import { keyOf, lift, realId, turnBack, turnInto } from './cards'
import { cardsOf, ritualsOf, tarotsOf, themesIn, withDecks, type OwnDeck } from './decks'
import { arrangements } from './hands'
import { createGame, taroker } from './rules'
import { scoreHand } from './scoring'
import { STANDARD } from './settings'
import { ritualCopy, ritualOf, tarotOf, withPlayer, type RitualId, type TarokerState } from './state'
import { act, altarStart, anyDeck, cards, choose, missing, playNow, refusal, throughAltar } from './testing'

const DECKS = withDecks(STANDARD)
const begin = (decks: OwnDeck[], seed = 5) => createGame(decks.map((_, i) => `Player ${i + 1}`), seed, DECKS, [], decks)
const DOUBLES: OwnDeck = {
  tarots: { sun: 4, moon: 4, star: 4, 'fiery-chariot': 3, 'plagued-devil': 1, strength: 4, chariot: 4 },
  rituals: Object.fromEntries([61, 62, 68, 79, 80, 81, 85, 86].map((id) => [id, 4])),
  cards: { 'cups-K': 4, 'cups-Q': 4, 'swords-K': 4, 'wands-K': 4, 'pentagrams-K': 4, 'cups-2': 4, 'cups-3': 4, 'swords-5': 4, 'wands-7': 4, joker: 4 },
}
/** Player 0 holds these Rituals at the altar, and can play three of them. */
const holding = (...rituals: RitualId[]): TarokerState => withPlayer({ ...altarStart(2), dealer: 0, turn: 0 }, 0, ({ rituals: old, ritualDeck }) => ({ rituals, ritualDeck: [...old, ...ritualDeck].filter((id) => !rituals.includes(id)) }))
const place = (ritual: RitualId, partner?: RitualId) => ({ type: 'place', seat: 0, ritual, ...(partner !== undefined && { partner }) }) as const

describe('a game in which everyone brings a deck', () => {
  it('begins without the choice of themes: they are the Burdens in the deck', () => {
    const state = begin([DOUBLES, anyDeck(3)])
    expect(state.phase).toBe('rituals')
    expect(themesIn(DOUBLES)).toEqual(['fiery', 'plagued'])
    expect(state.players[0].themes).toEqual(['fiery', 'plagued'])
    expect(themesIn({ ...DOUBLES, tarots: { sun: 21 } })).toEqual([])
  })

  it('deals every player what is in their own deck, and nothing else', () => {
    const state = begin([DOUBLES, anyDeck(3)])
    const [{ hand, draw, tarots, tarotDeck, rituals, ritualDeck }] = state.players
    expect(hand.length + draw.length).toBe(40)
    expect([...tarots, ...tarotDeck].map(tarotOf).sort()).toEqual(tarotsOf(DOUBLES).sort())
    expect([...rituals, ...ritualDeck].map(ritualOf).sort()).toEqual(ritualsOf(DOUBLES).sort())
    expect(missing(state)).toBeNull()
    for (const names of [[...hand, ...draw].map(keyOf), [...tarots, ...tarotDeck], [...rituals, ...ritualDeck]]) expect(new Set<unknown>(names).size).toBe(names.length)
  })

  it('has half of the Jokers red and half of them black', () => {
    expect(cardsOf({ ...DOUBLES, cards: { joker: 4 } })).toEqual([{ joker: 1 }, { joker: 1 }, { joker: 2 }, { joker: 2 }])
    expect(cardsOf({ ...DOUBLES, cards: { joker: 1 } })).toEqual([{ joker: 1 }])
  })

  it('needs a deck from everyone', () => {
    expect(() => createGame(['A', 'B'], 1, DECKS, [], [DOUBLES])).toThrow('Everyone needs a deck')
  })

  it('pays no attention to settings about what is in the decks', () => {
    const settings = withDecks({ ...STANDARD, hands: 5, burdens: 'off', tarots: { sun: 2 }, rituals: false, ritualsOff: [85] })
    expect(settings).toEqual({ ...STANDARD, hands: 5, decks: true })
  })

  it('shows nobody what is in the deck of somebody else', () => {
    const game = begin([DOUBLES, { ...DOUBLES, tarots: { ...DOUBLES.tarots, 'hexed-fool': 1 } }])
    const { deck, ...rest } = taroker.viewFor(game, 0)
    expect(deck).toEqual(DOUBLES)
    expect(JSON.stringify(rest)).not.toContain('hexed')
    expect(JSON.stringify(rest.players)).not.toContain('tarots"')
    expect(rest.players[1].cardsToDraw).toBe(game.players[1].draw.length)
  })

  it('names copies by chance, so that a name does not say how many there are', () => {
    const one: OwnDeck = { ...DOUBLES, rituals: Object.fromEntries(ritualsOf(DOUBLES).map((id) => [id, 1])), cards: Object.fromEntries(Object.keys(DOUBLES.cards).map((id) => [id, 1])) }
    const names = Array.from({ length: 60 }, (_, seed) => begin([one, one], seed + 1).players[0])
    expect(new Set(names.flatMap(({ rituals, ritualDeck }) => [...rituals, ...ritualDeck].filter((id) => ritualOf(id) === 85)))).toEqual(new Set([85, 1085, 2085, 3085]))
    expect(new Set(names.flatMap(({ hand, draw }) => [...hand, ...draw].filter((card) => 'suit' in card && card.suit === 'cups' && card.rank === 'K').map(keyOf)))).toEqual(new Set(['cups-K', 'cups-K#2', 'cups-K#3', 'cups-K#4']))
  })
})

describe('copies of a playing card', () => {
  const second = { ...cards('Kc')[0], nth: 2 }
  it('are different cards that make one hand', () => {
    const pair = [...cards('Kc'), second]
    expect(arrangements(pair).map(({ hand }) => hand)).toEqual(['pair'])
    expect(scoreHand(pair)!.total).toBe(26)
    expect(arrangements([...cards('Kc Kw Ks Kp'), second])).toEqual([])
    expect(arrangements([...cards('Kc 2c 3c 9c'), second]).map(({ hand }) => hand)).toEqual(['flush'])
  })
  it('stay the same copy when they are turned into something else, or face down', () => {
    const turned = turnInto(second, { suit: 'wands', rank: '4' })
    expect(keyOf(turned)).toBe('cups-K#2')
    expect(turnBack(turned)).toEqual(second)
    expect(lift({ joker: 1, veil: 3, from: 1 }, realId(second))).toEqual({ ...second, from: 1 })
  })
})

describe('copies of a Ritual', () => {
  const potion = ritualCopy(85, 2)
  it('add up when both are in play', () => {
    const state = throughAltar(act(act(holding(85, potion), place(85)), place(potion)))
    expect(state.players[0].active.map(({ id }) => id)).toEqual([85, potion])
    const [before] = taroker.viewFor(playNow(throughAltar(holding(85, potion)), 'Kp'), 0).players[0].played
    const [after] = taroker.viewFor(playNow(state, 'Kp'), 0).players[0].played
    expect([before.total, after.total]).toEqual([13, 19])
  })
  it('each ask for themselves', () => {
    const [first, other] = [80, ritualCopy(80, 3)]
    let state = throughAltar(act(act(holding(first, other), place(first)), place(other)))
    state = choose(state, 'A', '2', '3', '4')
    expect(state.pending).toMatchObject({ type: 'pick', ritual: other })
    state = choose(state, 'J', 'Q', 'K', '10')
    expect(state.players[0].active.map(({ id, ranks }) => [id, ranks?.length, ranks?.includes('A')])).toEqual([[first, 4, true], [other, 4, false]])
  })
  it('cannot be played beside each other when the second would change nothing', () => {
    const [first, other] = [63, ritualCopy(63, 2)]
    const state = act(holding(first, other), place(first))
    expect(refusal(state, place(other))).toBe('The same one is at work already.')
    expect(refusal(act(state, { type: 'takeBack', seat: 0, place: 0 }), place(other))).toBeNull()
  })
  it('wrap each Relic in the Linen Wraps that were used for it', () => {
    const wraps = ritualCopy(71, 4)
    const state = throughAltar(act(holding(68, wraps), place(wraps, 68)))
    expect(state.players[0].active).toEqual([{ id: 68, wrapped: wraps }])
  })
})

// Decks by chance, good or bad, with up to four copies of everything. The bots of the real game have better ones.
describe.each([[2, 24], [3, 16], [4, 12]])('%i players with decks of their own', (seats, games) => {
  it(`all ${games} games finish, and no card is lost`, { timeout: 240_000 }, () => {
    for (let seed = 1; seed <= games; seed++) {
      const decks = Array.from({ length: seats }, (_, seat) => anyDeck(seed * 101 + seat * 7))
      const game = playBotGame(seats, seed * 7919, undefined, (state, action) => {
        const wrong = missing(state)
        if (wrong) throw new Error(`Seed ${seed * 7919}: ${wrong} after ${JSON.stringify(action)}`)
      }, undefined, DECKS, decks)
      expect(game.phase).toBe('gameOver')
      expect(game.players.every(({ deck }, seat) => deck === decks[seat])).toBe(true)
    }
  })
})
