import { describe, expect, it } from 'vitest'
import { isJoker, RANKS, type Rank } from '../../../engine/cards'
import { isFace, keyOf, type TableCard } from '../cards'
import { discardAction, powersNow, taroker } from '../rules'
import { isCopy, tarotOf, withPlayer, type RitualId, type TarokerState } from '../state'
import { act, altarWith, backToMe, cards, choose, hold, holdRituals, lay, missing, newRound, playNow, playRituals, refusal, stack, table, throughAltar, totals, withRituals } from '../testing'

const ME = 0
const RIVAL = 1
const ranksOf = (list: TableCard[]) => list.map((card) => (isJoker(card) ? '*' : card.rank))
const suitsOf = (list: TableCard[]) => list.map((card) => (isJoker(card) ? '*' : card.suit))
const mine = (state: TarokerState) => state.players[ME]
/** You hold nothing, and draw these. */
const draws = (state: TarokerState, text: string) => act(stack(hold(state, ME, ''), ME, text), discardAction(ME, []))
const view = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const usesOf = (state: TarokerState, ritual: RitualId) => powersNow(view(state)).find((power) => power.ritual === ritual)?.uses ?? []
const use = (state: TarokerState, ritual: RitualId, at = 0) => act(state, { type: 'power', seat: ME, ritual, ...usesOf(state, ritual)[at] })
/** The rest of the altar, then the first turn. */
const begin = (state: TarokerState) => throughAltar(state)
const seeds = Array.from({ length: 60 }, (_, i) => i * 101 + 1)
const all = (state: TarokerState) => [...mine(state).hand, ...mine(state).draw, ...mine(state).discards]

describe('75 Tome of Scouting', () => {
  it('turns every 3, 5, 7 and 9 into another rank as it is drawn, and nothing else', () => {
    const seen = new Set<string>()
    for (const seed of seeds) {
      const state = draws({ ...withRituals([75]), seed }, '3p 5c 7s 9w 2c Kc *')
      const [three, five, seven, nine, ...rest] = ranksOf(mine(state).hand)
      expect(three !== '3' && five !== '5' && seven !== '7' && nine !== '9').toBe(true)
      expect(rest).toEqual(['2', 'K', '*'])
      expect(suitsOf(mine(state).hand).slice(0, 4)).toEqual(['pentagrams', 'cups', 'swords', 'wands'])
      seen.add(three)
      expect(missing(state)).toBeNull()
    }
    expect(seen.size).toBeGreaterThan(8)
  })
  it('gives the deck its real cards back for the next round', () => {
    const state = newRound(draws(withRituals([75]), '3p 5c 7s 9w 3c 3s 3w'))
    expect(all(state).every((card) => card.was === undefined)).toBe(true)
    expect(missing(state)).toBeNull()
  })
})

describe('77 Tome of Cardsmith', () => {
  it('gives every 2, 4, 6 and 8 in the hand the same suit, again at each of your turns', () => {
    const suits = new Set<string>()
    let state = withRituals([77])
    for (let turn = 0; turn < 4; turn++) {
      const even = mine(state).hand.filter((card) => ['2', '4', '6', '8'].includes(ranksOf([card])[0]))
      if (even.length > 0) suits.add(suitsOf(even)[0])
      expect(new Set(suitsOf(even)).size).toBeLessThan(2)
      expect(missing(state)).toBeNull()
      state = backToMe(turn < 2 ? act(state, discardAction(ME, mine(state).hand.slice(0, 1))) : playNow(state, 'Kp Kc'))
    }
    expect(suits.size).toBeGreaterThan(1)
  })
  it('makes flushes easier: what changed can be played as what it is now', () => {
    const start = backToMe(act(withRituals([77], { hand: '2p 4c 6s 8w Kc' }), discardAction(ME, cards('Kc'))))
    const even = mine(start).hand.filter((card) => ['2', '4', '6', '8'].includes(ranksOf([card])[0]))
    expect(even.length).toBeGreaterThanOrEqual(4)
    expect(new Set(suitsOf(even)).size).toBe(1)
  })
})

