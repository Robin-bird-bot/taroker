import { describe, expect, it } from 'vitest'
import { WAROT_SPELLS } from '../../data'
import { goodsOf } from './goods'
import { deal } from './rounds'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { STANDARD } from './settings'
import { SPELLS } from './spells'
import { withPlayer, type WarotState } from './state'
import { act, asked, attack, card, everyCard, having, lanesOf, lastFight, names, pair, pass, playCard, refuse, seen, spell, spellOn, table, tomes, type Side } from './testing'

const MANA = { red: 1, blue: 1, white: 2 }
/** Your turn, with these spells and mana for any of them. The cards of the other player are an 8, a Queen and a 4. */
const ready = (ids: string, you: Side = {}, them: Side = {}, seed?: number) =>
  tomes(table({ lanes: ['7S', '9S'], hand: ['5S', '6P'], mana: MANA, ...you }, { lanes: ['8C', 'QC', '4C'], hand: ['3W', '10W'], ...them }, seed), ids)
const slots = (state: WarotState, seat = 0) => state.players[seat].slots
const marks = (state: WarotState, seat: number, lane: number) => state.players[seat].lanes[lane]?.marks
const hand = (state: WarotState, seat: number) => names(state.players[seat].hand)
const mana = (state: WarotState, seat = 0) => state.players[seat].mana
/** What takes the turn. */
const turnsOf = (state: WarotState, seat: number) => legalActions(state, seat).filter(({ type }) => ['draw', 'play', 'attack', 'crack', 'pass'].includes(type))

describe('using a spell', () => {
  it('takes no turn, but there is only one a turn, and only in your own', () => {
    const state = act(ready('arrow arrow'), spell('arrow', 0))
    expect([state.turn, state.phase]).toEqual([0, 'playing'])
    expect(refuse(state, spell('arrow-1', 0))).toBe('You can use one spell a turn.')
    const next = pass(state)
    expect(refuse(next, spell('arrow-1', 0))).not.toBe('allowed')
    expect(refuse(pass(next), spell('arrow-1', 0))).toBe('allowed')
  })
  it('uses up the tome, and its empty slot with it', () => {
    const state = act(ready('arrow ward'), spell('arrow', 0))
    expect(slots(state)).toEqual([null, 'ward'])
    expect(goodsOf(state.players[0]).tomes).toEqual([{ key: 'ward', id: 'ward' }])
    expect(refuse(pass(pass(state)), spell('arrow', 0))).toBe('You do not have that spell now.')
  })
  it('is paid with mana: red and blue also with white, white only with white, any with coloured ones first', () => {
    const paid = (id: string, have: Side['mana']) => mana(act(ready(id, { mana: have }), spell(id, 0)))
    expect(paid('firebolt', { red: 1, white: 1 })).toEqual({ red: 0, blue: 0, white: 1 })
    expect(paid('firebolt', { white: 1, blue: 1 })).toEqual({ red: 0, blue: 1, white: 0 })
    expect(paid('windbolt', { red: 1, blue: 1, white: 2 })).toEqual({ red: 1, blue: 1, white: 0 })
    expect(paid('chaosbolt', { blue: 1, white: 1 })).toEqual({ red: 0, blue: 0, white: 1 })
    for (const [id, have] of [['firebolt', { blue: 4 }], ['windbolt', { red: 2, blue: 2, white: 1 }], ['holybolt', { blue: 1, red: 3 }], ['chaosbolt', {}]] as const) {
      expect(refuse(ready(id, { mana: { red: 0, blue: 0, white: 0, ...have } }), spell(id, 0))).toBe('You need more mana.')
    }
  })
  it('can be used twice with the Hierophant, in different turns', () => {
    const start = ready('arrow arrow', { tarots: ['hierophant'] })
    const once = act(start, spell('arrow', 0))
    expect([slots(once), goodsOf(once.players[0]).tomes[0]]).toEqual([['arrow', 'arrow-1'], { key: 'arrow', id: 'arrow', spent: true }])
    expect(once.log.at(-1)).toMatchObject({ type: 'cast', stays: true })
    const twice = act(pass(pass(once)), spell('arrow', 0))
    expect(slots(twice)).toEqual([null, 'arrow-1'])
    // The other one of the same kind still has both of its charges.
    expect(goodsOf(twice.players[0]).tomes).toEqual([{ key: 'arrow-1', id: 'arrow' }])
  })
  it('is gone after the first time without the Hierophant, whether its charge was spent or not', () => {
    const start = act(ready('arrow ward', { tarots: ['hierophant'] }), spell('arrow', 0))
    const without = withPlayer(pass(pass(start)), 0, { tarots: [] })
    expect(goodsOf(act(without, spell('arrow', 0)).players[0]).tomes.map(({ key }) => key)).toEqual(['ward'])
    expect(goodsOf(act(without, { ...spellOn('ward', 0) }).players[0]).tomes.map(({ key }) => key)).toEqual(['arrow'])
  })
  it('is read from the data: every spell there has numbers or an effect of its own, and nothing else has', () => {
    const ids = WAROT_SPELLS.map(({ id }) => id)
    expect(ids).toHaveLength(27)
    expect(Object.keys(SPELLS).filter((id) => !ids.includes(id))).toEqual([])
    for (const { id, damage, attack, strength, shield } of WAROT_SPELLS) expect(id in SPELLS || [damage, attack, strength, shield].some((value) => value)).toBe(true)
  })
})

