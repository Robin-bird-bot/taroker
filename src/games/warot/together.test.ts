import { describe, expect, it } from 'vitest'
import { logFor } from './log'
import { NORMAL } from './settings'
import { legalActions, warot } from './rules'
import { QUIET_TURNS, type WarotState } from './state'
import { act, asked, attack, card, choose, everyCard, lanesOf, lastFight, names, pair, pass, playCard, refuse, seen, table, use, useHand, useTarot, type Side } from './testing'

const lost = (state: WarotState) => state.players.map((player) => names(player.lost))
/** The same table with the other player to move. */
const theirs = (state: WarotState): WarotState => ({ ...state, turn: 1 })

describe('a Lamb, a Mine, Backup and Counter in one fight', () => {
  // Their Jack kills your armed 7. The Mine kills the Jack back. Both sides have a Lamb, and something to do when they die.
  const side = (more: Side): Side => ({ perks: ['lamb 5', 'mine 7', 'backup J', 'counter 10'], ...more })
  const start = (attacker = 'JS') =>
    act(
      theirs(table(side({ lanes: ['7S', '5C', '9S'], marks: [{ armed: true }, { lamb: true }], hand: ['KC'] }), side({ lanes: [attacker, '5S', '4S'], marks: [{}, { lamb: true }], hand: ['QS'] }))),
      attack(0, 0, 1),
    )
  it('asks the one that is attacked first, and a saved card does not explode', () => {
    const asking = start()
    expect(asked(asking)).toEqual([0, 'lamb', [1]])
    const saved = seen(act(asking, choose(1)))
    expect([lost(saved), lanesOf(saved, 0)]).toEqual([[['cups-5'], []], ['swords-7', '-', 'swords-9']])
    expect(saved.players[0].lanes[0]!.marks).toEqual({ armed: true })
    expect([saved.turn, saved.pending]).toEqual([0, null])
  })
  it('then the Mine goes off, and the Lamb on the other side may take that', () => {
    const second = act(start(), choose(null))
    expect(asked(second)).toEqual([1, 'lamb', [1]])
    const state = act(second, choose(1, 1))
    expect(lastFight(state)).toMatchObject({ mine: true, winner: 'attacker', lost: [{ seat: 0, lane: 0 }, { seat: 1, lane: 1, instead: 0 }] })
    expect([lost(state), lanesOf(state, 1)]).toEqual([[['swords-7'], ['swords-5']], ['swords-J', '-', 'swords-4']])
  })
  it('without Lambs both die, and Backup comes after that', () => {
    let state = act(start(), choose(null), choose(null, 1))
    expect([lost(state), lastFight(state).mine]).toEqual([[['swords-7'], ['swords-J']], true])
    state = seen(state)
    expect(asked(state)).toEqual([1, 'backup', ['1-3']])
    state = act(state, choose('1-3', 1))
    expect([lanesOf(state, 1), state.turn, state.pending]).toEqual([['swords-Q', 'swords-5', 'swords-4'], 0, null])
  })
  it('a Counter by the card the Mine killed can still be answered by a Lamb', () => {
    let state = seen(act(start('10S'), choose(null), choose(null, 1)))
    expect(asked(state)).toEqual([1, 'counter', [1, 2]])
    state = act(state, choose(2, 1))
    expect(asked(state)).toEqual([0, 'lamb', [1]])
    state = act(state, choose(1))
    expect(lastFight(state).how).toBe('counter')
    expect([lost(state), lanesOf(state, 0)]).toEqual([[['swords-7', 'cups-5'], ['swords-10']], ['-', '-', 'swords-9']])
  })
})

