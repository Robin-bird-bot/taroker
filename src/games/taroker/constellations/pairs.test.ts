import { describe, expect, it } from 'vitest'
import { CONSTELLATION_IDS, type ConstellationId } from '.'
import { NOTHING_AROUND } from './effect'
import { isJoker } from '../../../engine/cards'
import { shuffle } from '../../../engine/random'
import { keyOf } from '../cards'
import { flushSpan, straightSpan } from '../hands'
import { playAction, taroker } from '../rules'
import { legalHands, readingOf, scoreHand } from '../scoring'
import { newSkies } from '../skies'
import { STANDARD } from '../settings'
import { type Burden, type HeldTarot, type RitualId, type TarokerState } from '../state'
import { act, altarStart, altarWith, burden, cards, choose, hold, missing, playNow, playRituals, throughAltar, totals, withRituals } from '../testing'

/* Constellations together with Rituals, Tarots and Burdens that touch the same thing. */

const ME = 0
const mine = (state: TarokerState) => state.players[ME]
const turns = (state: TarokerState) => [mine(state).handsLeft, mine(state).discardsLeft]
const [PROTECTION, STONEWALL, SHAPESHIFT, EXPANSION, HANDS, TRAITORS, ANTIRANK, SWIFTNESS, RESTRICTION, SIZE, CYCLES, STARS]: RitualId[] = [70, 80, 78, 68, 220, 79, 58, 63, 64, 218, 219, 69]
const under = (sky: ConstellationId, text: string, ...works: { id: RitualId; ranks?: ('7' | 'K')[] }[]) => scoreHand(cards(text), sky, { works })?.total ?? null
const sound = (state: TarokerState) => expect(missing(state)).toBeNull()

describe('Protection and Stonewall', () => {
  it('keep a card at its own value under both bears', () => {
    for (const sky of ['ursa-major-rising', 'ursa-major-ascended'] as const) {
      expect([under(sky, '7p 7c', { id: PROTECTION }), under(sky, '7p 7c', { id: STONEWALL, ranks: ['7'] }), under(sky, '7p 7c', { id: STONEWALL, ranks: ['K'] })]).toEqual([14, 14, sky === 'ursa-major-rising' ? 0 : -10])
    }
    for (const sky of ['ursa-minor-rising', 'ursa-minor-ascended'] as const) {
      expect([under(sky, 'Kp Kc', { id: PROTECTION }), under(sky, 'Kp Kc', { id: STONEWALL, ranks: ['K'] })]).toEqual([26, 26])
    }
  })
  it('do not keep what is worth more from being worth more', () => expect(under('venus', '2p 2c', { id: PROTECTION })).toBe(26))
})

describe('Shapeshift', () => {
  it('makes a Joker that Cancer never changes, and the kind of hand it makes counts for Gemini', () => {
    for (let seed = 1; seed < 20; seed++) {
      const state = playRituals({ ...altarWith([SHAPESHIFT], { sky: 'cancer-ascended' }), seed }, SHAPESHIFT)
      expect(mine(state).hand.filter(isJoker).length).toBeGreaterThan(0)
      sound(state)
    }
    const state = playNow(withRituals([SHAPESHIFT], { sky: 'gemini-rising', hand: 'Kp *' }), 'Kp *')
    expect([mine(state).sky.kind, totals(state, ME)]).toEqual(['pair', [13]])
  })
})

describe('Expansion and Hands', () => {
  it('add to what the Constellation lets everyone hold', () => {
    const size = (sky: ConstellationId, ...laid: RitualId[]) => mine(withRituals(laid, { sky })).hand.length
    expect([size('black-hole', EXPANSION), size('black-hole', EXPANSION, HANDS), size('neptune', HANDS), size('neptune', EXPANSION)]).toEqual([5, 6, 6, 7])
  })
})