describe('damage', () => {
  it('is taken off the defense, and stays for the round', () => {
    for (const [id, left] of [['arrow', 7], ['catapult', 6], ['firebolt', 4]] as const) {
      const state = act(ready(id), spell(id, 0))
      expect(pair(state, 1, 0)).toEqual([8, left])
      expect(pair(pass(pass(state)), 1, 0)).toEqual([8, left])
    }
  })
  it('kills a card with no defense left, and a Joker always. Nobody gets mana for it', () => {
    const state = act(ready('catapult', { mana: {} }, { lanes: ['2C', 'QC'] }), spell('catapult', 0))
    expect([lanesOf(state, 1), names(state.players[1].lost), mana(state, 0), mana(state, 1)]).toEqual([['-', 'cups-Q', '-'], ['cups-2'], { red: 0, blue: 0, white: 0 }, { red: 0, blue: 0, white: 0 }])
    expect(state.log.at(-1)).toMatchObject({ type: 'felled', spell: 'catapult' })
    expect(lanesOf(act(ready('arrow', {}, { lanes: ['J1', 'QC'] }), spell('arrow', 0)), 1)).toEqual(['-', 'cups-Q', '-'])
  })
  it('ends the round with the last card', () => {
    const state = seen(act(ready('arrow', {}, { lanes: ['J2'] }), spell('arrow', 0)))
    expect([state.phase, state.winner]).toEqual(['roundEnd', 0])
  })
  it('is stopped by a shield as far as that goes, and by ice altogether', () => {
    const shielded = act(ready('firebolt', {}, { marks: [{ shield: 3 }] }), spell('firebolt', 0))
    expect([marks(shielded, 1, 0)?.shield, pair(shielded, 1, 0)]).toEqual([undefined, [8, 7]])
    expect(marks(act(ready('catapult', {}, { marks: [{ shield: 3 }] }), spell('catapult', 0)), 1, 0)?.shield).toBe(1)
    const frozen = act(ready('firebolt', {}, { marks: [{ frozen: 2 }] }), spell('firebolt', 0))
    expect([marks(frozen, 1, 0)?.frozen, pair(frozen, 1, 0)]).toEqual([undefined, [8, 8]])
  })
  it('can only be aimed at the other side, and only at a card', () => {
    for (const id of ['arrow', 'catapult', 'firebolt', 'manabolt', 'manaburn']) expect(refuse(ready(id, {}, { mana: { red: 1 } }), { ...spellOn(id, 0), mana: { red: 1, blue: 0, white: 0 } } as WarotAction)).toBe('It cannot be used on that.')
    expect(refuse(ready('arrow', {}, { lanes: ['8C'] }), spell('arrow', 1))).toBe('It cannot be used on that.')
    expect(refuse(ready('arrow'), spell('arrow'))).toBe('It cannot be used on that.')
  })
  it('Arrows hit all of them', () => {
    const state = act(ready('arrows', {}, { lanes: ['8C', 'J1', '4C'] }), spell('arrows'))
    expect([pair(state, 1, 0), pair(state, 1, 2), lanesOf(state, 1)[1]]).toEqual([[8, 7], [4, 3], '-'])
    expect(pair(state, 0, 0)).toEqual([7, 7])
  })
  it('Thunderbolt hits two different ones, or one if there is no other', () => {
    const state = act(ready('thunderbolt'), spell('thunderbolt', 2, 0))
    expect([0, 1, 2].map((lane) => pair(state, 1, lane))).toEqual([[8, 6], [12, 12], [4, 2]])
    expect(refuse(ready('thunderbolt'), spell('thunderbolt', 1, 1))).toBe('It cannot be used on that.')
    expect(refuse(ready('thunderbolt'), spell('thunderbolt', 1))).toBe('It cannot be used on that.')
    expect(pair(act(ready('thunderbolt', {}, { lanes: ['8C'] }), spell('thunderbolt', 0)), 1, 0)).toEqual([8, 6])
  })
  it('Thunderstorm hits each half of the time, and those it hit again, 12 times at most', () => {
    const counts = Array.from({ length: 400 }, (_, seed) => {
      const state = act(ready('thunderstorm', {}, { lanes: ['KC', 'KC', 'KC'] }, seed + 1), spell('thunderstorm'))
      const entry = state.log.findLast(({ type }) => type === 'cast')!
      if (entry.type !== 'cast') throw new Error('No spell')
      for (const lane of [0, 1, 2]) {
        const hits = entry.hits.filter((hit) => hit.lane === lane).length
        expect(state.players[1].lanes[lane] ? pair(state, 1, lane)![1] : 0).toBe(Math.max(0, 13 - 2 * hits))
      }
      return entry.hits.length
    })
    expect(Math.max(...counts)).toBeLessThanOrEqual(12)
    // Three cards, each hit once on average.
    expect(counts.reduce((sum, count) => sum + count, 0) / 400).toBeGreaterThan(2.6)
    expect(counts.reduce((sum, count) => sum + count, 0) / 400).toBeLessThan(3.4)
    expect(Math.min(...counts)).toBe(0)
  })
  it('Manabolt does 1 for each mana, 2 for white, and takes as much as you like', () => {
    const bolt = (spent: Partial<typeof MANA>, have = MANA) => act(ready('manabolt', { mana: have }), { ...spell('manabolt', 1), mana: { red: 0, blue: 0, white: 0, ...spent } } as WarotAction)
    expect([pair(bolt({ red: 1 }), 1, 1), mana(bolt({ red: 1 }))]).toEqual([[12, 11], { red: 0, blue: 1, white: 2 }])
    expect([pair(bolt({ blue: 1, white: 2 }), 1, 1), mana(bolt({ blue: 1, white: 2 }))]).toEqual([[12, 7], { red: 1, blue: 0, white: 0 }])
    for (const spent of [{}, { red: 2 }, { red: -1, blue: 1 }, { red: 0.5 }]) expect(() => bolt(spent)).toThrow('You do not have that much mana.')
    expect(refuse(ready('manabolt', { mana: {} }), spell('manabolt', 1))).toBe('You need more mana.')
  })
  it('Manaburn does 1 for each mana the other one has, and takes none of it', () => {
    const state = act(ready('manaburn', {}, { mana: { red: 2, white: 1 } }), spell('manaburn', 1))
    expect([pair(state, 1, 1), mana(state, 1)]).toEqual([[12, 9], { red: 2, blue: 0, white: 1 }])
    expect(refuse(ready('manaburn'), spell('manaburn', 1))).toBe('There is nothing to use it on.')
  })
})