describe('78 Tome of Shapeshift', () => {
  it('always leaves a Joker in the hand, worth nothing', () => {
    let state = begin(playRituals(altarWith([78], { hand: 'Qp 9c 5s 4w 2p 7c Kc' }), 78))
    for (let turn = 0; turn < 4; turn++) {
      expect(mine(state).hand.filter(isJoker)).not.toHaveLength(0)
      expect(missing(state)).toBeNull()
      state = backToMe(turn < 2 ? act(state, discardAction(ME, mine(state).hand)) : act(state, { type: 'play', seat: ME, cards: [keyOf(mine(state).hand.find(isJoker)!)] }))
    }
    const real = playNow(withRituals([]), 'Qp *')
    const empty = playNow(withRituals([78]), 'Qp *')
    expect([totals(real, ME)[0], totals(empty, ME)[0]]).toEqual([24, 12])
  })
  it('turns just one card, and none when there is a Joker already', () => {
    expect(mine(playRituals(altarWith([78], { hand: 'Qp 9c 5s' }), 78)).hand.filter(isJoker)).toHaveLength(1)
    expect(mine(playRituals(altarWith([78], { hand: 'Qp 9c *' }), 78)).hand).toEqual(cards('Qp 9c *'))
  })
  it('lets Potion of Funk still add to the empty Joker', () => {
    const plain = totals(playNow(withRituals([78]), 'Qp *'), ME)[0]
    expect(totals(playNow(withRituals([78, 207]), 'Qp *'), ME)[0] - plain).toBe(4)
  })
})

describe('79 Tome of Traitors', () => {
  it('takes 4 ranks out of the deck and the hand for the round, and fills the hand up', () => {
    const asked = playRituals(altarWith([79], { hand: '2p 3c 4s 5w 2c Kp Qp' }), 79)
    expect(asked.pending).toMatchObject({ of: 'ranks', options: [...RANKS], min: 4, max: 4 })
    expect(refusal(asked, { type: 'choose', seat: ME, picks: ['2', '3'] })).toMatch(/Pick 4/)
    expect(refusal(asked, { type: 'choose', seat: ME, picks: ['2', '3', '4', '4'] })).toMatch(/shown/)
    const state = choose(asked, '2', '3', '4', '5')
    expect(mine(state).hand).toHaveLength(7)
    expect(all(state).some((card) => ['2', '3', '4', '5'].includes(ranksOf([card])[0]))).toBe(false)
    expect(mine(state).away).toHaveLength(16)
    expect(view(state, RIVAL).players[ME].active[0].ranks).toEqual(['2', '3', '4', '5'])
    const next = newRound(begin(state))
    expect(all(next)).toHaveLength(54)
    expect(missing(next)).toBeNull()
  })
})

describe('80 Tome of Stonewall', () => {
  it('keeps 4 ranks from losing value, to the Constellation or a Tarot', () => {
    const wall = (sky?: 'aries') => begin(choose(playRituals(altarWith([80], { sky }), 80), '3', '4', '10', 'J'))
    expect(totals(playNow(wall('aries'), '3p 3c'), ME)[0]).toBe(totals(playNow(withRituals([]), '3p 3c'), ME)[0])
    // The Emperor takes 3 from the 10s and the 9 alike.
    const hit = (state: TarokerState) => {
      const attacked = act(hold({ ...table(state, ME, '10p 10c 9s 9w'), turn: RIVAL }, RIVAL, 'Kp', ['emperor']), { type: 'tarot', seat: RIVAL, tarot: 'emperor', on: { seat: ME, hand: 0 } })
      return totals(table(state, ME, '10p 10c 9s 9w'), ME)[0] - totals(attacked, ME)[0]
    }
    expect([hit(withRituals([])), hit(wall())]).toEqual([12, 6])
  })
})

