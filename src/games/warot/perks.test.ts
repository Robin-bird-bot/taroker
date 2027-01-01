import { describe, expect, it } from 'vitest'
import { PERKS as TEXTS } from '../../data'
import { PERKS } from './perks'
import { warot } from './rules'
import { PERK_IDS } from './state'
import { act, attack, card, lanesOf, lastFight, names, pair, pass, refuse, seen, table, use, type Side } from './testing'

/** Your 7 of Swords in the left lane with this perk, against an 8 of Cups. */
const seven = (perk: string, more: Side = {}, them: Side = {}) =>
  table({ lanes: ['7S', '3P'], perks: [`${perk} 7`], ...more }, { lanes: ['8C', '9C', 'QC'], ...them })
const mana = (state: ReturnType<typeof table>, seat: number) => state.players[seat].mana

it('every perk in the data has an effect, and the other way round', () => {
  // Shrug Off has its words already, and joins together with the spells.
  expect(TEXTS.map(({ id }) => id).filter((id) => id !== 'shrug-off').sort()).toEqual([...PERK_IDS].sort())
  expect(Object.keys(PERKS).sort()).toEqual([...PERK_IDS].sort())
})

describe('perks that only change numbers', () => {
  it.each([
    ['strong', [9, 7]],
    ['bloodthirsty', [11, 5]],
    ['glass-cannon', [14, 0]],
    ['sturdy', [7, 9]],
    ['hefty', [5, 11]],
    ['shield', [7, 2]],
    ['overcharge', [10, 7]],
    ['leech', [10, 7]],
    ['armor-piercing', [7, 7]],
  ])('%s makes a 7 into %j', (perk, expected) => {
    expect(pair(seven(perk), 0, 0)).toEqual(expected)
    // Only its own rank, and only its owner.
    expect(pair(seven(perk), 0, 1)).toEqual(perk === 'leech' ? [3, 1] : [3, 3])
    expect(pair(table({ lanes: ['7S'] }, { lanes: ['8C'], perks: [`${perk} 7`] }), 0, 0)).toEqual([7, 7])
  })
  it('decide the fight: 7 with Strong beats 8 with 9 attack', () => {
    const state = act(seven('strong'), attack(0, 0))
    expect(names(state.players[1].lost)).toEqual(['cups-8'])
    expect(lastFight(state)).toMatchObject({ winner: 'attacker', why: 'numbers', sides: [{ numbers: { start: 7, attack: 9 } }, { numbers: { start: 8, defense: 8 } }] })
  })
  it('a perk for two numbers works on both', () => {
    const state = table({ lanes: ['7S', '9S', '4S'], perks: ['strong 7 9'] }, { lanes: ['8C'] })
    expect([0, 1, 2].map((lane) => pair(state, 0, lane))).toEqual([[9, 7], [11, 9], [4, 4]])
  })
  it('never go below 0, and say so in the changes', () => {
    const state = table({ lanes: ['4S'], perks: ['shield 4'] }, { lanes: ['8C'] })
    expect(pair(state, 0, 0)).toEqual([4, 0])
    expect(warot.viewFor(state, 0).players[0].lanes[0]!.numbers!.changes).toMatchObject([
      { from: { perk: { id: 'shield' } }, defense: -5 },
      { from: { by: 'floor' }, defense: 1 },
    ])
  })
})

describe('Glass Cannon', () => {
  it('counts after everything else: an 8 with Strength is 9, so 18 attack', () => {
    expect(pair(table({ lanes: ['8S'], tarots: ['strength'], perks: ['glass-cannon 8'] }, { lanes: ['8C'] }), 0, 0)).toEqual([18, 0])
  })
  it('also takes the defense that a Bolster next to it gives', () => {
    expect(pair(table({ lanes: ['8S', '5C'], perks: ['glass-cannon 8', 'bolster 5'] }, { lanes: ['8C'] }), 0, 0)).toEqual([18, 0])
  })
})