describe('cards in the hand', () => {
  it('Summon draws one, and needs a deck', () => {
    const state = act(ready('summon', { deck: ['KP', '3C'] }), spell('summon'))
    expect([hand(state, 0), state.players[0].deck.length]).toEqual([['swords-5', 'pentagrams-6', 'pentagrams-K'], 1])
    expect(refuse(ready('summon', { deck: [] }), spell('summon'))).toBe('There is nothing to use it on.')
  })
  it('Ambush plays one without taking the turn, only in an empty lane', () => {
    const state = act(ready('ambush', { lanes: ['7S'] }), spellOn('ambush', 2, '0-1'))
    expect([lanesOf(state, 0), hand(state, 0), state.turn]).toEqual([['swords-7', '-', 'swords-5'], ['pentagrams-6'], 0])
    expect(refuse(ready('ambush'), spellOn('ambush', 0, '0-2'))).toBe('It cannot be used on that.')
    expect(refuse(ready('ambush'), spellOn('ambush', 2))).toBe('Pick one of your cards for it.')
  })
  it('a card that comes with a spell does what it does when it enters play', () => {
    const state = act(ready('ambush', { lanes: ['7S'], hand: ['5S'], perks: ['demoralizing 5'] }), spellOn('ambush', 2, '0-1'))
    expect([0, 1].map((lane) => pair(state, 1, lane)![0] < [8, 12][lane])).toEqual([true, true])
  })
  it('Teleport swaps one of yours with the one you pick, or one of theirs with any', () => {
    const own = act(ready('teleport'), spellOn('teleport', 0, '0-3'))
    expect([lanesOf(own, 0), hand(own, 0)]).toEqual([['pentagrams-6', 'swords-9', '-'], ['swords-5', 'swords-7']])
    const theirs = act(ready('teleport'), spell('teleport', 1))
    expect(['wands-3', 'wands-10']).toContain(lanesOf(theirs, 1)[1])
    expect(hand(theirs, 1)).toContain('cups-Q')
    expect(refuse(ready('teleport'), spellOn('teleport', 0))).toBe('Pick one of your cards for it.')
    expect(refuse(ready('teleport', {}, { hand: [] }), spell('teleport', 1))).toBe('It cannot be used on that.')
  })
  it('Charge makes all of them stronger for 2 turns, and none in play', () => {
    const state = act(ready('charge', { hand: ['5S', 'J1'] }), spell('charge'))
    expect([pair(state, 0, 'swords-5'), pair(state, 0, 0)]).toEqual([[7, 7], [7, 7]])
    const after = pass(pass(state))
    expect(pair(after, 0, 'swords-5')).toEqual([7, 7])
    expect(pair(pass(pass(after)), 0, 'swords-5')).toEqual([5, 5])
    expect(refuse(ready('charge', { hand: ['J1'] }), spell('charge'))).toBe('There is nothing to use it on.')
  })
  it('Warp changes any of them, in the hand and in play, for the round', () => {
    const state = act(ready('warp', { lanes: ['7S', 'J1'], hand: ['5S', '6P'] }), { type: 'cast', seat: 0, tome: 'warp', cards: ['0-0', '0-3'] })
    const [lane, second] = [lanesOf(state, 0), hand(state, 0)]
    expect(lane[0]).toMatch(/^swords-/)
    expect(lane[0]).not.toBe('swords-7')
    expect([lane[1], second[0]]).toEqual(['joker-1', 'swords-5'])
    expect(second[1]).toMatch(/^pentagrams-/)
    expect(second[1]).not.toBe('pentagrams-6')
    expect(refuse(ready('warp', { lanes: ['7S', 'J1'] }), { type: 'cast', seat: 0, tome: 'warp', cards: ['0-1'] })).toBe('Pick one of your cards for it.')
    expect(refuse(ready('warp'), { type: 'cast', seat: 0, tome: 'warp', cards: [] })).toBe('Pick one of your cards for it.')
  })
})