describe('Traitors and Antirank under Pluto', () => {
  it('take away the ranks that the cards have now', () => {
    const state = choose(playRituals(altarWith([TRAITORS], { sky: 'pluto' }), TRAITORS), '2', '3', 'K', 'Q')
    const ranks = new Set([...mine(state).hand, ...mine(state).draw].map((card) => (isJoker(card) ? '*' : card.rank)))
    expect([...ranks].sort()).toEqual(['*', '4', '5'])
    expect(mine(state).hand).toHaveLength(7)
    sound(state)
  })
  it('can leave someone with nothing but Jokers, and the round still ends', () => {
    let state = choose(playRituals(altarWith([TRAITORS], { sky: 'pluto', seats: 2 }), TRAITORS), '2', '3', '4', '5')
    expect([...mine(state).hand, ...mine(state).draw].every(isJoker)).toBe(true)
    for (let step = 0; state.phase === 'playing' && step < 40; step++) {
      const { hand } = state.players[state.turn]
      state = act(state, hand.length > 0 ? playAction(state.turn, hand.slice(0, 1)) : { type: 'discard', seat: state.turn, cards: [] })
    }
    expect(state.phase).toBe('roundEnd')
  })
  it('Antirank takes the real ranks away again in the next round', () => {
    const state = choose(playRituals(altarWith([ANTIRANK], { sky: 'pluto' }), ANTIRANK), '2', '9', 'K')
    expect(mine(state).hand.some((card) => !isJoker(card) && card.rank === '2')).toBe(false)
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null, skies: newSkies(['cloudy-sky', 'cloudy-sky']) }, { type: 'nextRound' })
    const all = [...mine(next).hand, ...mine(next).draw]
    expect([all.length, all.some((card) => !isJoker(card) && ['2', '9', 'K'].includes(card.rank))]).toEqual([54 - 12, false])
    sound(next)
  })
})

describe('Swiftness', () => {
  it('has nothing to double under Comet, and doubles five turns under Centaurus', () => {
    expect(turns(withRituals([SWIFTNESS], { sky: 'comet' }))).toEqual([1, 5])
    // Three turns become four hands, and five become eight.
    expect([turns(withRituals([SWIFTNESS])), turns(withRituals([SWIFTNESS], { sky: 'centaurus-rising' }))]).toEqual([[4, 3], [8, 3]])
  })
  it('plays one hand at a time in a race', () => {
    const state = playNow(withRituals([SWIFTNESS], { sky: 'sagittarius-ascended' }), 'Kp Kc')
    expect(state.turn).toBe(1)
  })
})

describe('Restriction, Size and Cycles', () => {
  const spans = (sky: ConstellationId, ...works: RitualId[]) => {
    const reading = readingOf(works.map((id) => ({ id })), false, sky)
    return [straightSpan(reading), flushSpan(reading)].map(({ from, to }) => `${from}-${to}`)
  }
  it('add up with what the Constellation allows', () => {
    expect([spans('hydrus-rising'), spans('hydrus-rising', RESTRICTION, SIZE), spans('hydrus-ascended', RESTRICTION)]).toEqual([['4-8', '5-5'], ['4-8', '4-6'], ['4-13', '4-5']])
    expect([spans('jupiter'), spans('jupiter', RESTRICTION)]).toEqual([['5-13', '5-99'], ['4-13', '4-99']])
  })
  it('take nothing from the short straights of Hydrus, but do from short flushes', () => {
    expect([under('hydrus-rising', '5c 6p 7c 8c', { id: RESTRICTION }), under('hydrus-rising', '5c 6c 7c 9c', { id: RESTRICTION }), under('cloudy-sky', '5c 6p 7c 8c', { id: RESTRICTION })]).toEqual([26, 27 + 5 - 8, 23])
  })
  it('Cycles lets long straights go on past the Ace', () => {
    expect([under('hydrus-rising', 'Qc Kp Ac 2c'), under('hydrus-rising', 'Qc Kp Ac 2c', { id: CYCLES })]).toEqual([null, 38])
    expect(under('hydrus-ascended', 'Jc Qc Kp Ac 2c 3s 4p', { id: CYCLES })).toBe(11 + 12 + 13 + 11 + 2 + 3 + 4)
  })
  it('leave the pairs of Virgo alone', () => expect([under('virgo-ascended', 'Kp Ac', { id: CYCLES }), under('virgo-ascended', 'Kp Kc', { id: SIZE })]).toEqual([96, null]))
})