describe('81 Tome of Morphing', () => {
  const others = (...active: RitualId[]) => withPlayer(altarWith([81, 85]), RIVAL, () => ({ active: active.map((id) => ({ id })) }))
  it('goes back to the hand when nobody else has a Potion, and its place stays empty', () => {
    for (const state of [playRituals(altarWith([81]), 81), playRituals(others(75), 81), playRituals(altarWith([48, 81]), [48, 81])]) {
      expect([mine(state).active, mine(state).rituals.includes(81), state.phase]).toEqual([[], true, 'playing'])
      expect(state.log.at(-1)).toMatchObject({ ritual: 81, did: 'back' })
    }
    const attached = playRituals(altarWith([48, 81]), [48, 81])
    expect(mine(attached).rituals).toEqual([48, 81])
    expect(missing(attached)).toBeNull()
  })
  it('knows what everyone else chose at the same time, also those who come after you', () => {
    const state = holdRituals(altarWith([81]), RIVAL, [87, 88])
    const asked = throughAltar(lay(lay(state, RIVAL, 87, 88), ME, 81))
    expect(asked.pending).toMatchObject({ seat: ME, of: 'rituals', options: ['87', '88'] })
    expect(mine(choose(asked, '88')).active).toEqual([{ id: 81, copies: 88 }])
  })
  it('copies the only one there is, or asks which', () => {
    expect(mine(playRituals(others(87), 81)).active).toEqual([{ id: 81, copies: 87 }])
    const asked = playRituals(others(87, 88), 81)
    expect(asked.pending).toMatchObject({ of: 'rituals', options: ['87', '88'] })
    const state = begin(choose(asked, '88'))
    expect(totals(playNow(state, 'Kc'), ME)[0] - totals(playNow(withRituals([]), 'Kc'), ME)[0]).toBe(3)
  })
  it('adds to the same Potion of your own', () => {
    const state = begin(playRituals(others(85), 81, 85))
    expect(totals(playNow(state, 'Kp'), ME)[0] - totals(playNow(withRituals([]), 'Kp'), ME)[0]).toBe(6)
  })
})

describe('82 Tome of Nobility', () => {
  it('turns about half the 9s and 10s into face cards as they are drawn', () => {
    let turned = 0
    for (const seed of seeds) {
      const state = draws({ ...withRituals([82]), seed }, '9p 9c 10s 10w 8p 2c Kc')
      const hand = mine(state).hand
      turned += hand.slice(0, 4).filter((card) => !isJoker(card) && isFace(card)).length
      expect(ranksOf(hand.slice(4))).toEqual(['8', '2', 'K'])
      expect(missing(state)).toBeNull()
    }
    expect(turned / (seeds.length * 4)).toBeGreaterThan(0.4)
    expect(turned / (seeds.length * 4)).toBeLessThan(0.6)
  })
  it('changes a card only once, together with Scouting', () => {
    for (const seed of seeds.slice(0, 20)) {
      const state = draws({ ...withRituals([82, 75]), seed }, '9p 9c 9s 9w 3p 3c 3s')
      expect(missing(state)).toBeNull()
      expect(ranksOf(mine(state).hand)).not.toContain('*')
    }
  })
})

describe('83 Tome of Secrets', () => {
  const asked = () => playRituals(hold(altarWith([83]), 2, 'Kp', ['star', 'moon']), 83)
  it('copies one Tarot of a player you choose, and leaves them theirs', () => {
    expect(asked().pending).toMatchObject({ of: 'players', options: ['1', '2'] })
    const second = choose(asked(), '2')
    expect(second.pending).toMatchObject({ of: 'tarots', from: 2, options: ['star', 'moon'] })
    const state = choose(second, 'moon')
    expect(mine(state).tarots.filter(isCopy).map(tarotOf)).toEqual(['moon'])
    expect(state.players[2].tarots).toEqual(['star', 'moon'])
    expect(missing(state)).toBeNull()
    // Nobody else learns which one it was.
    expect(JSON.stringify(view(state, RIVAL).log)).not.toContain('moon')
    expect(JSON.stringify(view(second, RIVAL).pending)).not.toContain('star')
  })
  it('gives a copy that works like the real one and is gone afterwards', () => {
    let state = begin(choose(choose(asked(), '2'), 'star'))
    const copy = mine(state).tarots.find(isCopy)!
    state = act(withPlayer(hold(state, ME, 'Kp Kc'), ME, () => ({ tarots: [copy, 'star'] })), { type: 'play', seat: ME, cards: ['pentagrams-K', 'cups-K'], tarots: [copy, 'star'] })
    expect(mine(state).played[0].tarots.map(({ tarot, held }) => [tarot, isCopy(held)])).toEqual([['star', true], ['star', false]])
    const next = newRound(state)
    expect(mine(next).tarots.every((held) => !held.includes('~'))).toBe(true)
  })
})