describe('wind', () => {
  it('Gale swaps a card with one from its hand, and it cannot be played in the next turn', () => {
    const state = act(ready('gale', {}, { lanes: ['8C', null, '4C'], hand: ['3W'] }), spell('gale', 0))
    expect([lanesOf(state, 1), hand(state, 1)]).toEqual([['wands-3', '-', 'cups-4'], ['cups-8']])
    const next = pass(state)
    const key = next.players[1].hand.find(({ card }) => 'rank' in card && card.rank === '8')!.key
    expect(refuse(next, playCard(key, 1, 1))).toBe('It cannot be played yet.')
    expect(refuse(pass(pass(next)), playCard(key, 1, 1))).toBe('allowed')
    expect(refuse(ready('gale', {}, { hand: [] }), spell('gale', 0))).toBe('There is nothing to use it on.')
  })
  it('takes everything off a card that was on it', () => {
    const state = act(ready('windbolt', {}, { marks: [{ shield: 4, wounds: 3, effects: [{ spell: 'icebolt', attack: -5, defense: 0 }] }] }), spell('windbolt', 0))
    expect(state.players[1].hand.at(-1)).toEqual({ key: '1-0', card: { rank: '8', suit: 'cups' }, marks: { winded: 1 } })
  })
  it('Wind Bolt sends a card back, and if it was the last one, another has to come at once', () => {
    const state = act(ready('windbolt'), spell('windbolt', 1))
    expect([lanesOf(state, 1), hand(state, 1)]).toEqual([['cups-8', '-', 'cups-4'], ['wands-3', 'wands-10', 'cups-Q']])
    const last = act(ready('windbolt', {}, { lanes: [null, 'QC'] }), spell('windbolt', 1))
    expect(asked(last)).toEqual([1, 'windbolt', ['1-1', '1-2']])
    const back = act(last, { type: 'choose', seat: 1, at: { card: '1-2' } })
    expect([lanesOf(back, 1), back.phase, back.turn]).toEqual([['-', 'wands-10', '-'], 'playing', 0])
  })
  it('the round is over if there is no other card', () => {
    const state = act(ready('windbolt', {}, { lanes: ['QC'], hand: [] }), spell('windbolt', 0))
    expect([state.phase, state.winner]).toEqual(['roundEnd', 0])
  })
  it('Wind Storm swaps all of them, or as many as there are cards in the hand', () => {
    const all = act(ready('windstorm', { mana: { white: 3 } }, { hand: ['3W', '10W', '5W'] }), spell('windstorm'))
    expect([hand(all, 1).sort(), lanesOf(all, 1).every((card) => card.startsWith('wands'))]).toEqual([['cups-4', 'cups-8', 'cups-Q'], true])
    const one = act(ready('windstorm', { mana: { white: 3 } }, { hand: ['3W'] }), spell('windstorm'))
    expect(lanesOf(one, 1).filter((card) => card.startsWith('wands'))).toEqual(['wands-3'])
    expect(refuse(ready('windstorm', { mana: { white: 3 } }, { hand: [] }), spell('windstorm'))).toBe('There is nothing to use it on.')
  })
})