describe('Relentless', () => {
  const start = (them: Side) => seen(act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['7C', '4C'], ...them }), attack(0, 0)))
  it('meets the card that Backup put down', () => {
    let state = start({ hand: ['3C'], perks: ['backup 7'] })
    expect(asked(state)).toEqual([1, 'backup', ['1-2']])
    state = act(state, choose('1-2', 1))
    expect(asked(state)).toEqual([0, 'relentless', [0, 1]])
    expect(lost(act(state, choose(0)))[1]).toEqual(['cups-7', 'cups-3'])
  })
  it('stops when a Counter killed the Jack, when a Lamb died instead, and when a Mine took it along', () => {
    let state = act(start({ lanes: ['7C', '4C'], perks: ['counter 7'], tarots: ['lovers'], marks: [{ effects: [] }] }), choose(null, 1))
    expect(asked(state)).toEqual([0, 'relentless', [1]])
    state = start({ lanes: ['10C', '4C', '4S'], perks: ['counter 10'] })
    const weak = { ...state, players: [{ ...state.players[0], lanes: [{ ...state.players[0].lanes[0]!, marks: { effects: [{ perk: { key: 'p', id: 'poisoner' as const, ranks: ['A' as const] }, attack: 0, defense: -6 }] } }, null, null] }, state.players[1]] }
    expect(seen(act(weak, choose(0, 1)))).toMatchObject({ phase: 'roundEnd', winner: 1 })
    const lamb = act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['7C', '4C'], marks: [{}, { lamb: true }] }), attack(0, 0), choose(1, 1))
    expect([lost(lamb)[1], seen(lamb).turn]).toEqual([['cups-4'], 1])
    const mined = act(table({ lanes: ['JS', '3S'], perks: ['relentless J'] }, { lanes: ['7C', '4C'], marks: [{ armed: true }], perks: ['mine 7'] }), attack(0, 0))
    expect(seen(mined).turn).toBe(1)
  })
  it('can only go on to the card that taunts', () => {
    expect(asked(start({ lanes: ['7C', '4C', '3C'], marks: [{ taunting: true }, {}, { taunting: true }] }))).toEqual([0, 'relentless', [2]])
  })
})

describe('copies', () => {
  const shape: Side = { lanes: ['7W', '3P'], hand: ['5P', 'KS'], perks: ['shapeshifter 7', 'infinite 5'], mana: { white: 4 } }
  const copied = act(table(shape, { lanes: ['8C', '9C'] }), use(0, 'shapeshifter'), choose('0-2'))
  it('a copy of an Infinite comes back to the hand as itself', () => {
    const state = act(copied, attack(0, 0, 1))
    expect([names(state.players[0].hand), names(state.players[0].lost)]).toEqual([['pentagrams-5', 'swords-K', 'wands-7'], []])
    expect(state.players[0].hand[2].marks).toEqual({ deaths: 1 })
  })
  it('the winner of a round gets the real card back', () => {
    const state = seen(act(pass(act(table(shape, { lanes: ['8C'] }), use(0, 'shapeshifter'), choose('0-3'))), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: 0 })
    expect(names(state.players[0].deck)).toContain('wands-7')
    expect(names(state.players[0].deck).filter((name) => name === 'swords-K')).toHaveLength(1)
  })
  it('a copy that swaps places with the Necromancer’s discard goes there as itself', () => {
    const start = table({ ...shape, hand: ['6P'], perks: ['shapeshifter 7', 'necromancer 6'], lost: ['QC'] }, { lanes: ['8C'] })
    const state = act(pass(act(start, use(0, 'shapeshifter'), choose('0-2'))), use(0, 'necromancer'))
    expect([lanesOf(state, 0)[0], lost(state)[0]]).toEqual(['cups-Q', ['wands-7']])
  })
  it('a copy of a 2 that changes turns back into the real card all the same', () => {
    const start = table({ ...shape, hand: ['2S'], perks: ['shapeshifter 7'] }, { lanes: ['KC', '9C'] })
    let state = act(pass(act(start, use(0, 'shapeshifter'), choose('0-2'))), use(0, 'two'))
    expect(lanesOf(state, 0)[0]).not.toBe('swords-2')
    expect(state.players[0].lanes[0]!.marks).toMatchObject({ was: card('7W') })
    state = pass(pass(state))
    expect(lanesOf(state, 0)[0]).toBe('wands-7')
  })
  it('a Taunt, a bomb and a shield stay when a copy turns back', () => {
    const start = table({ ...shape, hand: ['3C'], perks: ['shapeshifter 7', 'taunt 3'] }, { lanes: ['KC', '9C'], hand: ['4C'] })
    let state = act(pass(act(start, use(0, 'shapeshifter'), choose('0-2'))), use(0, 'taunt'))
    expect(pair(state, 0, 0)).toEqual([3, 10])
    state = pass(pass(state))
    expect([lanesOf(state, 0)[0], pair(state, 0, 0)]).toEqual(['wands-7', [7, 14]])
    expect(warot.viewFor(state, 1).players[0].lanes[0]).toMatchObject({ card: card('7W'), taunting: true, open: true })
  })
  it('a Knight’s Queen works as a Queen, dies as herself, and can call the next Knight', () => {
    let state = seen(act(theirs(table({ lanes: ['QP', '3S'], hand: ['9C', '8C'], perks: ['knight Q'], mana: { white: 4 } }, { lanes: ['KC', '4S'] })), attack(0, 0, 1)))
    state = act(state, choose('0-2'))
    state = act(state, playCard('0-2', 0))
    state = seen(act(state, attack(0, 0, 1)))
    expect(lost(state)[0]).toEqual(['pentagrams-Q', 'cups-9'])
    expect(asked(state)).toEqual([0, 'knight', ['0-3']])
  })
})