describe('Bolster and Leech', () => {
  it('Bolster gives the cards on both sides +2 defense, not itself', () => {
    const state = table({ lanes: ['6S', '5C', '9S'], perks: ['bolster 5'] }, { lanes: ['8C'] })
    expect([0, 1, 2].map((lane) => pair(state, 0, lane))).toEqual([[6, 8], [5, 5], [9, 11]])
  })
  it('Bolster does nothing over an empty lane or from the hand', () => {
    const state = table({ lanes: ['5C', null, '9S'], hand: ['5W'], perks: ['bolster 5'] }, { lanes: ['8C'] })
    expect(pair(state, 0, 2)).toEqual([9, 9])
  })
  it('two Bolsters around a card add up', () => {
    expect(pair(table({ lanes: ['5C', '9S', '5W'], perks: ['bolster 5'] }, { lanes: ['8C'] }), 0, 1)).toEqual([9, 13])
  })
  it('Leech takes 2 defense from the card to its right, and nothing without one or with a Joker there', () => {
    const state = (right: string | null) => table({ lanes: ['3S', '7S', right], perks: ['leech 7'] }, { lanes: ['8C'] })
    expect([0, 1, 2].map((lane) => pair(state('9S'), 0, lane))).toEqual([[3, 3], [10, 7], [9, 7]])
    expect(pair(state(null), 0, 1)).toEqual([7, 7])
    expect(pair(state('J1'), 0, 1)).toEqual([7, 7])
  })
  it('a Leech and a Bolster on either side of a card cancel out', () => {
    expect(pair(table({ lanes: ['7S', '9S', '5C'], perks: ['leech 7', 'bolster 5'] }, { lanes: ['8C'] }), 0, 1)).toEqual([9, 9])
  })
})

describe('Armor Piercing', () => {
  it('fights the card behind the shield, which keeps its shield if it lives', () => {
    const shielded = { lanes: ['3C', 'QC'], marks: [{ shield: 9 }, { shield: 9 }] }
    expect(names(act(seven('armor-piercing', {}, shielded), attack(0, 0)).players[1].lost)).toEqual(['cups-3'])
    const lost = act(seven('armor-piercing', {}, shielded), attack(0, 1))
    expect(names(lost.players[0].lost)).toEqual(['swords-7'])
    expect(lost.players[1].lanes[1]!.marks).toEqual({ shield: 9 })
  })
})

describe('Rallying Cry', () => {
  const dying = seen(act(seven('rallying-cry', { hand: ['4S'] }), attack(0, 0)))
  it('gives all your cards +4 attack on your next turn only', () => {
    expect(pair(dying, 0, 1)).toEqual([3, 3])
    const mine = pass(dying)
    expect([pair(mine, 0, 1), pair(mine, 0, 'swords-4'), pair(mine, 1, 0)]).toEqual([[7, 3], [8, 4], [8, 8]])
    expect(pair(pass(mine), 0, 1)).toEqual([3, 3])
  })
  it('works at once when the card dies on the other player’s turn, and two do not add up', () => {
    let state = table({ lanes: ['7S', '7P', '3P'], perks: ['rallying-cry 7'] }, { lanes: ['8C', '9C', 'QC'] })
    state = seen(act({ ...state, turn: 1 }, attack(0, 0, 1)))
    expect(pair(state, 0, 2)).toEqual([7, 3])
    // The second one dies during that turn. It works on the next one.
    state = pass(seen(act(state, attack(1, 2))))
    expect(pair(state, 0, 2)).toEqual([7, 3])
    expect(state.players[0].rally).toMatchObject({ now: true })
  })
})