describe('ice', () => {
  it('Ice Bolt takes 5 attack for 2 of its turns, never below 0', () => {
    const state = act(ready('icebolt'), spell('icebolt', 0))
    expect([pair(state, 1, 0), pair(act(ready('icebolt'), spell('icebolt', 2)), 1, 2)]).toEqual([[3, 8], [0, 4]])
    const one = pass(pass(state))
    expect(pair(one, 1, 0)).toEqual([3, 8])
    expect(pair(pass(pass(one)), 1, 0)).toEqual([8, 8])
    expect(refuse(ready('icebolt'), spellOn('icebolt', 0))).toBe('It cannot be used on that.')
  })
  it('Ice Trap takes 5 attack from both cards in a lane, for the round', () => {
    const state = act(ready('icetrap'), spell('icetrap', 0))
    expect([pair(state, 0, 0), pair(state, 1, 0), pair(state, 0, 1), pair(state, 1, 1)]).toEqual([[2, 7], [3, 8], [9, 9], [12, 12]])
    expect(pair(pass(pass(pass(pass(pass(pass(state)))))), 1, 0)).toEqual([3, 8])
  })
  it('Ice Block: the card cannot act, and the ice takes one whole hit', () => {
    const state = act(ready('iceblock', { lanes: ['KS', '9S'] }), spell('iceblock', 0))
    expect(turnsOf(pass(state), 1).some((action) => action.type === 'attack' && action.lane === 0)).toBe(false)
    expect(refuse(pass(state), attack(0, 0, 1))).not.toBe('allowed')
    const hit = seen(act(state, attack(0, 0)))
    expect([lanesOf(hit, 1)[0], marks(hit, 1, 0)?.frozen, lastFight(hit).shield?.ice]).toEqual(['cups-8', undefined, true])
    expect(refuse(ready('iceblock', {}, { marks: [{ frozen: 1 }] }), spell('iceblock', 0))).toBe('It cannot be used on that.')
  })
  it('melts after a turn of each', () => {
    const state = act(ready('iceblock'), spell('iceblock', 0))
    expect([marks(state, 1, 0)?.frozen, marks(pass(state), 1, 0)?.frozen, marks(pass(pass(state)), 1, 0)?.frozen]).toEqual([2, 1, undefined])
  })
  it('can be broken by another card of the same side: an attack that takes the turn and gives 1 red mana', () => {
    const state = table({ lanes: ['7S', '9S'], marks: [{ frozen: 2 }] }, { lanes: ['8C'] })
    const free = act(state, { type: 'crack', seat: 0, lane: 1, target: 0 })
    expect([marks(free, 0, 0)?.frozen, mana(free).red, free.turn, lanesOf(free, 0)]).toEqual([undefined, 1, 1, ['swords-7', 'swords-9', '-']])
    for (const [lane, target] of [[0, 1], [0, 0], [1, 1], [1, 2]]) expect(refuse(state, { type: 'crack', seat: 0, lane, target })).not.toBe('allowed')
  })
  it('with everything frozen and nothing to draw or play, the turn can be given up', () => {
    const state = table({ lanes: ['7S'], deck: [], marks: [{ frozen: 2 }] }, { lanes: ['8C'] })
    expect(turnsOf(state, 0)).toEqual([{ type: 'pass', seat: 0 }])
    expect(act(state, { type: 'pass', seat: 0 }).turn).toBe(1)
    expect(refuse(table({ lanes: ['7S'] }, { lanes: ['8C'] }), { type: 'pass', seat: 0 })).toBe('There is something you can do.')
  })
})

describe('fire', () => {
  it('Enrage: in its next turn the card has to attack, with 2 more', () => {
    const state = pass(act(ready('enrage'), spell('enrage', 2)))
    expect(pair(state, 1, 2)).toEqual([6, 4])
    expect(turnsOf(state, 1)).toEqual([attack(2, 0, 1), attack(2, 1, 1)])
    expect(refuse(state, { type: 'draw', seat: 1 })).toBe('An enraged card has to attack.')
    expect(refuse(state, attack(0, 0, 1))).toBe('An enraged card has to attack.')
    expect(refuse(state, attack(2, 0, 1))).toBe('allowed')
  })
  it('one of your own is enraged in the turn after this one', () => {
    const state = act(ready('enrage'), spellOn('enrage', 0))
    expect(turnsOf(state, 0).some(({ type }) => type === 'draw')).toBe(true)
    const next = pass(pass(state))
    expect(pair(next, 0, 0)).toEqual([9, 7])
    expect(turnsOf(next, 0).every((action) => action.type === 'attack' && action.lane === 0)).toBe(true)
    // And then it is over.
    const after = pass(seen(act(next, attack(0, 2))))
    expect([pair(after, 0, 0), turnsOf(after, 0).some(({ type }) => type === 'draw')]).toEqual([[7, 7], true])
  })
  it('a frozen card is not made to attack, nor one that is a Joker', () => {
    const frozen = pass(act(ready('enrage', {}, { marks: [{}, {}, { frozen: 2 }] }), spell('enrage', 2)))
    expect(turnsOf(frozen, 1).some(({ type }) => type === 'draw')).toBe(true)
    expect(refuse(ready('enrage', {}, { lanes: ['J1', 'QC'], marks: [{ revealed: true }] }), spell('enrage', 0))).toBe('It cannot be used on that.')
  })
  it('Smoke Screen hangs until the end of the turn, and then mixes the cards', () => {
    const state = act(ready('smokescreen', { lanes: ['7S', '9S', 'KS'] }), spell('smokescreen'))
    expect([state.players[0].smoke, lanesOf(state, 0)]).toEqual([true, ['swords-7', 'swords-9', 'swords-K']])
    const after = pass(state)
    expect(after.players[0].smoke).toBeUndefined()
    expect(lanesOf(after, 0)).not.toEqual(['swords-7', 'swords-9', 'swords-K'])
    expect(lanesOf(after, 0).sort()).toEqual(['swords-7', 'swords-9', 'swords-K'])
    expect(refuse(ready('smokescreen', { lanes: ['7S'] }), spell('smokescreen'))).toBe('There is nothing to use it on.')
  })
})