describe('84 Tome of Martyrs', () => {
  it('gives another play for the King of Pentagrams or Wands and another discard for the others, without using the turn', () => {
    let state = withRituals([84], { hand: 'Kp Kc Ks Kw 2p' })
    const turns = () => [mine(state).handsLeft, mine(state).discardsLeft]
    expect(turns()).toEqual([3, 2])
    const after = [[4, 2], [4, 3], [4, 4], [5, 4]]
    ;['pentagrams-K', 'cups-K', 'swords-K', 'wands-K'].forEach((king, i) => {
      state = act(state, { type: 'power', seat: ME, ritual: 84, cards: [king] })
      expect(turns()).toEqual(after[i])
    })
    expect([state.turn, mine(state).hand.length, mine(state).discards.length]).toEqual([ME, 1, 4])
    expect(refusal(state, { type: 'power', seat: ME, ritual: 84, cards: ['pentagrams-2'] })).toMatch(/cannot be done/)
    // A rival sees that a King went, not which.
    expect(JSON.stringify(view(state, RIVAL).log)).not.toMatch(/cups|swords|wands|pentagrams/)
  })
})

describe('235 Tome of Portals', () => {
  it('brings one card of the rank on top of a full hand after a discard turn', () => {
    const asked = playRituals(altarWith([235], { hand: '2p 3c 4s 6w 8c Kp Qp' }), 235)
    expect(asked.pending).toMatchObject({ of: 'ranks', options: ['2', '3', '4', '5', '6', '7', '8', '9', '10'], min: 1 })
    let state = act(begin(choose(asked, '5')), discardAction(ME, cards('2p 3c')))
    expect(mine(state).hand).toHaveLength(8)
    expect(ranksOf(mine(state).hand).at(-1)).toBe('5')
    expect(missing(state)).toBeNull()
    // Not after a play, and nothing once the rank is used up.
    state = playNow(backToMe(state), 'Kp Qp Jp 10p Ap')
    expect(mine(state).hand).toHaveLength(7)
    const none = withPlayer(backToMe(state), ME, ({ draw, discards }) => ({ draw: draw.filter((card) => ranksOf([card])[0] !== '5'), discards: [...discards, ...draw.filter((card) => ranksOf([card])[0] === '5')] }))
    expect(mine(act(none, discardAction(ME, mine(none).hand.slice(0, 1)))).hand).toHaveLength(7)
  })
})

describe('236 Tome of Rituals', () => {
  it('is swapped after the first turn for one of three, which starts at once', () => {
    let state = playNow(withRituals([236]), 'Kp')
    expect(state.pending).toMatchObject({ seat: ME, of: 'rituals', min: 1, max: 1 })
    const { options } = state.pending as { options: string[] }
    expect(options).toHaveLength(3)
    expect(taroker.waitingFor(state)).toEqual([ME])
    expect(JSON.stringify(view(state, RIVAL).pending)).not.toContain(options[0])
    state = choose(state, options[0])
    expect(mine(state).active[0].id).toBe(Number(options[0]))
    expect(mine(state).usedRituals).toContain(236)
    expect(missing(state)).toBeNull()
  })
  it('never offers what cannot start by itself, or a copy with nothing to copy', () => {
    for (const seed of seeds) {
      const { pending } = playNow({ ...withRituals([236]), seed }, 'Kp')
      const { options } = pending as { options: string[] }
      for (const never of [48, 49, 59, 71, 72, 73, 81, 236]) expect(options).not.toContain(String(never))
    }
  })
  it('lets the new one ask its own question before the next player goes on', () => {
    const only = [79, 85, 86]
    const start = withPlayer(withRituals([236]), ME, ({ ritualDeck }) => ({ ritualDeck: only, usedRituals: ritualDeck.filter((id) => !only.includes(id)) }))
    const asked = choose(playNow(start, 'Kp'), '79')
    expect([asked.pending, asked.turn]).toMatchObject([{ ritual: 79, of: 'ranks' }, ME])
    const state = choose(asked, '2', '3', '4', '5')
    expect([state.pending, state.turn]).toEqual([null, 1])
  })
})