describe('Mine', () => {
  const start = seven('mine', { mana: { red: 2, blue: 1 } })
  const armed = act(start, use(0, 'mine'))
  it('costs 2 red mana, takes no turn and works once per turn', () => {
    expect(armed.turn).toBe(0)
    expect(mana(armed, 0)).toEqual({ red: 0, blue: 1, white: 0 })
    expect(armed.players[0].lanes[0]!.marks).toEqual({ armed: true })
    const two = table({ lanes: ['7S', '7P'], perks: ['mine 7'], mana: { red: 4 } }, { lanes: ['8C'] })
    expect(refuse(act(two, use(0, 'mine')), use(1, 'mine'))).toBe('It works once per turn.')
    expect(refuse(pass(pass(act(two, use(0, 'mine')))), use(0, 'mine'))).toBe('It is armed already.')
    expect(refuse(seven('mine', { mana: { red: 1, blue: 3 } }), use(0, 'mine'))).toBe('You need more mana.')
  })
  it('is a secret: the other player’s view is the same apart from the mana', () => {
    const view = (state: typeof start) => ({ ...warot.viewFor(state, 1), players: null })
    expect(JSON.stringify(view(armed))).toBe(JSON.stringify(view(start)))
    expect(JSON.stringify(warot.viewFor(armed, 1))).not.toContain('"armed":true')
    expect(warot.viewFor(armed, 0).log.at(-1)).toMatchObject({ type: 'armed', card: card('7S') })
  })
  it('kills the card that kills it', () => {
    const state = act(pass(armed), attack(2, 0, 1))
    expect(state.players.map(({ lost }) => names(lost))).toEqual([['swords-7'], ['cups-Q']])
    expect(lastFight(state)).toMatchObject({ winner: 'attacker', mine: true })
    expect(lastFight(state).lost).toHaveLength(2)
  })
  it('does nothing when its card dies attacking, lives, or falls to Lash Out', () => {
    const own = act(armed, attack(0, 0))
    expect([names(own.players[0].lost), names(own.players[1].lost)]).toEqual([['swords-7'], []])
    const lives = act(pass(act(seven('mine', { mana: { red: 2 } }, { lanes: ['4C'] }), use(0, 'mine'))), attack(0, 0, 1))
    expect(lives.players[0].lanes[0]!.marks).toEqual({ armed: true })
    const bolt = act({ ...armed, players: [{ ...armed.players[0], lanes: [armed.players[0].lanes[0], null, null] }, seven('sturdy', {}, { lanes: ['6C'], perks: ['lash-out 6'], mana: { white: 4 } }).players[1]], turn: 1 }, use(0, 'lash-out', 1))
    expect([names(bolt.players[0].lost), names(bolt.players[1].lost)]).toEqual([['swords-7'], []])
  })
})

describe('Shield', () => {
  it('puts a 5 shield in front of the card when it is put in play, not in the hand', () => {
    const state = seven('shield', { lanes: ['3P'], hand: ['7S'] })
    expect(state.players[0].hand[0].marks).toBeUndefined()
    const down = act(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 1 })
    expect(down.players[0].lanes[1]!.marks).toEqual({ shield: 5 })
    expect(warot.viewFor(down, 1).players[0].lanes[1]).toMatchObject({ card: null, shield: 5, shieldFrom: null })
  })
  const behind = (value: number, attacker: string) => act(table({ lanes: [attacker, '3S'] }, { lanes: ['2C', '3C'], marks: [{ shield: value }] }), attack(0, 0))
  it('takes the whole attack. A weaker one does nothing, an equal or stronger one breaks it', () => {
    expect(behind(5, '4S').players[1].lanes[0]).toMatchObject({ card: card('2C'), marks: { shield: 5 } })
    for (const attacker of ['5S', 'KS']) {
      const state = behind(5, attacker)
      expect(state.players[1].lanes[0]).toEqual({ key: '1-0', card: card('2C') })
      expect(state.players.map(({ lost }) => lost)).toEqual([[], []])
      expect(lastFight(state)).toMatchObject({ winner: null, why: 'shield', shield: { value: 5, broke: true } })
    }
  })
  it('gives both sides mana, and never tells the attacker what is behind it', () => {
    const state = behind(5, 'KS')
    expect([mana(state, 0), mana(state, 1)]).toEqual([{ red: 1, blue: 0, white: 0 }, { red: 0, blue: 1, white: 0 }])
    const view = warot.viewFor(state, 0)
    expect(view.pending).toMatchObject({ shown: [{ seat: 0 }] })
    expect(view.log.at(-1)).toMatchObject({ sides: [{ card: card('KS') }, { card: null, numbers: null }] })
    // The King lived and turned back over, so the other player's log does not name it any more.
    expect(warot.viewFor(state, 1).log.at(-1)).toMatchObject({ sides: [{ card: null, numbers: null, again: true }, { card: card('2C') }] })
  })
})

describe('Guardian', () => {
  it('gives the other cards in play a 3 shield when it dies, and never lowers a shield', () => {
    const state = act(seven('guardian', { lanes: ['7S', '3P', '4P'], hand: ['9S'], marks: [{}, {}, { shield: 5 }] }), attack(0, 0))
    expect(state.players[0].lanes.map((held) => held?.marks?.shield)).toEqual([undefined, 3, 5])
    expect(state.players[0].hand[0].marks).toBeUndefined()
    expect(warot.viewFor(state, 0).players[0].lanes[1]!.shieldFrom).toMatchObject({ id: 'guardian' })
  })
})