describe('magic, holy and chaos', () => {
  it('Polymorph makes a card into a 2: any one, or for 2 white the one you pick', () => {
    const picked = act(ready('polymorph'), spell('polymorph', 1))
    expect([lanesOf(picked, 1), marks(picked, 1, 1)?.revealed, mana(picked)]).toEqual([['cups-8', 'cups-2', 'cups-4'], true, { red: 1, blue: 1, white: 0 }])
    const any = act(ready('polymorph', { mana: { red: 1, blue: 1 } }), spell('polymorph'))
    expect(lanesOf(any, 1).filter((card) => card === 'cups-2')).toHaveLength(1)
    expect(refuse(ready('polymorph', { mana: { red: 2, blue: 1, white: 1 } }), spell('polymorph', 1))).not.toBe('allowed')
    // Never one that is a 2 already, as long as there is another.
    for (let seed = 1; seed < 20; seed++) expect(lanesOf(act(ready('polymorph', {}, { lanes: ['2C', 'QC', 'J1'] }, seed), spell('polymorph')), 1)).toEqual(['cups-2', 'cups-2', 'joker-1'])
  })
  it('is itself again after the round, also if it died', () => {
    const state = act(ready('polymorph', { lanes: ['KS', 'KP'] }, { lanes: ['8C', 'QC'] }), spell('polymorph', 1))
    const dead = seen(act(state, attack(0, 1)))
    expect(names(dead.players[1].lost)).toEqual(['cups-Q'])
    const lived = pass(pass(pass(state)))
    expect(everyCard(lived, 1).find(({ key }) => key === '1-1')?.marks?.was).toEqual({ rank: 'Q', suit: 'cups' })
  })
  it('Holy Light takes everything off a card that was added to it, and its perks', () => {
    const theirs = act(ready('holylight', {}, { perks: ['strong 8'], marks: [{ shield: 5, effects: [{ spell: 'charge', attack: 2, defense: 2 }], wounds: 1 }] }), spell('holylight', 0))
    expect([pair(theirs, 1, 0), marks(theirs, 1, 0)?.shield]).toEqual([[8, 8], undefined])
    const own = act(ready('holylight', { marks: [{ effects: [{ spell: 'icebolt', attack: -5, defense: 0 }] }] }), spellOn('holylight', 0))
    expect(pair(own, 0, 0)).toEqual([7, 7])
    // Another card of the same rank still has the perk.
    expect(pair(act(ready('holylight', {}, { lanes: ['8C', '8W'], perks: ['strong 8'] }), spell('holylight', 0)), 1, 1)).toEqual([10, 8])
  })
  it('Holy Bolt opens a card, but not one that is open or that the Moon hides', () => {
    expect(marks(act(ready('holybolt'), spell('holybolt', 1)), 1, 1)?.revealed).toBe(true)
    expect(refuse(ready('holybolt', {}, { marks: [{ revealed: true }] }), spell('holybolt', 0))).toBe('It cannot be used on that.')
    const moon = act(ready('holybolt', {}, { marks: [{ hidden: true }] }), spell('holybolt', 0))
    expect(warot.viewFor(moon, 0).players[1].lanes[0]?.card).toBeNull()
  })
  it('Ward gives one of your cards a shield of 5, and none of theirs', () => {
    expect(marks(act(ready('ward'), spellOn('ward', 0)), 0, 0)?.shield).toBe(5)
    expect(refuse(ready('ward'), spell('ward', 0))).toBe('It cannot be used on that.')
  })
  it('Chaos Bolt gives a card another rank, and it stays open', () => {
    const ranks = Array.from({ length: 60 }, (_, seed) => act(ready('chaosbolt', {}, {}, seed + 1), spell('chaosbolt', 0))).map((state) => {
      expect(marks(state, 1, 0)?.revealed).toBe(true)
      return lanesOf(state, 1)[0]
    })
    expect(ranks).not.toContain('cups-8')
    expect(ranks.every((card) => card.startsWith('cups-'))).toBe(true)
    expect(new Set(ranks).size).toBeGreaterThan(9)
    expect(refuse(ready('chaosbolt', {}, { lanes: ['J1', 'QC'], marks: [{ revealed: true }] }), spell('chaosbolt', 0))).toBe('It cannot be used on that.')
  })
  it('Mind Control: two of theirs fight, and nobody gets mana', () => {
    const state = seen(act(ready('mindcontrol'), spell('mindcontrol', 1, 0)))
    expect([lanesOf(state, 1), state.turn, mana(state, 0), mana(state, 1)]).toEqual([['-', 'cups-Q', 'cups-4'], 0, { red: 0, blue: 1, white: 1 }, { red: 0, blue: 0, white: 0 }])
    expect(lastFight(state)).toMatchObject({ how: 'controlled', winner: 'attacker' })
    // The attacker can lose as well.
    expect(lanesOf(seen(act(ready('mindcontrol'), spell('mindcontrol', 2, 1))), 1)).toEqual(['cups-8', 'cups-Q', '-'])
  })
  it('Mind Control: with the same number red wins, and two of one colour both die', () => {
    expect(lanesOf(seen(act(ready('mindcontrol', {}, { lanes: ['8C', '8P', '4C'] }), spell('mindcontrol', 0, 1))), 1)).toEqual(['-', 'pentagrams-8', 'cups-4'])
    expect(lanesOf(seen(act(ready('mindcontrol', {}, { lanes: ['8C', '8W', '4C'] }), spell('mindcontrol', 0, 1))), 1)).toEqual(['-', '-', 'cups-4'])
  })
  it('Mind Control needs two of them, and the one that attacks must not be frozen', () => {
    expect(refuse(ready('mindcontrol', {}, { lanes: ['8C'] }), spell('mindcontrol', 0, 0))).toBe('There is nothing to use it on.')
    expect(refuse(ready('mindcontrol', {}, { marks: [{ frozen: 1 }] }), spell('mindcontrol', 0, 1))).toBe('It cannot be used on that.')
    expect(marks(seen(act(ready('mindcontrol', {}, { marks: [{ frozen: 1 }] }), spell('mindcontrol', 1, 0))), 1, 0)?.frozen).toBeUndefined()
  })
})