describe('perks that change the same number', () => {
  it('Trickster uses a neighbour’s defense, and Unyielding still comes on top of that', () => {
    const state = act(table({ lanes: ['JW'], tarots: [], perks: ['trickster J'] }, { lanes: ['3C', '8C'], perks: ['unyielding 8'] }), attack(0, 1))
    expect(lastFight(state).sides[1].numbers).toMatchObject({ start: 8, defense: 9 })
  })
  it('The Fool’s luck comes after Theft', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { numbers } = lastFight(act(table({ lanes: ['8W'], tarots: ['fool'], perks: ['theft 8'] }, { lanes: ['KC', '9C'] }, seed), attack(0, 1))).sides[0]
      const luck = numbers!.changes.find(({ from }) => from.by === 'tarot')?.attack ?? 0
      expect(numbers!.attack).toBe(13 + luck)
    }
  })
  it('Linked uses its own Trap neighbour, Supportive and Bolster together', () => {
    const state = table({ lanes: ['7C', '9C', 'KC'], perks: ['linked 7', 'trap 9', 'supportive K'] }, { lanes: ['3C'] })
    expect([pair(state, 0, 0), pair(state, 0, 1)]).toEqual([[7, 16], [9, 16]])
  })
  it('Inspiring, Tyrant and Sore Loser add up, and Glass Cannon comes last', () => {
    const state = table({ lanes: ['8P', 'KP', '3S'], hand: ['QS'], perks: ['glass-cannon 8', 'tyrant K', 'inspiring Q'] }, { lanes: ['3C'] })
    // 8 + 1 for the Queen - 1 for the King + 8 defense.
    expect(pair(state, 0, 0)).toEqual([16, 0])
  })
  it('a Tank gets the attack of a Prepared, Bodyguard or Shield Pack shield', () => {
    const state = act(table({ lanes: ['5C'], hand: ['3P'], perks: ['shield-pack 3', 'tank 5'], mana: { blue: 2 } }, { lanes: ['3C'] }), useHand('0-1', 0))
    expect(pair(state, 0, 0)).toEqual([15, 5])
  })
  it('nothing goes below 0, and every fight adds up', () => {
    const state = act(table({ lanes: ['4W', '3S'], perks: ['theft 4'], marks: [{ effects: [{ perk: { key: 'c', id: 'curse', ranks: ['4'] }, attack: -4, defense: 0 }] }] }, { lanes: ['2C', '5C'], perks: ['demoralizing Q'] }), attack(0, 1))
    for (const { numbers } of lastFight(state).sides) {
      expect(numbers!.changes.reduce((sum, { attack }) => sum + attack, numbers!.start)).toBe(numbers!.attack)
      expect(numbers!.attack).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('what counts as killed by a card', () => {
  const deadly: Side = { lanes: ['7W', '3C'], perks: ['curse 7', 'poisoner A'] }
  it('Death and a Time Bomb do not: no Curse, no Mine, but Counter works', () => {
    const reaped = useTarot(table({ lanes: ['4S', '5S'], tarots: ['death'], mana: { red: 2 } }, deadly), 'death', 0)
    expect(pair(reaped, 0, 1)).toEqual([5, 5])
    const bombs = act(table({ lanes: ['3S', '9S'], perks: ['time-bomb 3'] }, { lanes: ['7W', '6C'], marks: [{ armed: true }], perks: ['counter 6', 'mine 7'], hand: ['KC'], deck: ['4C', '5C'] }), use(0, 'time-bomb'))
    let state = seen(pass(bombs))
    expect(lost(state)).toEqual([['swords-3'], ['wands-7', 'cups-6']])
    expect(asked(state)).toEqual([1, 'counter', [1]])
    state = seen(act(state, choose(null, 1)))
    expect([state.phase, state.winner]).toEqual(['roundEnd', 0])
  })
  it('a Counter and a Ranged card do, and can be cursed', () => {
    const ranged = act(table({ lanes: ['3S'], hand: ['9S'], perks: ['ranged 9'], mana: { red: 1 } }, { lanes: ['6C', '4C'], perks: ['curse 6'] }), useHand('0-1', 0))
    expect(pair(ranged, 0, 'swords-9')).toEqual([5, 9])
  })
  it('a card that a Lamb saved was not killed: no Curse, and Sanguine does not grow', () => {
    const state = act(table({ lanes: ['JP'], perks: ['sanguine J'] }, { lanes: ['7W', '4C'], marks: [{}, { lamb: true }], perks: ['curse 7'] }), attack(0, 0), choose(1, 1))
    expect(pair(state, 0, 0)).toEqual([11, 11])
    expect(lost(state)).toEqual([[], ['cups-4']])
  })
  it('a Lamb can take the place of a card that a Tarot or a bomb kills', () => {
    const start = useTarot(table({ lanes: ['4S', '5S'], tarots: ['death'], mana: { red: 2 } }, { lanes: ['KC', '3C'], marks: [{}, { lamb: true }] }), 'death', 0)
    expect(asked(start)).toEqual([1, 'lamb', [1]])
    expect(lost(act(start, choose(1, 1)))).toEqual([['swords-4'], ['cups-3']])
    const bomb = act(table({ lanes: ['3S', '9S'], perks: ['time-bomb 3'] }, { lanes: ['9C', 'KC'], marks: [{}, { lamb: true }] }), use(0, 'time-bomb'))
    const state = act(pass(bomb), choose(1, 1))
    expect([lost(state)[1], seen(state).turn]).toEqual([['cups-K'], 0])
  })
})

describe('Guardian', () => {
  it('Guardian gives a shield to whoever is still there', () => {
    const state = seen(act(theirs(table({ lanes: ['7W', '6C', '5S'], hand: ['KS'], perks: ['backup 7', 'guardian 6', 'kamikaze A'] }, { lanes: ['8C'] })), attack(0, 1, 1)))
    expect(state.players[0].lanes.map((held) => held?.marks?.shield)).toEqual([3, undefined, 3])
  })
})

describe('The Chariot', () => {
  const start = (them: Side, more: Side = {}) => act(table({ lanes: ['KS', '3S'], tarots: ['chariot'], ...more }, them), attack(0, 0))
  it('asks once, at the end of the turn, and never when the round is over', () => {
    expect(seen(start({ lanes: ['3C', '4C'] })).pending).toEqual({ type: 'shuffle', seat: 0 })
    expect(seen(start({ lanes: ['3C'] }))).toMatchObject({ phase: 'roundEnd', pending: null })
    let state = seen(start({ lanes: ['3C', '4C', '5C'] }, { lanes: ['JS', '3S'], perks: ['relentless J'] }))
    state = seen(act(state, choose(1)))
    state = act(state, choose(null))
    expect(state.pending?.type).toBe('shuffle')
    expect(act(state, { type: 'shuffle', seat: 0, yes: false }).turn).toBe(1)
  })
  it('does not give away the new order', () => {
    const views = new Set(Array.from({ length: 12 }, (_, seed) => {
      const state = act(seen({ ...start({ lanes: ['3C', '4C'] }, { lanes: ['KS', '3S', '9P'] }), seed }), { type: 'shuffle', seat: 0, yes: true })
      return JSON.stringify(warot.viewFor(state, 1))
    }))
    expect(views.size).toBe(1)
  })
})

describe('asking for a draw', () => {
  const start = table({ lanes: ['KS'], hand: ['4S'] }, { lanes: ['3C'], hand: ['5C'] })
  const ask = (state: WarotState, seat: number, on = true) => act(state, { type: 'askDraw', seat, on })
  it('ends the round for nobody once both do, also during the other player’s turn', () => {
    const one = ask(start, 1)
    expect(one).toMatchObject({ phase: 'playing', turn: 0 })
    expect(warot.viewFor(one, 0).players[1].asksDraw).toBe(true)
    const state = ask(one, 0)
    expect(state).toMatchObject({ phase: 'roundEnd', winner: null })
    // The cards in play are lost, and the hands are kept.
    expect(lost(state)).toEqual([['swords-K'], ['cups-3']])
    expect(state.players.map(({ hand }) => names(hand))).toEqual([['swords-4'], ['cups-5']])
    expect(state.log.at(-1)).toMatchObject({ type: 'roundEnd', winner: null, draw: 'asked' })
    expect(state.players.map(({ asksDraw, sore }) => [asksDraw, sore])).toEqual([[false, false], [false, false]])
  })
  it('fills the hands that were kept up to 7 for the next round, and no card is lost on the way', () => {
    const many = table({ lanes: ['KS'], hand: ['4S', '5S'] }, { lanes: ['3C'], hand: ['3P', '4P', '5P', '6P', '7P', '8P', '9P', '10P'] })
    const over = ask(ask(many, 1), 0)
    let state = act(over, { type: 'nextRound' })
    for (let i = 0; i < 40 && state.phase === 'between'; i++) state = act(state, legalActions(state, warot.waitingFor(state)[0])[0])
    expect(state.phase).toBe('placing')
    const [mine, rivals] = state.players.map(({ hand }) => names(hand))
    expect(mine.slice(0, 2)).toEqual(['swords-4', 'swords-5'])
    // There is no limit to a hand, so whoever kept more than 7 draws nothing.
    expect([mine.length, rivals.length]).toEqual([Math.min(7, 2 + over.players[0].deck.length), 8])
    const keys = (of: WarotState, seat: number) => everyCard(of, seat).map(({ key }) => key).sort()
    for (const seat of [0, 1]) expect(keys(state, seat)).toEqual(keys(many, seat))
  })
  it('does not end the game for someone who still has cards in their hand', () => {
    const last = (hand: string[]) => ask(ask(table({ lanes: ['KS'], hand, deck: [] }, { lanes: ['3C'] }), 1), 0)
    expect(last(['4S'])).toMatchObject({ phase: 'roundEnd', champion: null })
    expect(last([])).toMatchObject({ phase: 'gameOver', champion: 1 })
  })
  it('takes off what happened to the cards that are kept', () => {
    const plainly = table({ lanes: ['KS'], hand: ['4S'] }, { lanes: ['3C'] })
    const glowing = { ...plainly, players: plainly.players.map((player) => ({ ...player, hand: player.hand.map((held) => ({ ...held, marks: { glowing: true as const } })) })) }
    expect(ask(ask(glowing, 1), 0).players[0].hand.map(({ marks }) => marks)).toEqual([undefined])
  })
  it('can be taken back, and waits until nothing is being shown or asked', () => {
    expect(ask(ask(ask(start, 1), 1, false), 0).phase).toBe('playing')
    expect(refuse(start, { type: 'askDraw', seat: 0, on: false })).toBe('Nothing would change.')
    const looking = ask(ask(act(table({ lanes: ['KS'] }, { lanes: ['3C', '4C'] }), attack(0, 0)), 0), 1)
    expect(looking.pending?.type).toBe('look')
    expect(seen(looking)).toMatchObject({ phase: 'roundEnd', winner: null })
  })
})

describe('a round that goes nowhere', () => {
  // Two shields that nobody can break, and nothing left to draw or play.
  const start = table({ lanes: ['3S'], deck: [], marks: [{ shield: 9 }] }, { lanes: ['3P'], deck: [], marks: [{ shield: 9 }] })
  const turn = (state: WarotState) => seen(act(state, attack(0, 0, state.turn)))
  it(`ends after ${QUIET_TURNS} turns without a death, and nobody wins it`, () => {
    let state = start
    for (let i = 0; i < QUIET_TURNS - 1; i++) state = turn(state)
    expect(state).toMatchObject({ phase: 'playing', quiet: QUIET_TURNS - 1 })
    expect(turn(state)).toMatchObject({ phase: 'gameOver', champion: null, winner: null })
    expect(turn(state).log.at(-1)).toMatchObject({ draw: 'quiet' })
  })
  it('starts counting again when a card dies, and not before everything is played', () => {
    let state = table({ lanes: ['3S', 'KS'], deck: [], marks: [{ shield: 9 }] }, { lanes: ['3P', '4P'], deck: [], marks: [{ shield: 9 }] })
    state = turn(turn(state))
    expect(state.quiet).toBe(2)
    expect(seen(act(state, attack(1, 1))).quiet).toBe(0)
    expect(turn(table({ lanes: ['3S'], deck: [], hand: ['4S'], marks: [{ shield: 9 }] }, { lanes: ['3P'], deck: [], marks: [{ shield: 9 }] })).quiet).toBe(0)
  })
})

describe('The Devil', () => {
  const given = (name: string) => useTarot(table({ lanes: ['3S'], hand: [name, '4S'], tarots: ['devil'] }, { lanes: ['3C'] }), 'devil', '0-1')
  it('gives 4 red mana for a Jack, Queen or King, and 2 for anything else', () => {
    expect(['JC', 'QC', 'KC', 'AC', '10C', 'J1'].map((name) => given(name).players[0].mana.red)).toEqual([4, 4, 4, 2, 2, 2])
    expect(NORMAL.mana).toBe(4)
    expect(given('KC')).toMatchObject({ turn: 0 })
    expect(refuse(given('KC'), { type: 'useTarot', seat: 0, tarot: 'devil' })).toBe('It works once per turn.')
  })
})

describe('the log', () => {
  const start = table({ lanes: ['8S', '4S'], perks: ['mage-hunter 8'] }, { lanes: ['KC', '9C'], perks: ['sturdy K'] })
  it('forgets a card of theirs that lived, with everything that would give it away', () => {
    const fought = act(start, attack(0, 0))
    const [mine, theirsRead] = [0, 1].map((you) => warot.viewFor(fought, you).log.at(-1))
    // Your 8 died. That it had +6 because of the other card's perk is left out.
    expect(mine).toMatchObject({ why: null, winner: 'defender', sides: [{ card: card('8S'), numbers: { attack: 8, changes: [] } }, { card: null, numbers: null, perks: [], again: true }] })
    expect(theirsRead).toMatchObject({ why: 'numbers', sides: [{ card: card('8S'), numbers: { attack: 14 } }, { card: card('KC'), numbers: { defense: 15 } }] })
  })
  it('names a card that everyone can still see', () => {
    const glowing = act(table({ lanes: ['8S', '4S'] }, { lanes: ['QC'], marks: [{ glowing: true }], tarots: ['sun'] }), attack(0, 0))
    expect(warot.viewFor(glowing, 0).log.at(-1)).toMatchObject({ why: 'numbers', sides: [{}, { card: card('QC'), open: true }] })
  })
  it('never says that it was a tie, or a miss that hides who is there', () => {
    const tie = act(table({ lanes: ['9S', '4S'] }, { lanes: ['9P'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'stay' })
    const read = logFor(tie.log.at(-1)!, 0)
    expect(read).toMatchObject({ winner: null, why: null })
    expect(read).not.toHaveProperty('tie')
  })
})

it('no card is lost or copied by any of the perks used here', () => {
  const start = table({ lanes: ['7W', '6S', 'JW'], hand: ['AW', '3P', '9C', 'KS'], perks: ['shapeshifter 7', 'subterfuge A', 'shield-pack 3', 'devouring J'], mana: { white: 4 } }, { lanes: ['8C', '9P'] })
  const keys = (state: WarotState) => everyCard(state, 0).map(({ key }) => key).sort()
  let state = act(start, useHand('0-3', 1), use(2, 'devouring'), choose('0-1'))
  state = act(state, use(0, 'shapeshifter'), choose('0-6'))
  expect(keys(state)).toEqual(keys(start))
  expect(keys(seen(act(state, attack(0, 0, 1))))).toEqual(keys(start))
})