describe('Curse', () => {
  it('takes 4 attack from the card that kills it, for the round, and adds up', () => {
    let state = act(seven('curse'), attack(0, 0))
    expect(pair(state, 1, 0)).toEqual([4, 8])
    state = table({ lanes: ['7S', '7P', '3P'], perks: ['curse 7'] }, { lanes: ['8C'] })
    state = seen(act({ ...state, turn: 1 }, attack(0, 0, 1)))
    expect(pair(state, 1, 0)).toEqual([4, 8])
    // An 8 with 4 attack no longer beats a 7. It still beats one that attacks it.
    state = seen(act(state, attack(1, 0)))
    expect(pair(state, 1, 0)).toEqual([0, 8])
  })
})

describe('Transmute', () => {
  it('makes the mana from its own fights white', () => {
    const attacking = act(seven('transmute'), attack(0, 0))
    expect([mana(attacking, 0), mana(attacking, 1)]).toEqual([{ red: 0, blue: 0, white: 1 }, { red: 0, blue: 1, white: 0 }])
    const defending = act({ ...seven('transmute'), turn: 1 }, attack(0, 0, 1))
    expect(mana(defending, 0)).toEqual({ red: 0, blue: 0, white: 1 })
  })
  it('stays blue behind a shield, because white would tell the attacker what is there', () => {
    const state = act({ ...seven('transmute', { marks: [{ shield: 5 }] }), turn: 1 }, attack(0, 0, 1))
    expect(mana(state, 0)).toEqual({ red: 0, blue: 1, white: 0 })
  })
})

describe('Lash Out', () => {
  const lash = (them: Side) => act(seven('lash-out', { mana: { red: 1, blue: 1 } }, { lanes: [null], ...them }), use(0, 'lash-out'))
  it('hits a card with 10 attack for 1 red and 1 blue, and nobody earns mana', () => {
    const state = lash({ lanes: ['9C'] })
    expect(names(state.players[1].lost)).toEqual(['cups-9'])
    expect([mana(state, 0), mana(state, 1)]).toEqual([{ red: 0, blue: 0, white: 0 }, { red: 0, blue: 0, white: 0 }])
    expect(state.players[0].lanes[0]).not.toBeNull()
    expect(seen(state).phase).toBe('roundEnd')
  })
  it('does not kill a card with 10 defense or more, but always a Joker', () => {
    expect(lash({ lanes: ['10C'] }).players[1].lost).toEqual([])
    expect(names(lash({ lanes: ['J2'] }).players[1].lost)).toEqual(['joker-2'])
  })
  it('only hits the shield if there is one', () => {
    const state = lash({ lanes: ['3C'], marks: [{ shield: 9 }] })
    expect(state.players[1].lanes[0]).toEqual({ key: '1-0', card: card('3C') })
    expect(warot.viewFor(state, 0).log.at(-1)).toMatchObject({ how: 'lash-out', shield: { broke: true }, sides: [{}, { card: null }] })
  })
  it('picks any of their cards, takes the turn, and does not show which card threw it', () => {
    const hits = new Set(Array.from({ length: 40 }, (_, seed) => {
      const state = act(table({ lanes: ['7S'], perks: ['lash-out 7'], mana: { white: 2 } }, { lanes: ['KC', 'KS', 'KP'] }, seed), use(0, 'lash-out'))
      return lastFight(state).sides[1].lane
    }))
    expect(hits.size).toBe(3)
    const state = lash({ lanes: ['10C', '10S'] })
    expect(seen(state).turn).toBe(1)
    expect(warot.viewFor(state, 1).log.at(-1)).toMatchObject({ perk: { id: 'lash-out' }, sides: [{ card: null }, {}] })
    expect(refuse(seven('lash-out', { mana: { red: 3 } }), use(0, 'lash-out'))).toBe('You need more mana.')
  })
})