describe('Shrug Off', () => {
  /** Everything a spell can be used on, as somebody with plenty of mana is offered it. */
  const casts = (state: WarotState, id: string) => legalActions(state, 0).filter((action) => action.type === 'cast' && action.tome === id)
  const PLENTY = { red: 3, blue: 3, white: 3 }
  const immune = (held: { marks?: object } | null | undefined) => JSON.stringify(held)

  it.each(WAROT_SPELLS.map(({ id }) => id))('%s does nothing to a card of the other side', (id) => {
    for (const isOpen of [false, true]) {
      // The 8 in lane 0 is immune.
      const state = ready(id, { lanes: ['7S', '9S', 'KS'], mana: PLENTY }, { lanes: ['8C', 'QC', '4C'], hand: ['3W', '10W', '5W'], perks: ['shrug-off 8'], mana: { red: 1 }, marks: [isOpen ? { revealed: true } : {}] })
      const before = immune(state.players[1].lanes[0])
      for (const action of casts(state, id)) {
        const after = act(state, action)
        // It can only leave by being attacked by another card, which is what Mind Control does.
        if (id !== 'mindcontrol') expect(immune(after.players[1].lanes[0])).toBe(before)
        if (action.type !== 'cast') continue
        // An open one cannot be aimed at.
        if (isOpen && id !== 'mindcontrol') expect(action.at?.some(({ seat, lane }) => seat === 1 && lane === 0) ?? false).toBe(false)
        if (isOpen && id === 'mindcontrol') expect(action.at![0]).not.toEqual({ seat: 1, lane: 0 })
      }
    }
  })
  it.each(WAROT_SPELLS.map(({ id }) => id))('%s does nothing to your own', (id) => {
    for (const isOpen of [false, true]) {
      const state = ready(id, { lanes: ['8S', '9S', null], hand: ['5S', '8P'], perks: ['shrug-off 8'], mana: PLENTY, marks: [isOpen ? { revealed: true } : {}] }, { mana: { red: 1 } })
      const [lane, held] = [immune(state.players[0].lanes[0]), immune(state.players[0].hand[1])]
      for (const action of casts(state, id)) {
        if (action.type !== 'cast') continue
        expect(action.at?.some(({ seat, lane }) => seat === 0 && lane === 0) ?? false).toBe(false)
        const after = act(state, action)
        expect(immune(after.players[0].lanes[0])).toBe(lane)
        const still = after.players[0].hand.find(({ key }) => key === state.players[0].hand[1].key)
        // It can be the one that is played with a spell, or that comes in place of another.
        if (!['ambush', 'teleport'].includes(id)) expect(immune(still)).toBe(held)
      }
    }
  })
  it('the spell is used up, and both hear of the perk, but not which card it is', () => {
    const state = act(ready('firebolt', {}, { perks: ['shrug-off 8'] }), spell('firebolt', 0))
    expect(slots(state)).toEqual([null])
    const view = warot.viewFor(state, 0)
    expect(view.log.at(-1)).toMatchObject({ type: 'cast', spell: 'firebolt', hits: [], shrugged: [{ seat: 1, lane: 0 }] })
    expect(view.players[1].lanes[0]?.card).toBeNull()
    const other = (rank: '4' | '9') => {
      const start = ready('firebolt', {}, { perks: ['shrug-off 4 9'] })
      const lanes = start.players[1].lanes.with(0, { key: '1-0', card: { rank, suit: 'wands' } })
      return JSON.stringify(warot.viewFor(act(withPlayer(start, 1, { lanes }), spell('firebolt', 0)), 0))
    }
    expect(other('4')).toBe(other('9'))
  })
  it('Thunderbolt still hits the other card, and smoke moves the cards around it', () => {
    const bolt = act(ready('thunderbolt', {}, { perks: ['shrug-off 8'] }), spell('thunderbolt', 0, 2))
    expect([pair(bolt, 1, 0), pair(bolt, 1, 2)]).toEqual([[8, 8], [4, 2]])
    for (let seed = 1; seed < 12; seed++) {
      const smoke = pass(act(ready('smokescreen', { lanes: ['8S', '9S', 'KS'], perks: ['shrug-off 8'] }, {}, seed), spell('smokescreen')))
      expect(lanesOf(smoke, 0)).toEqual(['swords-8', 'swords-K', 'swords-9'])
    }
  })
  it('does not stop an attack', () => {
    const state = seen(act(ready('arrow', { lanes: ['KS'] }, { perks: ['shrug-off 8'] }), attack(0, 0)))
    expect(names(state.players[1].lost)).toEqual(['cups-8'])
  })
})