describe('237 Tome of Nightmares', () => {
  it('takes one of three ranks from every deck and hand for the round', () => {
    const asked = playRituals(altarWith([237], { hand: '2p 3c 4s 6w 8c Kp Qp' }), 237)
    const { options } = asked.pending as { options: Rank[] }
    expect(options).toHaveLength(3)
    const state = choose(asked, options[1])
    for (const player of state.players) {
      expect([...player.hand, ...player.draw].filter((card) => ranksOf([card])[0] === options[1])).toEqual([])
      expect([player.hand.length, player.away.length]).toEqual([7, 4])
    }
    expect(missing(state)).toBeNull()
    expect(newRound(begin(state)).players.every((player) => player.hand.length + player.draw.length === 54)).toBe(true)
  })
})

describe('238 Tome of Escape', () => {
  it('draws 2 more for each Ace, 10 and Jack, over the limit', () => {
    const state = act(withRituals([238], { hand: 'Ap 10c Js 6w 8c Kp Qp' }), discardAction(ME, cards('Ap 10c Js 6w')))
    expect(mine(state).hand).toHaveLength(7 + 6)
    expect(missing(state)).toBeNull()
    // Too many cards in hand is fine: you just do not draw until there is room.
    expect(mine(playNow(backToMe(state), 'Kp')).hand).toHaveLength(7)
  })
  it('counts Jacks thrown away for Bounty of Royalty too', () => {
    const state = withRituals([238, 105], { hand: 'Js Kp 2c' })
    expect(mine(use(state, 105)).hand).toHaveLength(1 + 2)
  })
})

describe('239 Tome of Expense', () => {
  it('makes about 3 in 10 cards near the top face cards, instead of a little over 2', () => {
    const share = (...rituals: RitualId[]) => {
      let faces = 0
      for (const seed of Array.from({ length: 400 }, (_, i) => i * 37 + 5)) {
        const state = act({ ...altarWith(rituals), seed }, { type: 'begin', seat: ME })
        const played = rituals.length > 0 ? playRituals({ ...altarWith(rituals), seed }, ...rituals) : state
        faces += mine(played).draw.slice(0, 15).filter((card) => !isJoker(card) && isFace(card)).length
      }
      return faces / (400 * 15)
    }
    // The hand is always the same one, so what is left in the deck is not quite a whole deck.
    expect(share(239)).toBeGreaterThan(Math.max(0.27, share() + 0.05))
    expect(share(239)).toBeLessThan(0.36)
  })
})

describe('240 Tome of Dew', () => {
  it('draws 3 more on the first turn and on the turn that starts with one play left', () => {
    let state = withRituals([240])
    expect(mine(state).hand).toHaveLength(10)
    const sizes: number[] = []
    while (state.phase === 'playing') {
      sizes.push(mine(state).hand.length)
      const isTime = sizes.length === 4
      state = backToMe(isTime ? act(state, discardAction(ME, mine(state).hand.slice(0, 7))) : act(state, { type: 'play', seat: ME, cards: mine(state).hand.slice(0, 1).map(keyOf) }))
    }
    // 10, then 9 and 8 are more than you would draw to. The third play comes with 3 more, once.
    expect(sizes.slice(0, 2)).toEqual([10, 9])
    expect(sizes[2]).toBe(8 + 3)
    expect(sizes.filter((size, i) => i > 0 && size > sizes[i - 1])).toHaveLength(1)
  })
  it('gives 3, not 6, when the first turn is the last too', () => {
    const state = withPlayer(altarWith([240]), ME, () => ({ handsLeft: 1 }))
    expect(mine(begin(playRituals(state, 240))).hand).toHaveLength(10)
  })
})

