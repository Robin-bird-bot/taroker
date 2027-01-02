import { describe, expect, it } from 'vitest'
import { WATCHER } from '../../engine/turns'
import { warot } from './rules'
import { act, attack, card, lanesOf, lastFight, pass, playCard, seen, spell, table, tomes, use, useHand, type Side } from './testing'
import { withPlayer, type WarotState } from './state'

/** Hunter and Doomsayer: what they show, to whom, and for how long. */

const RIVALS: Side = { lanes: ['9C', '5W', 'KP'] }
/** What the first player sees of the other one's lanes, "-" for a card that lies face down, and the perk that shows it. */
const sees = (state: WarotState, seat = 0) => warot.viewFor(state, seat).players[1 - seat].lanes.map((held) => held && (held.card ? `${'rank' in held.card ? held.card.rank : 'joker'} ${held.shownBy?.id ?? 'open'}` : '-'))
/** Everything is as it was, and both have had a turn: whoever looks has looked. */
const start = (you: Side, them: Side = RIVALS, seed?: number) => pass(pass(table(you, them, seed)))

describe('Hunter', () => {
  const HUNTER: Side = { lanes: ['8S', '3C', '4P'], perks: ['hunter 8'] }
  it('shows the rival card with the lowest defense, only to its owner', () => {
    const state = start(HUNTER)
    expect(sees(state)).toEqual(['-', '5 hunter', '-'])
    const card_ = warot.viewFor(state, 0).players[1].lanes[1]!
    expect([card_.card, card_.numbers?.defense, card_.open]).toEqual([card('5W'), 5, false])
    // Neither its owner nor whoever looks on is told anything.
    const without = start({ ...HUNTER, perks: ['strong 8'] })
    for (const seat of [1, WATCHER]) {
      const text = JSON.stringify(warot.viewFor(state, seat))
      expect(text).not.toMatch(/"(sees|met)"/)
      expect(warot.viewFor(state, seat).players[1].lanes).toEqual(warot.viewFor(without, seat).players[1].lanes)
    }
    expect(warot.viewFor(state, 1).players[1].lanes[1]).toMatchObject({ open: false, shownBy: null })
    expect(sees(state, 1)).toEqual(['-', '-', '-'])
  })
  it('looks when it is put down, and not while it is in the hand', () => {
    const state = pass(pass(table({ lanes: ['3C', '4P'], hand: ['8S'], perks: ['hunter 8'] }, RIVALS)))
    expect(sees(state)).toEqual(['-', '-', '-'])
    expect(sees(act(state, playCard('0-2', 2)))).toEqual(['-', '5 hunter', '-'])
  })
  it('stays with its card when another one gets weaker, and looks again when that card is gone', () => {
    let state = start(HUNTER)
    state = withPlayer(state, 1, { lanes: state.players[1].lanes.map((held, lane) => (lane === 0 ? { ...held!, marks: { wounds: 8 } } : held)) })
    state = pass(pass(state))
    expect(sees(state)).toEqual(['-', '5 hunter', '-'])
    state = seen(act(state, attack(0, 1)))
    expect(lanesOf(state, 1)[1]).toBe('-')
    expect(sees(state)).toEqual(['9 hunter', null, '-'])
  })
  const sameAs = (state: WarotState, text: (string | null)[]) => expect(sees(state)).toEqual(text)
  /** One of their lanes is free, and it is their turn. */
  const waiting = (hand: string, them = ['9C', '5W']) => act(start(HUNTER, { lanes: them, hand: [hand] }), { type: 'draw', seat: 0 })
  it('moves to a new card with less defense as soon as that is in play, and the one before closes', () => {
    const state = waiting('3S')
    sameAs(state, ['-', '5 hunter', null])
    const next = act(state, playCard('1-2', 2, 1))
    sameAs(next, ['-', '-', '3 hunter'])
    // It stays there: nothing that lies there already can take it back.
    sameAs(pass(pass(next)), ['-', '-', '3 hunter'])
  })
  it('does not move for a new card with as much defense or more, or for a Joker', () => {
    for (const hand of ['5S', '6S', 'KS', 'J1']) {
      const next = act(waiting(hand), playCard('1-2', 2, 1))
      sameAs(next, ['-', '5 hunter', '-'])
      // Not later either, when that card gets weaker: it is not new any more.
      if (hand === 'J1') continue
      const weaker = withPlayer(next, 1, { lanes: next.players[1].lanes.map((held, lane) => (lane === 2 ? { ...held!, marks: { ...held!.marks, wounds: 4 } } : held)) })
      sameAs(pass(pass(weaker)), ['-', '5 hunter', '-'])
    }
  })
  it('compares a new card with what the one it shows has now, not with what it had', () => {
    const state = waiting('4S')
    const hurt = withPlayer(state, 1, { lanes: state.players[1].lanes.map((held, lane) => (lane === 1 ? { ...held!, marks: { wounds: 2 } } : held)) })
    sameAs(act(hurt, playCard('1-2', 2, 1)), ['-', '5 hunter', '-'])
  })
  it('the card closes again when the Hunter dies', () => {
    const state = seen(act(start(HUNTER), { type: 'draw', seat: 0 }, attack(2, 0, 1)))
    expect(lanesOf(state, 0)[0]).toBe('-')
    expect(sees(state)).toEqual(['-', '-', '-'])
  })
  it('with the same defense it is chance, and every one of them comes up', () => {
    const found = new Set(Array.from({ length: 40 }, (_, seed) => sees(start(HUNTER, { lanes: ['6C', '6W', 'KP'] }, seed + 1)).findIndex((one) => one !== '-')))
    expect([...found].sort()).toEqual([0, 1])
  })
  it('never shows a Hidden card, one in smoke, or a Joker', () => {
    expect(sees(start(HUNTER, { ...RIVALS, marks: [{}, { hidden: true }] }))).toEqual(['9 hunter', '-', '-'])
    expect(sees(start(HUNTER, { lanes: ['J1', '9C', 'KP'] }))).toEqual(['-', '9 hunter', '-'])
    const smoke = withPlayer(start(HUNTER), 1, { ground: 'smoky' })
    expect(sees(smoke)).toEqual(['-', '-', '-'])
    expect(sees(pass(pass(smoke)))).toEqual(['-', '-', '-'])
    // Once the smoke has lifted it finds the same card again.
    expect(sees(pass(withPlayer(pass(smoke), 1, { ground: undefined }))).filter((one) => one !== '-')).toEqual(['5 hunter'])
  })
  it('does nothing without its perk, in Holy Light', () => {
    expect(sees(start({ ...HUNTER, marks: [{ noPerks: true }] }))).toEqual(['-', '-', '-'])
  })
})