describe('Crux with the same Tarot four times', () => {
  const four: HeldTarot[] = ['star', 'star#2', 'star#3', 'star#4']
  const with4 = (sky: ConstellationId): TarokerState => {
    const state = { ...altarStart(2, 5, sky), dealer: ME, turn: ME }
    const settings = { ...STANDARD, tarots: { star: 3, moon: -1, sun: -1, fool: -1 } }
    return throughAltar(hold({ ...state, settings, players: state.players.map((player) => ({ ...player, tarots: [], tarotDeck: [], usedTarots: [] })) }, ME, 'Kp Kc 9s 9w', four))
  }
  it('brings back every one of them, each once', () => {
    const played = act(with4('crux-ascended'), playAction(ME, cards('Kp Kc'), undefined, four.slice(0, 3)))
    const state = playNow(played, '2p')
    expect([...mine(state).tarots].sort()).toEqual([...four].sort())
    expect(mine(state).played[0].tarots.map(({ held }) => held)).toHaveLength(3)
    expect(new Set([...mine(state).tarots, ...mine(state).played[0].tarots.map(({ held }) => held)]).size).toBe(7)
    const over = act({ ...act(with4('crux-rising'), playAction(ME, cards('Kp Kc'), undefined, four.slice(0, 3))), phase: 'roundEnd', winners: [ME], todo: [], pending: null }, { type: 'nextRound' })
    expect(mine(over).tarots.filter((held) => held.startsWith('star')).sort()).toEqual([...four].sort())
  })
})

describe('Relic of Stars', () => {
  const swap = (from: ConstellationId, to: ConstellationId, ...laid: RitualId[]) => {
    const others = CONSTELLATION_IDS.filter((id) => id !== from && id !== to).slice(0, 2)
    const state = { ...altarWith([STARS, ...laid], { sky: from }), skies: newSkies([to, ...others]) }
    return choose(playRituals(state, STARS, ...laid), to)
  }
  it.each([
    ['cloudy-sky', 'lyra-rising', 11, [3, 2]],
    ['lyra-rising', 'cloudy-sky', 7, [3, 2]],
    ['cloudy-sky', 'black-hole', 3, [3, 2]],
    ['black-hole', 'cloudy-sky', 7, [3, 2]],
    ['cloudy-sky', 'centaurus-ascended', 7, [5, 0]],
    ['centaurus-ascended', 'cloudy-sky', 7, [3, 2]],
    ['comet', 'mars', 7, [3, 6]],
    ['mars', 'comet', 7, [1, 5]],
    ['jupiter', 'neptune', 5, [3, 2]],
  ] as [ConstellationId, ConstellationId, number, number[]][])('from %s to %s: %i cards, and %j plays and discards', (from, to, size, left) => {
    const state = swap(from, to)
    expect([state.constellation, state.players.map(({ hand }) => hand.length), turns(state)]).toEqual([to, [size, size, size], left])
    sound(state)
  })
  it('turns the deck into the one of Pluto, and back', () => {
    const ranks = (state: TarokerState) => new Set(state.players.flatMap(({ hand, draw }) => [...hand, ...draw]).map((card) => (isJoker(card) ? '*' : card.rank))).size
    const [there, back] = [swap('cloudy-sky', 'pluto'), swap('pluto', 'cloudy-sky')]
    expect([ranks(there), ranks(back)]).toEqual([5, 14])
    ;[there, back].forEach(sound)
  })
  it('rolls the number of Uranus', () => expect([swap('cloudy-sky', 'uranus').roll > 0, swap('uranus', 'cloudy-sky').roll]).toEqual([true, 0]))
  it('stops the other Rituals when Eclipse comes, and they are kept for the next round', () => {
    const state = swap('cloudy-sky', 'eclipse', EXPANSION)
    expect(mine(state).active).toContainEqual(expect.objectContaining({ id: EXPANSION, waits: true }))
    expect(mine(state).hand).toHaveLength(7)
    sound(state)
  })
  it('gives everyone the Tarot of Saturn', () => {
    const before = altarWith([STARS]).players[1].tarots.length
    expect(swap('cloudy-sky', 'saturn').players[1].tarots).toHaveLength(before + 1)
  })
})