describe('241 Tome of Transport', () => {
  /** You have the pair of 9s with a King on the table... and hold a 5 and a Queen. The rank is 5. */
  const ready = () => {
    const state = withRituals([241])
    const set = withPlayer(table(state, ME, '9p 9c Kp Ks'), ME, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks: ['5'] as Rank[] })) }))
    return hold(set, ME, '5w Qc')
  }
  it('gets a random rank, which everyone can see', () => expect(view(withRituals([241]), RIVAL).players[ME].active[0].ranks).toHaveLength(1))
  it('puts a card of the rank in one of your hands and gives you the one that was there', () => {
    const before = totals(ready(), ME)[0]
    const uses = usesOf(ready(), 241)
    expect(uses.every(({ cards: [card] }) => card === 'wands-5')).toBe(true)
    expect(uses).toHaveLength(4)
    const state = act(ready(), { type: 'power', seat: ME, ritual: 241, cards: ['wands-5'], on: { seat: ME, hand: 0, card: 0 } })
    // Still Two Pair, with its bonus. Only the value of the card is counted again.
    expect(mine(state).played[0].hand).toBe('two-pair')
    expect(totals(state, ME)[0]).toBeLessThan(before + 1)
    expect(mine(state).hand).toHaveLength(2)
    expect(state.turn).toBe(ME)
    expect(missing(state)).toBeNull()
  })
  it('leaves Aces and Jokers where they are', () => {
    const state = withPlayer(table(withRituals([241]), ME, 'Ap *'), ME, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks: ['5'] as Rank[] })) }))
    expect(usesOf(hold(state, ME, '5w Qc'), 241)).toEqual([])
  })
})

describe('242 Tome of Attraction', () => {
  const ready = () => {
    const state = withPlayer(withRituals([242]), ME, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks: ['9'] as Rank[] })) }))
    return table(table(state, ME, '9p 9c'), RIVAL, '9p 9c 9s')
  }
  it('takes cards of the rank out of rival hands and adds them to yours', () => {
    let state = ready()
    const [before, theirs] = [totals(state, ME)[0], totals(state, RIVAL)[0]]
    expect(usesOf(state, 242)).toHaveLength(3)
    state = use(state, 242)
    expect([mine(state).played[0].cards.length, state.players[RIVAL].played[0].cards.length]).toEqual([3, 2])
    expect([totals(state, ME)[0] - before, theirs - totals(state, RIVAL)[0]]).toEqual([9, 9])
    expect([mine(state).played[0].hand, state.players[RIVAL].played[0].hand]).toEqual(['pair', 'three-of-a-kind'])
    // All of them, until the hand is empty but for its bonus.
    state = use(use(state, 242), 242)
    expect(state.players[RIVAL].played[0].cards).toEqual([])
    expect(totals(state, RIVAL)[0]).toBe(theirs - 27)
    expect([usesOf(state, 242), missing(state), state.turn]).toEqual([[], null, ME])
    expect(missing(newRound(state))).toBeNull()
  })
  it('needs one of your own hands with that rank, and never reaches a face-down one', () => {
    const none = withPlayer(ready(), ME, () => ({ played: [] }))
    expect(usesOf(none, 242)).toEqual([])
    const hidden = withPlayer(ready(), RIVAL, ({ played }) => ({ played: played.map((hand) => ({ ...hand, faceDown: true as const })) }))
    expect(usesOf(hidden, 242)).toEqual([])
  })
})