describe('Doomsayer', () => {
  const DOOM: Side = { lanes: ['8C', '3C', '4P'], perks: ['doomsayer 8'] }
  it('shows every rival card with 13 or more attack, and none with 12', () => {
    expect(sees(start(DOOM, { lanes: ['QC', 'KW', 'KP'] }))).toEqual(['-', 'K doomsayer', 'K doomsayer'])
  })
  it('shows a card from the moment it reaches 13, also when it has less again', () => {
    let state = start(DOOM, { lanes: ['QC', '5W'] })
    const change = (effects: { spell: string; attack: number; defense: number }[]) => pass(pass(withPlayer(state, 1, { lanes: state.players[1].lanes.map((held, lane) => (lane === 0 ? { ...held!, marks: { ...held!.marks, effects } } : held)) })))
    expect(sees(state)).toEqual(['-', '-', null])
    state = change([{ spell: 'charge', attack: 1, defense: 0 }])
    expect(sees(state)).toEqual(['Q doomsayer', '-', null])
    state = change([])
    expect(sees(state)).toEqual(['Q doomsayer', '-', null])
  })
  it('both sides can have one, and each only sees for itself', () => {
    const state = start({ ...DOOM, lanes: ['8C', 'KC'] }, { lanes: ['8W', 'KP'], perks: ['doomsayer 8'] })
    expect([sees(state), sees(state, 1)]).toEqual([['-', 'K doomsayer', null], ['-', 'K doomsayer', null]])
  })
})

describe('Spellsword', () => {
  const ready = (you: Side = {}, them: Side = {}) => tomes(tomes(table({ lanes: ['8W', '3C'], perks: ['spellsword 8'], mana: { red: 3, blue: 3, white: 3 }, ...you }, { lanes: ['KC', 'KP'], mana: { red: 3, blue: 3, white: 3 }, ...them }), 'holybolt'), 'holybolt', 1)
  const power = (state: WarotState, seat = 0, lane = 0) => warot.viewFor(state, seat).players[seat].lanes[lane]!.numbers!.attack
  it('has 4 more attack after a spell of its owner, until the end of that turn', () => {
    const state = ready()
    expect(power(state)).toBe(8)
    const cast = act(state, spell('holybolt', 0))
    expect([power(cast), power(cast, 0, 1)]).toEqual([12, 3])
    expect(warot.viewFor(cast, 1).players[0].sparks).toBe(true)
    expect(power(pass(cast))).toBe(8)
    expect(lastFight(act(cast, attack(0, 1))).sides[0].numbers?.attack).toBe(12)
  })
  it('and after a rival’s spell, for its owner’s next turn', () => {
    const cast = act(pass(ready()), { type: 'cast', seat: 1, tome: 'holybolt', at: [{ seat: 0, lane: 1 }] })
    const mine = pass(cast)
    expect([mine.turn, power(mine)]).toEqual([0, 12])
    expect(power(pass(mine))).toBe(8)
  })
  it('once, however many spells there were, and it is over with the round', () => {
    const both = act(pass(act(ready(), spell('holybolt', 0))), { type: 'cast', seat: 1, tome: 'holybolt', at: [{ seat: 0, lane: 1 }] })
    expect(power(pass(both))).toBe(12)
    const over = seen(act(tomes(table({ lanes: ['KS'], mana: { blue: 2 } }, { lanes: ['3C'] }), 'holybolt'), spell('holybolt', 0), attack(0, 0)))
    expect([over.phase, over.players.map(({ sparks }) => sparks)]).toEqual(['roundEnd', [undefined, undefined]])
  })
})