describe('Burdens', () => {
  const skies = ['mercury', 'cancer-rising', 'cancer-ascended', 'uranus', 'black-hole', 'pluto', 'aquarius-ascended'] as const
  const ALL: Burden[] = [{ id: 'fiery', stacks: 3 }, { id: 'celestial', stacks: 3 }, { id: 'corrupted', stacks: 3, suit: 'cups' }, { id: 'plagued', stacks: 3 }, { id: 'hexed', stacks: 3 }]
  const each = skies.flatMap((sky) => [[sky, 'all five together', ALL] as const, ...ALL.map((one) => [sky, `only ${one.id}`, [one]] as const)])
  it.each(each)('under %s, %s: nothing is lost, and every total can be explained', (sky, _, burdens) => {
    let state = burden(throughAltar({ ...altarStart(2, 11, sky), dealer: ME, turn: ME }), ME, ...burdens)
    for (let step = 0; state.phase === 'playing' && step < 60; step++) {
      const view = taroker.viewFor(state, state.turn)
      const key = view.hand[0] ? keyOf(view.hand[0]) : view.blind[0]?.key
      state = act(state, key === undefined ? { type: 'discard', seat: state.turn, cards: [] } : { type: 'play', seat: state.turn, cards: [key] })
      sound(state)
      for (const { played } of taroker.viewFor(state, 1).players) for (const { total } of played) expect(total).toBeGreaterThanOrEqual(0)
    }
    expect(state.phase).toBe('roundEnd')
  })
})

describe('finding hands among very many cards', () => {
  const deck = cards('Ac 2c 3c 4c 5c 6c 7c 8c 9c 10c Jc Qc Kc Ap 2p 3p 4p 5p 6p 7p 8p 9p 10p Jp Qp Kp As 2s 3s 4s 5s 6s 7s 8s 9s 10s Js Qs Ks Aw 2w 3w 4w 5w 6w 7w 8w 9w 10w Jw Qw Kw * *')
  const WORKS = [[], [RESTRICTION, SIZE, CYCLES], [PROTECTION], [SHAPESHIFT]]
  const KINDS = [null, 'pair', 'flush', 'straight', 'two-pair'] as const
  it('finds the same best hand as trying every way, under every Constellation', () => {
    const misses: string[] = []
    for (const sky of CONSTELLATION_IDS) {
      for (let seed = 1; seed <= 20; seed++) {
        const hand = shuffle(deck, seed * 7919 + sky.length)[0].slice(0, 10)
        const around = { ...NOTHING_AROUND, roll: 7, wins: 1, highCards: seed % 2 ? [{ rank: 'K' as const, suit: 'cups' as const }] : [], ranks: seed % 3 ? [] : ['7' as const], kind: KINDS[seed % KINDS.length] }
        const setting = { bars: {}, works: WORKS[seed % WORKS.length].map((id) => ({ id })), around }
        const [exact] = legalHands(hand, sky, setting, 99)
        const [likely] = legalHands(hand, sky, setting, 0)
        if (exact?.total !== likely?.total) misses.push(`${sky} ${hand.map(keyOf).join(' ')}: ${exact?.hand} ${exact?.total}, not ${likely?.hand} ${likely?.total}`)
      }
    }
    expect(misses).toEqual([])
  }, 60_000)
})
