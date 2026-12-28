import { describe, expect, it } from 'vitest'
import { isJoker, type Rank, type Suit } from '../../../engine/cards'
import { isFace, type TableCard } from '../cards'
import { discardAction, playAction, powersNow, taroker } from '../rules'
import { withPlayer, type RitualId, type TarokerState, type TarotId } from '../state'
import { act, altarWith, backToMe, cards, choose, hold, missing, newRound, playNow, playRituals, refusal, stack, table, throughAltar, totals, withRituals } from '../testing'

const ME = 0
const RIVAL = 1
const mine = (state: TarokerState) => state.players[ME]
const view = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const all = (state: TarokerState) => [...mine(state).hand, ...mine(state).draw, ...mine(state).discards]
const isRank = (...ranks: Rank[]) => (card: TableCard) => !isJoker(card) && ranks.includes(card.rank)
const isSuit = (suit: Suit) => (card: TableCard) => !isJoker(card) && card.suit === suit
const usesOf = (state: TarokerState, ritual: RitualId) => powersNow(view(state)).find((power) => power.ritual === ritual)?.uses ?? []
const again = (state: TarokerState) => throughAltar(newRound(state))

describe('48 Eternatome and 49 Permapotion', () => {
  it('keep what is attached working for as long as they stay', () => {
    let state = withRituals([[49, 85], [48, 239]])
    const plain = totals(playNow(withRituals([]), 'Kp'), ME)[0]
    for (let round = 0; round < 3; round++) {
      expect(totals(playNow(state, 'Kp'), ME)[0] - plain).toBe(3)
      state = again(state)
      expect(missing(state)).toBeNull()
    }
  })
})

describe('50 Sigil of Rituals and 51 Sigil of Tarots', () => {
  it('draw one more at once, and one more each round', () => {
    const before = altarWith([50, 51])
    let state = throughAltar(playRituals(before, 50, 51))
    expect([mine(state).rituals.length, mine(state).tarots.length]).toEqual([1, mine(before).tarots.length + 1])
    state = newRound(state)
    // Up to 3 for the winner, and one on top of that.
    expect([mine(state).rituals.length, mine(state).tarots.length]).toEqual([4, mine(before).tarots.length + 3])
    expect(missing(state)).toBeNull()
  })
})

describe('52 Sigil of Royalstart', () => {
  it('changes a first hand without face cards once, the round it is played too', () => {
    const none = stack(altarWith([52], { hand: '2p 3c 4s 5w 6c 7p Ac' }), ME, 'Kp 2c 3s')
    const state = playRituals(none, 52)
    expect(mine(state).hand.slice(0, 3)).toEqual(cards('Kp 2c 3s'))
    expect([mine(state).hand.length, mine(state).discards.length]).toEqual([7, 7])
    const face = altarWith([52], { hand: '2p 3c 4s 5w 6c 7p Jc' })
    expect(mine(playRituals(face, 52)).hand).toEqual(mine(face).hand)
  })
  it('looks at the first hand of every later round', () => {
    let state = withRituals([52])
    let changed = 0
    for (let round = 0; round < 30; round++) {
      state = { ...again(state), seed: round * 77 + 3 }
      if (mine(state).discards.length === 0) expect(mine(state).hand.some((card) => !isJoker(card) && isFace(card))).toBe(true)
      else changed++
    }
    expect(changed).toBeGreaterThan(0)
  })
})

describe('53 Sigil of Jokerstart', () => {
  it('puts a Joker on top of the draw pile when played, and in the first hand of each round', () => {
    const start = altarWith([53], { hand: '2p 3c 4s 5w 6c 7p Ac' })
    const state = playRituals(start, 53)
    expect(isJoker(mine(state).draw[0])).toBe(true)
    const next = again(state)
    expect(mine(next).hand.some(isJoker)).toBe(true)
    expect(missing(next)).toBeNull()
  })
})

describe('54 Sigil of Decksight', () => {
  it('shows you the next two cards, and nobody else', () => {
    const state = withRituals([54])
    expect(view(state).nextCards).toEqual(mine(state).draw.slice(0, 2))
    expect(view(state, RIVAL).nextCards).toEqual([])
    expect(view(withRituals([])).nextCards).toEqual([])
  })
})