describe('Parry', () => {
  const at = (target: number, them: Side) => lastFight(act(table({ lanes: ['9P', '3C'], perks: ['parry 9'] }, them), attack(0, target))).sides[0]
  it('has 3 more attack against the rival card with the highest attack, and only against that one', () => {
    expect(at(1, { lanes: ['8C', '10C', '5W'] }).numbers).toMatchObject({ attack: 12, changes: [{ from: { perk: { id: 'parry' } }, attack: 3, against: true }] })
    expect(at(0, { lanes: ['8C', '10C', '5W'] }).numbers).toMatchObject({ attack: 9, changes: [] })
  })
  it('all of them count when several have the most, and a Joker does not', () => {
    for (const target of [0, 1]) expect(at(target, { lanes: ['10C', '10W', '5W'] }).numbers?.attack).toBe(12)
    expect(at(1, { lanes: ['J1', '5C'] }).numbers?.attack).toBe(12)
  })
  it('goes by what the attack is now, not by the card', () => {
    const them: Side = { lanes: ['7C', '10W'], marks: [{ effects: [{ spell: 'charge', attack: 4, defense: 0 }] }] }
    expect([at(0, them).numbers?.attack, at(1, them).numbers?.attack]).toEqual([12, 9])
  })
  it('works from the hand as well, and does nothing against a shield', () => {
    const shot = act(table({ lanes: ['3C'], hand: ['9P'], perks: ['ranged 9'], mana: { red: 1 } }, { lanes: ['8C'] }), useHand('0-1', 0))
    expect(lastFight(shot).sides[0].numbers?.attack).toBe(7)
    expect(at(0, { lanes: ['8C'], marks: [{ shield: 20 }] }).numbers?.attack).toBe(9)
  })
})

describe('Intel', () => {
  const asking = act(table({ lanes: ['2W', '3S'], perks: ['intel 2'] }, { lanes: ['KC', '3C'] }), use(0, 'two'))
  const offered = () => (asking.pending?.type === 'choice' ? asking.pending.cards! : [])
  it('shows two different cards to its owner, and the 2 becomes the one they pick', () => {
    expect(asking.pending).toMatchObject({ type: 'choice', what: 'intel', on: 'offer', about: 0, canSkip: false, options: [{ card: '0' }, { card: '1' }] })
    expect(offered()[0]).not.toEqual(offered()[1])
    for (const [at, one] of offered().entries()) {
      const state = act(asking, { type: 'choose', seat: 0, at: { card: String(at) } })
      expect(state.players[0].lanes[0]).toMatchObject({ card: one, marks: { two: card('2W') } })
      expect(state.turn).toBe(1)
    }
    expect(warot.viewFor(asking, 0).pending).toMatchObject({ cards: offered() })
  })
  it('the other player only learns that a 2 was used', () => {
    for (const seat of [1, WATCHER]) {
      expect(warot.viewFor(asking, seat).pending).toEqual({ type: 'choice', seat: 0, what: null, on: 'mine', about: null, options: [], canSkip: false, shown: [], during: null })
      const after = warot.viewFor(act(asking, { type: 'choose', seat: 0, at: { card: '1' } }), seat)
      expect(after.log.at(-2)).toMatchObject({ type: 'ability', ability: 'two', became: null })
      expect(after.players[0].lanes[0]!.card).toBeNull()
    }
  })
  it('has to be answered with one of the two', () => {
    for (const at of [null, { card: '2' }, { lane: 0 }]) expect(warot.applyAction(asking, { type: 'choose', seat: 0, at }).ok).toBe(false)
  })
  it('both are drawn like the one before: every card from 3 to Ace turns up in both places', () => {
    const all = Array.from({ length: 400 }, (_, seed) => act(table({ lanes: ['2W'], perks: ['intel 2'] }, { lanes: ['KC'] }, seed + 1), use(0, 'two')).pending).flatMap((pending) => (pending?.type === 'choice' ? [pending.cards!] : []))
    for (const at of [0, 1]) {
      const ranks = new Set(all.map((cards) => 'rank' in cards[at] && cards[at].rank))
      expect([ranks.size, ranks.has('2')]).toEqual([12, false])
    }
    expect(all.every(([a, b]) => JSON.stringify(a) !== JSON.stringify(b))).toBe(true)
  })
  it('a question that was open in a game from before is over without harm', () => {
    const task = { do: 'intel' as const, seat: 0, perk: { key: 'intel', id: 'intel' as const, ranks: ['2' as const] } }
    const old: WarotState = { ...asking, tasks: [{ do: 'endTurn' }], pending: { type: 'choice', seat: 0, what: 'intel', on: 'theirs', about: null, options: [{ lane: 0 }, { lane: 1 }], canSkip: true, shown: [], task } }
    for (const at of [null, { lane: 1 }]) expect(act(old, { type: 'choose', seat: 0, at }).turn).toBe(1)
  })
})