describe('the slots', () => {
  const COUNT = 6
  /** A round that begins with six different tomes. */
  const dealt = (seed: number, settings = {}, tarots: { id: 'hierophant' | 'sun'; perks: null[] }[] = []) => {
    const start = createGame(['You', 'Ash'], seed, { ...STANDARD, tar: 0, auc: 0, field: 0, ...settings })
    const tomes = ['arrow', 'ward', 'gale', 'warp', 'catapult', 'firebolt'].map((id) => ({ key: id, id }))
    return deal({ ...having(withPlayer({ ...start, phase: 'between' }, 0, { hand: [], tarots }), { tomes }, 0), settings: start.settings }).players[0].slots!
  }
  const many = (...more: [settings?: object, tarots?: { id: 'hierophant' | 'sun'; perks: null[] }[]]) => Array.from({ length: 700 }, (_, seed) => dealt(seed * 101 + 1, ...more))
  const share = (list: ReturnType<typeof dealt>[], test: (slots: ReturnType<typeof dealt>) => boolean) => list.filter(test).length / list.length

  it('are three, dealt from your tomes and one blank for each of them', () => {
    const all = many({ sblank: 1 })
    expect(new Set(all.map(({ length }) => length))).toEqual(new Set([3]))
    expect(Math.abs(all.flat().filter((key) => key === null).length / (3 * all.length) - 1 / 2)).toBeLessThan(0.04)
    for (const slots of all) expect(new Set(slots.filter(Boolean)).size).toBe(slots.filter(Boolean).length)
    // Every tome has the same chance.
    for (const id of ['arrow', 'firebolt']) expect(Math.abs(share(all, (slots) => slots.includes(id)) - 3 / (2 * COUNT))).toBeLessThan(0.06)
  })
  it('have as many blanks as the settings say, and as many places', () => {
    expect(share(many({ sblank: 0 }), (slots) => slots.includes(null))).toBe(0)
    expect(Math.abs(many({ sblank: 3 }).flat().filter((key) => key === null).length / (3 * 700) - 3 / 4)).toBeLessThan(0.04)
    expect(new Set(many({ slots: 1 }).map(({ length }) => length))).toEqual(new Set([1]))
  })
  it('are four with The Hierophant', () => {
    expect(new Set(many({}, [{ id: 'hierophant', perks: [null, null] }]).map(({ length }) => length))).toEqual(new Set([4]))
    expect(dealt(5, {}, [{ id: 'sun', perks: [null, null] }])).toHaveLength(3)
  })
  it('the other one sees how many spells there are, and not which', () => {
    const state = tomes(table({ lanes: ['KS'] }, { lanes: ['KC'] }), 'arrow ward', 1)
    const other = tomes(table({ lanes: ['KS'] }, { lanes: ['KC'] }), 'gale warp', 1)
    expect(warot.viewFor(state, 0).players[1].spells).toBe(2)
    expect(JSON.stringify(warot.viewFor(state, 0))).toBe(JSON.stringify(warot.viewFor(other, 0)))
  })
})

it('Gale does not tell whoever cast it which card left and which one came', () => {
  const state = act(tomes(table({ lanes: ['KS'], mana: MANA }, { lanes: ['QC', '9C'], hand: ['5C'] }), 'gale'), spell('gale', 0))
  const entry = (seat: number) => warot.viewFor(state, seat).log.find(({ type }) => type === 'cast')
  expect(entry(0)).toMatchObject({ changed: [{ seat: 1, lane: 0, from: null, to: null }] })
  expect(entry(1)).toMatchObject({ changed: [{ seat: 1, lane: 0, from: card('QC'), to: card('5C') }] })
})