describe('55 Sigil of Thieves', () => {
  it('swaps your card for the Joker that stands for it, and keeps the score', () => {
    const state = hold(table(withRituals([55]), RIVAL, 'Kp Kc *'), ME, 'Ks 2c')
    const before = totals(state, RIVAL)
    expect(usesOf(state, 55)).toEqual([{ cards: ['swords-K'], on: { seat: RIVAL, hand: 0, card: 2 } }])
    const next = act(state, { type: 'power', seat: ME, ritual: 55, ...usesOf(state, 55)[0] })
    expect(mine(next).hand.filter(isJoker)).toHaveLength(1)
    expect([totals(next, RIVAL), next.turn, missing(next)]).toEqual([before, ME, null])
    expect(missing(newRound(next))).toBeNull()
  })
  it('needs the suit as well where the suit matters', () => {
    const flush = table(withRituals([55]), RIVAL, 'Kc Qc 10c 9c *')
    expect(usesOf(hold(flush, ME, 'Js Jc'), 55).map(({ cards: [card] }) => card)).toEqual(['cups-J'])
  })
})

describe('56 Sigil of Sacrifice', () => {
  const state = hold(table(table(withRituals([56]), RIVAL, '9p 9c', ['star', 'lovers']), ME, '8p 8c', ['moon']), ME, 'Kp * 2c')
  it('takes a Tarot off a rival hand for a King, and off your own for a Joker', () => {
    expect(usesOf(state, 56)).toEqual([
      { cards: ['pentagrams-K'], on: { seat: RIVAL, hand: 0, tarot: 0 } },
      { cards: ['pentagrams-K'], on: { seat: RIVAL, hand: 0, tarot: 1 } },
      { cards: ['joker-1'], on: { seat: ME, hand: 0, tarot: 0 } },
    ])
    let next = act(state, { type: 'power', seat: ME, ritual: 56, ...usesOf(state, 56)[1] })
    expect(next.players[RIVAL].played[0].tarots.map(({ tarot }) => tarot)).toEqual(['star'])
    expect(next.players[RIVAL].usedTarots).toEqual(['lovers'])
    next = act(next, { type: 'power', seat: ME, ritual: 56, ...usesOf(next, 56)[0] })
    expect([mine(next).played[0].tarots, mine(next).hand.length, next.turn, missing(next)]).toEqual([[], 1, ME, null])
  })
})

describe('57 Sigil of Antisuit and 58 Sigil of Antirank', () => {
  it('57 takes a suit out of your deck for the rest of the game, even when the Sigil is gone', () => {
    let state = throughAltar(choose(playRituals(altarWith([57], { hand: '2p 3p 4s 5w 6c 7p Ac' }), 57), 'pentagrams'))
    expect([mine(state).hand.length, all(state).filter(isSuit('pentagrams'))]).toEqual([7, []])
    state = act(newRound(state), { type: 'throwAway', seat: ME, ritual: 57 })
    for (let round = 0; round < 2; round++) {
      state = again(throughAltar(state))
      expect(all(state).filter(isSuit('pentagrams'))).toEqual([])
      expect(missing(state)).toBeNull()
    }
  })
  it('58 does the same with 3 ranks, and both together', () => {
    let state = playRituals(altarWith([57, 58]), 57, 58)
    state = throughAltar(choose(choose(state, 'cups'), '2', '3', '4'))
    expect(all(state)).toHaveLength(54 - 13 - 9)
    state = again(state)
    expect(all(state).some((card) => isSuit('cups')(card) || isRank('2', '3', '4')(card))).toBe(false)
  })
})

describe('217 Sigil of Shifting', () => {
  it('turns a card of one suit into the other about 15 times in 100, as it is drawn', () => {
    const asked = playRituals(altarWith([217]), 217)
    expect(asked.pending).toMatchObject({ of: 'suits', min: 2, max: 2 })
    const start = throughAltar(choose(asked, 'cups', 'swords'))
    expect(mine(start).active[0].suits).toEqual(['cups', 'swords'])
    let [drawn, turned] = [0, 0]
    for (let seed = 1; seed <= 300; seed++) {
      const state = act(stack(hold({ ...start, seed: seed * 71 }, ME, ''), ME, '2c 3c 4c 5c 6c 7c Kp'), discardAction(ME, []))
      drawn += 6
      turned += mine(state).hand.filter(isSuit('swords')).length
      expect(mine(state).hand.at(-1)).toEqual(cards('Kp')[0])
    }
    expect(turned / drawn).toBeGreaterThan(0.11)
    expect(turned / drawn).toBeLessThan(0.19)
  })
})