describe('243 Tome of Dimensions', () => {
  /** Everyone has played everything but the last hand of the round, which is yours. */
  const last = () => {
    const state = withRituals([243])
    return { ...state, players: state.players.map((player, seat) => ({ ...player, handsLeft: seat === ME ? 1 : 0 })) }
  }
  it('keeps the cards you choose for the next round', () => {
    const asked = act(hold(last(), ME, 'Kp Kc Qs 2w'), { type: 'play', seat: ME, cards: ['wands-2'] })
    expect(asked.pending).toMatchObject({ ritual: 243, of: 'hand', min: 0 })
    expect([asked.phase, taroker.waitingFor(asked)]).toEqual(['playing', [ME]])
    const over = choose(asked, 'pentagrams-K', 'cups-K')
    expect(over.phase).toBe('roundEnd')
    const next = act(over, { type: 'nextRound' })
    expect(mine(next).hand.slice(0, 2)).toEqual(cards('Kp Kc'))
    expect(mine(next).hand).toHaveLength(7)
    expect(missing(next)).toBeNull()
  })
  it('may keep nothing', () => {
    const asked = act(hold(last(), ME, 'Kp 2w'), { type: 'play', seat: ME, cards: ['wands-2'] })
    expect(mine(act(choose(asked), { type: 'nextRound' })).hand).toHaveLength(7)
  })
  it('asks nothing when the game is over', () => {
    const state = withPlayer({ ...last(), players: last().players.map((player) => ({ ...player, wins: 0 })) }, ME, () => ({ wins: 2 }))
    const over = act(hold(state, ME, 'Kp Kc 2w'), { type: 'play', seat: ME, cards: ['pentagrams-K', 'cups-K'] })
    expect([over.phase, over.pending]).toEqual(['gameOver', null])
  })
})

describe('244 Tome of Monsters', () => {
  it('eats every 2, 3 and 4 until none is left, for 1 point each', () => {
    const start = stack(altarWith([244], { hand: '2p 3c 4s Kp Qp Jp 9p' }), ME, '2c 5c 6c 7c')
    const state = playRituals(start, 244)
    expect(mine(state).hand).toEqual(cards('Kp Qp Jp 9p 5c 6c 7c'))
    expect(mine(state).gains).toEqual([{ ritual: 244, points: 4 }])
    // They are not discarded.
    expect([mine(state).away.length, mine(state).discards.length]).toEqual([4, 0])
    expect(missing(state)).toBeNull()
  })
  it('works together with Scouting: what turns into a 2, 3 or 4 is eaten as well', () => {
    for (const seed of seeds) {
      const state = act(withRituals([244, 75]), discardAction(ME, mine({ ...withRituals([244, 75]) }).hand))
      expect(ranksOf(mine({ ...state, seed }).hand).some((rank) => ['2', '3', '4'].includes(rank))).toBe(false)
      const other = act({ ...withRituals([244, 75]), seed }, discardAction(ME, mine(withRituals([244, 75])).hand))
      expect(ranksOf(mine(other).hand).filter((rank) => ['2', '3', '4'].includes(rank))).toEqual([])
      expect(missing(other)).toBeNull()
    }
  })
})

describe('an attached Tome', () => {
  it('works like one of its own, round after round', () => {
    let state = begin(choose(playRituals(altarWith([48, 79]), [48, 79]), '2', '3', '4', '5'))
    for (let round = 0; round < 3; round++) {
      expect(all(state).some((card) => ['2', '3', '4', '5'].includes(ranksOf([card])[0]))).toBe(false)
      expect(mine(state).active).toEqual([{ id: 48, with: { id: 79, ranks: ['2', '3', '4', '5'] } }])
      state = begin(newRound(state))
    }
  })
  it('chooses again each round when it does so anyway', () => {
    const first = begin(playRituals(altarWith([48, 241]), [48, 241]))
    const ranks = [first]
    for (let round = 0; round < 5; round++) ranks.push(begin(newRound(ranks.at(-1)!)))
    expect(new Set(ranks.map((state) => mine(state).active[0].with!.ranks![0])).size).toBeGreaterThan(1)
    const once = playRituals(altarWith([48, 237]), [48, 237])
    const asked = begin(newRound(choose(once, (once.pending as { options: string[] }).options[0])))
    expect(asked.pending).toMatchObject({ ritual: 237 })
  })
  it('gives nobody else a way to see what is held', () => {
    const state = holdRituals(altarWith([]), RIVAL, [48, 79])
    expect(JSON.stringify(view(state).players)).not.toContain('ritualDeck')
  })
})