describe('Scout', () => {
  it('lives when it loses an attack, with 1 attack and 2 defense less each time', () => {
    let state = seen(act(seven('scout'), attack(0, 0)))
    expect(state.players[0].lost).toEqual([])
    expect(pair(state, 0, 0)).toEqual([6, 5])
    expect(lastFight(state)).toMatchObject({ winner: 'defender', scout: true, lost: [] })
    state = seen(act(pass(state), attack(0, 0)))
    expect(pair(state, 0, 0)).toEqual([5, 3])
  })
  it('lives after "both die" too, and the other card does not', () => {
    const state = act(seven('scout', {}, { lanes: ['7P', '9C'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' })
    expect(state.players.map(({ lost }) => names(lost))).toEqual([[], ['pentagrams-7']])
    expect(pair(state, 0, 0)).toEqual([6, 5])
  })
  it('dies like any other card when it is attacked, and lives through a Mine', () => {
    expect(names(act({ ...seven('scout'), turn: 1 }, attack(0, 0, 1)).players[0].lost)).toEqual(['swords-7'])
    const mined = act(seven('scout', {}, { lanes: ['3C'], perks: ['mine 3'], marks: [{ armed: true }] }), attack(0, 0))
    expect(mined.players[0].lost).toEqual([])
    expect(lastFight(mined).mine).toBeUndefined()
  })
})

describe('Infinite', () => {
  it('goes back to the hand with 2 less each time, until it has nothing left', () => {
    let state = act(seven('infinite', { lanes: ['5S', '3P'], perks: ['infinite 5'] }), attack(0, 0))
    expect(state.players[0].lost).toEqual([])
    expect(pair(state, 0, 'swords-5')).toEqual([3, 3])
    expect(lastFight(state).lost).toMatchObject([{ card: card('5S'), lost: true, back: true }])
    for (const expected of [[1, 1], null]) {
      state = pass(seen(state))
      state = pass(act(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 0 }))
      state = act(state, attack(0, 0))
      if (expected) expect(pair(state, 0, 'swords-5')).toEqual(expected)
    }
    expect(names(state.players[0].lost)).toEqual(['swords-5'])
  })
  it('loses the round when it was the last card in play', () => {
    const state = seen(act(seven('infinite', { lanes: ['7S'] }), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: 1 })
    expect(names(state.players[0].lost)).toEqual(['swords-7'])
    expect(state.players[0].lost[0].marks).toBeUndefined()
  })
})

describe('Overcharge', () => {
  it('is +3 on your first turn with it, then swaps every turn of yours', () => {
    let state = seven('overcharge', { lanes: ['3P'], hand: ['7S'] })
    state = act(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 0 + 1 })
    const attacks: number[] = []
    for (let turn = 0; turn < 3; turn++) {
      state = pass(state)
      attacks.push(pair(state, 0, 1)![0])
      state = pass(state)
    }
    expect(attacks).toEqual([10, 4, 10])
  })
})

describe('Necromancer', () => {
  it('swaps places with the top card of your discard, for 1 red mana and the turn', () => {
    const state = act(seven('necromancer', { mana: { red: 1 }, lost: ['4C', 'KS'] }), use(0, 'necromancer'))
    expect(lanesOf(state, 0)).toEqual(['swords-K', 'pentagrams-3', '-'])
    expect(names(state.players[0].lost)).toEqual(['cups-4', 'swords-7'])
    expect(state.turn).toBe(1)
    expect(refuse(seven('necromancer', { mana: { red: 1 } }), use(0, 'necromancer'))).toBe('Your discard pile is empty.')
  })
  it('puts the card in play, so one with the Shield perk gets its shield', () => {
    const state = act(seven('necromancer', { perks: ['necromancer 7', 'shield 9'], mana: { white: 1 }, lost: ['9S'] }), use(0, 'necromancer'))
    expect(state.players[0].lanes[0]).toMatchObject({ card: card('9S'), marks: { shield: 5 } })
  })
})

describe('Avenger', () => {
  it('gets +1 attack each time another card of yours in play dies', () => {
    const state = act(seven('avenger', { hand: ['7P'] }), attack(1, 0))
    expect(pair(state, 0, 0)).toEqual([8, 7])
    expect(pair(state, 0, 'pentagrams-7')).toEqual([7, 7])
    expect(pair(act(seven('avenger', { lanes: ['7S', '9S'] }), attack(1, 0)), 0, 0)).toEqual([7, 7])
  })
})

describe('Warm Up', () => {
  it('changes for every turn of yours in the hand, and keeps it in play', () => {
    let state = seven('warm-up', { lanes: ['3P'], hand: ['7S'] })
    state = pass(pass(state))
    expect(pair(state, 0, 'swords-7')).toEqual([8, 6])
    state = pass(pass(state))
    state = act(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 1 })
    expect(pair(state, 0, 1)).toEqual([9, 5])
    expect(pair(pass(pass(pass(state))), 0, 1)).toEqual([9, 5])
  })
})

describe('Manic', () => {
  it('gets +1 attack for every white mana you have right now', () => {
    expect(pair(seven('manic', { mana: { red: 1, white: 3 } }), 0, 0)).toEqual([10, 7])
    expect(pair(seven('manic', { mana: { red: 4 } }), 0, 0)).toEqual([7, 7])
  })
})