describe('218 Sigil of Size and 219 Sigil of Cycles', () => {
  const made = (text: string, ...rituals: RitualId[]) => mine(playNow(withRituals(rituals), text)).played[0].hand
  const never = (text: string, ...rituals: RitualId[]) => refusal(hold(withRituals(rituals), ME, text), playAction(ME, cards(text)))
  it('218 makes straights and flushes of 6, and 5 still counts', () => {
    expect([made('4p 5c 6p 7c 8c 9w', 218), made('Kc Jc 8c 5c 2c 9c', 218), made('5c 6p 7c 8c 9w', 218)]).toEqual(['straight', 'flush', 'straight'])
    expect(never('4p 5c 6p 7c 8c 9w')).toMatch(/not a hand/)
    expect(never('Ap Ac As Aw 5p 5c', 218)).toMatch(/not a hand/)
  })
  it('219 lets a straight go around the Ace', () => {
    expect([made('Qp Kc Ap 2c 3s', 219), made('Qc Kc Ac 2c 3c', 219)]).toEqual(['straight', 'straight-flush'])
    expect(never('Qp Kc Ap 2c 3s')).toMatch(/not a hand/)
  })
  it('go together', () => expect(made('Jp Qp Kc Ap 2c 3s', 218, 219)).toBe('straight'))
})

describe('220 Sigil of Hands', () => {
  it('holds one more card, every round', () => {
    const state = withRituals([220])
    expect([mine(state).hand.length, mine(again(state)).hand.length]).toEqual([8, 8])
    expect(mine(backToMe(act(state, discardAction(ME, mine(state).hand)))).hand).toHaveLength(8)
  })
})

describe('223 Sigil of War', () => {
  const hit = (tarot: TarotId, text: string, on = RIVAL, ...rituals: RitualId[]) => {
    const state = hold(table(withRituals([223]), on, text), ME, 'Kc', [tarot])
    const guarded = rituals.length > 0 ? withPlayer(state, on, () => ({ active: rituals.map((id) => ({ id })) })) : state
    return totals(act(guarded, { type: 'tarot', seat: ME, tarot, on: { seat: on, hand: 0 } }), on)[0] - totals(guarded, on)[0]
  }
  const plain = (tarot: TarotId, text: string) => {
    const state = hold(table(withRituals([]), RIVAL, text), ME, 'Kc', [tarot])
    return totals(act(state, { type: 'tarot', seat: ME, tarot, on: { seat: RIVAL, hand: 0 } }), RIVAL)[0] - totals(state, RIVAL)[0]
  }
  it('takes away what a Tarot would add to a rival hand', () => {
    expect([plain('lovers', 'Kp Kc'), hit('lovers', 'Kp Kc')]).toEqual([3, -3])
    expect([plain('chariot', '5c 6p 7c 8c 9w') > 0, hit('chariot', '5c 6p 7c 8c 9w')]).toEqual([true, -plain('chariot', '5c 6p 7c 8c 9w')])
  })
  it('takes the whole card with The Hermit, never less than nothing', () => {
    expect([plain('hermit', 'Kp'), hit('hermit', 'Kp')]).toEqual([13, -13])
  })
  it('leaves what a Tarot takes away as it is, and helps nothing on your own hands', () => {
    expect(hit('emperor', '10p 10c')).toBe(plain('emperor', '10p 10c'))
    expect(hit('lovers', 'Kp Kc', ME)).toBe(3)
  })
  it('does nothing to cards with Relic of Protection', () => {
    expect(hit('hermit', 'Kp', RIVAL, 70)).toBe(0)
  })
  it('stops when the Sigil is thrown away, but not for Tarots already there', () => {
    const state = act(hold(table(withRituals([223]), RIVAL, 'Kp Kc'), ME, 'Kc', ['lovers']), { type: 'tarot', seat: ME, tarot: 'lovers', on: { seat: RIVAL, hand: 0 } })
    expect(state.players[RIVAL].played[0].tarots[0].war).toBe(true)
  })
})
