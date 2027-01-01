import { describe, expect, it } from 'vitest'
import { isJoker } from '../../engine/cards'
import { warot } from './rules'
import { act, asked, attack, card, choose, lanesOf, lastFight, names, pair, pass, perk, playCard, refuse, seen, table, use, useHand, useTarot, type Side } from './testing'

const mana = (state: ReturnType<typeof table>, seat = 0) => state.players[seat].mana
const lost = (state: ReturnType<typeof table>) => state.players.map((player) => names(player.lost))
const view = (state: ReturnType<typeof table>, seat = 1) => JSON.stringify(warot.viewFor(state, seat))
/** Keys in tests are the seat and a number: lanes first, then the hand. */

describe('Ranged', () => {
  const start = (them: Side = {}, more: Side = {}) => table({ lanes: ['3S', '3C', '3P'], hand: ['9S'], perks: ['ranged 9'], mana: { red: 1 }, ...more }, { lanes: ['6C', '8C', '7P'], ...them })
  it('attacks from the hand for 1 red mana with 2 less attack, also when all lanes are full, and takes the turn', () => {
    const state = act(start(), useHand('0-3', 0))
    expect(lost(state)).toEqual([[], ['cups-6']])
    expect(lastFight(state)).toMatchObject({ how: 'ranged', winner: 'attacker', sides: [{ lane: 'hand', numbers: { start: 9, attack: 7 } }, {}] })
    expect(names(state.players[0].hand)).toEqual(['swords-9'])
    expect(seen(state).turn).toBe(1)
  })
  it('earns no mana, but the card it attacks does', () => {
    const state = act(start(), useHand('0-3', 0))
    expect([mana(state), mana(state, 1)]).toEqual([{ red: 0, blue: 0, white: 0 }, { red: 0, blue: 1, white: 0 }])
  })
  it('does not die when it loses, nor to a Mine, and a tie does nothing', () => {
    expect(names(act(start(), useHand('0-3', 1)).players[0].hand)).toEqual(['swords-9'])
    const mined = act(start({ perks: ['mine 6'], marks: [{ armed: true }] }), useHand('0-3', 0))
    expect([lost(mined), lastFight(mined).mine]).toEqual([[[], ['cups-6']], undefined])
    const tie = act(start(), useHand('0-3', 2))
    expect(tie.pending?.type).toBe('look')
    expect([lost(tie), lastFight(tie)]).toMatchObject([[[], []], { winner: 'tie', tie: 'stay' }])
  })
  it('hits a shield, and needs mana, a target and the perk', () => {
    expect(act(start({ marks: [{ shield: 7 }] }), useHand('0-3', 0)).players[1].lanes[0]!.marks).toBeUndefined()
    expect(act(start({ marks: [{ shield: 8 }] }), useHand('0-3', 0)).players[1].lanes[0]!.marks).toEqual({ shield: 8 })
    expect(refuse(start({}, { mana: { blue: 3 } }), useHand('0-3', 0))).toBe('You need more mana.')
    expect(refuse(start({}, { perks: [] }), useHand('0-3', 0))).toBe('That card cannot do that.')
    expect(refuse(start({ lanes: ['6C', null, '7P'] }), useHand('0-3', 1))).toBe('It cannot be used on that.')
  })
  it('turns back over in the hand, so the log only names it to its owner', () => {
    const state = seen(act(start(), useHand('0-3', 0)))
    const fight = (seat: number) => warot.viewFor(state, seat).log.find(({ type }) => type === 'fight')
    expect(fight(1)).toMatchObject({ how: 'ranged', sides: [{ card: null, numbers: null, again: true }, { card: card('6C') }] })
    expect(fight(0)).toMatchObject({ sides: [{ card: card('9S') }, { card: card('6C') }] })
  })
})

describe('Ambush', () => {
  it('has +3 attack for its first attack, win or lose, and then stays revealed', () => {
    const start = table({ lanes: ['6S', '3P'], perks: ['ambush 6'] }, { lanes: ['8C', '9C'] })
    expect(pair(start, 0, 0)).toEqual([9, 6])
    const state = act(start, attack(0, 0))
    expect(lost(state)).toEqual([[], ['cups-8']])
    expect(pair(state, 0, 0)).toEqual([6, 6])
    expect(warot.viewFor(seen(state), 1).players[0].lanes[0]).toMatchObject({ card: card('6S'), open: true, glowing: false })
  })
  it('is used up by a shield too, and cannot reveal a Hidden card', () => {
    const shield = act(table({ lanes: ['6S'], perks: ['ambush 6'] }, { lanes: ['8C'], marks: [{ shield: 12 }] }), attack(0, 0))
    expect(pair(shield, 0, 0)).toEqual([6, 6])
    const hidden = seen(act(table({ lanes: ['6S'], marks: [{ hidden: true }], perks: ['ambush 6'] }, { lanes: ['8C', '9C'] }), attack(0, 0)))
    expect(hidden.players[0].lanes[0]!.marks).toMatchObject({ sprung: true })
    expect(warot.viewFor(hidden, 1).players[0].lanes[0]).toMatchObject({ card: null, open: false })
  })
})

describe('Revolutionary, Unyielding and Mage Hunter', () => {
  it.each(['J', 'Q', 'K'])('Revolutionary gets +6 against a %s, and only in that fight', (rank) => {
    const state = act(table({ lanes: ['8S'], perks: ['revolutionary 8'] }, { lanes: [`${rank}C`, '3C'] }), attack(0, 0))
    expect(lastFight(state).sides[0].numbers).toMatchObject({ attack: 14 })
    expect(lost(state)[1]).toEqual([`cups-${rank}`])
    expect(pair(state, 0, 0)).toEqual([8, 8])
  })
  it('Revolutionary does nothing against an Ace, a number or a shield', () => {
    const at = (name: string, shield?: number) => lastFight(act(table({ lanes: ['8S'], perks: ['revolutionary 8'] }, { lanes: [name, '3C'], ...(shield && { marks: [{ shield }] }) }), attack(0, 0))).sides[0].numbers!.attack
    expect([at('AC'), at('9C'), at('KC', 10)]).toEqual([8, 8, 8])
  })
  it('Unyielding gets +6 defense against a Jack, Queen or King only', () => {
    const at = (name: string) => lastFight(act(table({ lanes: [name] }, { lanes: ['8C', '3C'], perks: ['unyielding 8'] }), attack(0, 0))).sides[1].numbers!.defense
    expect(['JS', 'QS', 'KS', 'AS', '10S'].map(at)).toEqual([14, 14, 14, 8, 8])
  })
  it('Mage Hunter gets +6 against a card with a perk, or one changed by the perk of another card', () => {
    const at = (them: Side) => lastFight(act(table({ lanes: ['8S'], perks: ['mage-hunter 8'] }, { lanes: ['KC', '3C'], ...them }), attack(0, 0))).sides[0].numbers!.attack
    expect(at({})).toBe(8)
    expect(at({ perks: ['supportive K'] })).toBe(14)
    expect(at({ perks: ['bolster 3'] })).toBe(14)
    // A Tarot is not a perk.
    expect(at({ tarots: ['emperor'] })).toBe(8)
  })
})

describe('Tank, Trap and Bodyguard', () => {
  it('Tank gets as much attack as its shield has now, from anywhere', () => {
    const state = table({ lanes: ['5C', '3P'], marks: [{ shield: 9 }], perks: ['tank 5'] }, { lanes: ['8C'] })
    expect(pair(state, 0, 0)).toEqual([14, 5])
    const hit = seen(act({ ...state, turn: 1, players: [state.players[0], table({}, { lanes: ['9C'] }).players[1]] }, attack(0, 0, 1)))
    expect(pair(hit, 0, 0)).toEqual([5, 5])
  })
  it('Trap has +5 defense until it is attacked, and then 5 below normal, face up', () => {
    const start = table({ lanes: ['8S', 'QS'] }, { lanes: ['7C', '3C'], perks: ['trap 7'] })
    expect(pair(start, 1, 0)).toEqual([7, 12])
    const state = seen(act(start, attack(0, 0)))
    expect(lost(state)).toEqual([['swords-8'], []])
    expect(pair(state, 1, 0)).toEqual([7, 2])
    expect(warot.viewFor(state, 0).players[1].lanes[0]).toMatchObject({ card: card('7C'), open: true })
  })
  it('Trap is not sprung by a Lash Out, nor by an attack that only hits its shield', () => {
    const lash = act(table({ lanes: ['7S'], perks: ['lash-out 7'], mana: { white: 2 } }, { lanes: ['7C'], perks: ['trap 7'] }), use(0, 'lash-out'))
    expect(pair(lash, 1, 0)).toEqual([7, 12])
    const shield = act(table({ lanes: ['3S'] }, { lanes: ['7C'], perks: ['trap 7'], marks: [{ shield: 9 }] }), attack(0, 0))
    expect(pair(shield, 1, 0)).toEqual([7, 12])
  })
  it('Bodyguard asks which other card gets a 5 shield, and does not ask with only one', () => {
    const start = table({ lanes: ['3S', null, '3P'], hand: ['7C'], perks: ['bodyguard 7'] }, { lanes: ['8C'] })
    const asking = act(start, playCard('0-2', 1))
    expect(asked(asking)).toEqual([0, 'bodyguard', [0, 2]])
    expect(refuse(asking, choose(null))).toBe('Pick one of those.')
    expect(refuse(asking, choose(1))).toBe('Pick one of those.')
    const state = act(asking, choose(2))
    expect(state.players[0].lanes.map((held) => held?.marks?.shield)).toEqual([undefined, undefined, 5])
    expect(state.turn).toBe(1)
    const one = act(table({ lanes: ['3S'], hand: ['7C'], perks: ['bodyguard 7'] }, { lanes: ['8C'] }), playCard('0-1', 1))
    expect([one.players[0].lanes[0]!.marks?.shield, one.turn]).toEqual([5, 1])
  })
  it('Bodyguard among the opening cards waits until everyone has put theirs down', () => {
    const placing = { ...table({ hand: ['7C', '3S', '4S'], perks: ['bodyguard 7'] }, { hand: ['8C', '9C', '10C'] }), phase: 'placing' as const, opening: [3, 3] }
    let state = act(placing, playCard('0-0', 0), playCard('0-1', 1), playCard('0-2', 2), playCard('1-0', 0, 1), playCard('1-1', 1, 1))
    expect([state.phase, state.pending]).toEqual(['placing', null])
    state = act(state, playCard('1-2', 2, 1))
    expect(asked(state)).toEqual([0, 'bodyguard', [1, 2]])
    state = act(state, choose(1))
    expect(state).toMatchObject({ phase: 'playing', turn: 0, pending: null })
    expect(state.players[0].lanes[1]!.marks).toMatchObject({ shield: 5 })
  })
})

describe('Linked', () => {
  const defense = (lanes: (string | null)[], more: Side = {}) => pair(table({ lanes, perks: ['linked 7'], ...more }, { lanes: ['8C'] }), 0, lanes.indexOf('7C'))![1]
  it('has the defense of the card next to it, higher or lower, and the lower of two', () => {
    expect(defense(['7C', 'KS'])).toBe(13)
    expect(defense(['7C', '3S'])).toBe(3)
    expect(defense(['KS', '7C', '9S'])).toBe(9)
  })
  it('has its own when it is alone, or only next to a Joker', () => {
    expect(defense(['7C', null, 'KS'])).toBe(7)
    expect(defense(['7C', 'J1'])).toBe(7)
  })
  it('uses the defense with everything that changes it, and gets no bonus of its own on top', () => {
    expect(defense(['7C', '9S', '5C'], { perks: ['linked 7', 'bolster 5'] })).toBe(11)
    expect(defense(['7C', '9S'], { perks: ['linked 7', 'sturdy 9'], tarots: ['strength'] })).toBe(12)
  })
  it('two next to each other use what the other one has by itself', () => {
    const state = table({ lanes: ['7C', '7S'], perks: ['linked 7'], tarots: ['strength'] }, { lanes: ['8C'] })
    expect([pair(state, 0, 0), pair(state, 0, 1)]).toEqual([[8, 8], [8, 8]])
  })
})

describe('Trickster and Theft', () => {
  const start = (perk: string, them: (string | null)[], target = 1) => lastFight(act(table({ lanes: ['8W'], perks: [`${perk} 8`] }, { lanes: them }), attack(0, target)))
  it('Trickster makes the other card use the defense next to it, higher or lower', () => {
    expect(start('trickster', ['3C', 'KC'])).toMatchObject({ winner: 'attacker', sides: [{ numbers: { attack: 8 } }, { numbers: { start: 13, defense: 3 } }] })
    expect(start('trickster', ['3C', 'KC'], 0)).toMatchObject({ winner: 'defender', sides: [{}, { numbers: { defense: 13 } }] })
  })
  it('Theft uses the attack next to the target, even when it is lower', () => {
    expect(start('theft', ['KC', '10C'])).toMatchObject({ winner: 'attacker', sides: [{ numbers: { start: 8, attack: 13 } }, { numbers: { defense: 10 } }] })
    expect(start('theft', ['2C', '4C'])).toMatchObject({ winner: 'defender', sides: [{ numbers: { attack: 2 } }, {}] })
  })
  it.each(['trickster', 'theft'])('%s does nothing next to nobody or a Joker', (perk) => {
    for (const them of [[null, '7C'], ['J1', '7C']]) expect(start(perk, them)).toMatchObject({ sides: [{ numbers: { attack: 8, changes: [] } }, { numbers: { defense: 7, changes: [] } }] })
  })
  it('between two cards it is a random one', () => {
    const used = new Set(Array.from({ length: 30 }, (_, seed) => lastFight(act(table({ lanes: ['8W'], perks: ['trickster 8'] }, { lanes: ['3C', '9C', 'KC'] }, seed), attack(0, 1))).sides[1].numbers!.defense))
    expect([...used].sort()).toEqual([13, 3])
  })
  it('do not change the cards for longer than the fight', () => {
    const state = act(table({ lanes: ['8W'], perks: ['theft 8'] }, { lanes: ['KC', '10C'] }), attack(0, 1))
    expect(pair(state, 0, 0)).toEqual([8, 8])
  })
})

describe('Counter', () => {
  const start = (us: Side = {}, them: Side = {}) => act({ ...table({ lanes: ['7W', '3P'], perks: ['counter 7'], ...us }, { lanes: ['8C', '6C'], ...them }), turn: 1 }, attack(0, 0, 1))
  it('strikes a card of your choice after it died, during the other player’s turn', () => {
    const asking = seen(start())
    expect(asked(asking)).toEqual([0, 'counter', [0, 1]])
    expect(warot.viewFor(asking, 1)).toMatchObject({ pending: { type: 'choice', seat: 0, what: null, about: null, options: [], shown: [{ card: card('7W'), lane: 'dead' }] }, actions: [] })
    const state = act(asking, choose(1))
    expect(lost(state)).toEqual([['wands-7'], ['cups-6']])
    expect(lastFight(state)).toMatchObject({ how: 'counter', mana: [], winner: 'attacker' })
    expect(seen(state)).toMatchObject({ turn: 0, pending: null })
  })
  it('may be skipped, and is dead whatever happens', () => {
    expect(act(seen(start()), choose(null)).turn).toBe(0)
    const loses = act(seen(start()), choose(0))
    expect(lost(loses)).toEqual([['wands-7'], []])
  })
  it('uses the numbers it had when it died', () => {
    // A pair with the Lovers makes both 11. Once it is dead they are no pair any more.
    const state = act(seen(start({ lanes: ['7W', '7S'], tarots: ['lovers'] }, { lanes: ['QC', '10C'] })), choose(1))
    expect(pair(state, 0, 1)).toEqual([7, 7])
    expect(lastFight(state)).toMatchObject({ winner: 'attacker', sides: [{ lane: 'dead', numbers: { attack: 11 } }, {}] })
  })
  it('works for the last card, and can save nothing but still take one with it', () => {
    const state = seen(act(seen(start({ lanes: ['7W'] }, { lanes: ['8C', '6C'] })), choose(1)))
    expect([state.phase, state.winner]).toEqual(['roundEnd', 1])
    const both = seen(act(seen(start({ lanes: ['7W'], perks: ['counter 7'] }, { lanes: ['8C'], tarots: ['strength'], marks: [{ effects: [{ perk: { key: 'x', id: 'poisoner', ranks: ['A'] }, attack: 0, defense: -6 }] }] })), choose(0)))
    expect([both.phase, both.winner]).toEqual(['roundEnd', null])
  })
  it('a Counter can answer a Counter', () => {
    let state = seen(start({}, { lanes: ['8C', '6C', '5C'], perks: ['counter 6'] }))
    state = seen(act(state, choose(1)))
    expect(asked(state)).toEqual([1, 'counter', [1]])
    state = seen(act(state, choose(1, 1)))
    expect(lost(state)).toEqual([['wands-7', 'pentagrams-3'], ['cups-6']])
    expect([state.phase, state.winner]).toEqual(['roundEnd', 1])
  })
})

describe('Backup', () => {
  const start = (us: Side = {}) => act({ ...table({ lanes: ['7W'], hand: ['KS', '7C'], perks: ['backup 7', 'shield 9'], ...us }, { lanes: ['8C', '6C'] }), turn: 1 }, attack(0, 0, 1))
  it('puts a card from the hand in its lane, which can save the round', () => {
    const asking = seen(start())
    expect(asked(asking)).toEqual([0, 'backup', ['0-1', '0-2']])
    const state = act(asking, choose('0-1'))
    expect([state.phase, lanesOf(state, 0)]).toEqual(['playing', ['swords-K', '-', '-']])
    expect(seen(act(asking, choose(null)))).toMatchObject({ phase: 'roundEnd', winner: 1 })
  })
  it('does not ask with an empty hand', () => expect(seen(start({ hand: [] })).phase).toBe('roundEnd'))
  it('counts as put in play, so the Shield perk works', () => {
    expect(act(seen(start({ hand: ['9S'] })), choose('0-1')).players[0].lanes[0]!.marks).toEqual({ shield: 5 })
  })
})

describe('Shapeshifter', () => {
  const start = table({ lanes: ['7W', '3P'], hand: ['KS', '5C', 'J1'], perks: ['shapeshifter 7', 'strong 5'], mana: { red: 1, blue: 1 } }, { lanes: ['QC', '9C', '9P'] })
  const asking = act(start, use(0, 'shapeshifter'))
  const copy = act(asking, choose('0-2'))
  it('becomes a copy of a card in the hand, which stays there, for 1 red and 1 blue and the turn', () => {
    expect(asked(asking)).toEqual([0, 'shapeshifter', ['0-2', '0-3']])
    expect(mana(asking)).toMatchObject({ red: 1, blue: 1 })
    expect(copy.players[0].lanes[0]).toMatchObject({ card: card('KS'), marks: { was: card('7W') } })
    expect([mana(copy), names(copy.players[0].hand), copy.turn]).toEqual([{ red: 0, blue: 0, white: 0 }, ['swords-K', 'cups-5', 'joker-1'], 1])
  })
  it('can be cancelled for free, and the turn goes on', () => expect(act(asking, choose(null))).toEqual(start))
  it('lasts for your next 2 turns, and then it is itself again', () => {
    const cards = [copy]
    for (let i = 0; i < 5; i++) cards.push(pass(cards.at(-1)!))
    expect(cards.map((state) => lanesOf(state, 0)[0])).toEqual(['swords-K', 'swords-K', 'swords-K', 'swords-K', 'wands-7', 'wands-7'])
    expect(cards[4].log.findLast(({ type }) => type === 'turnedBack')).toMatchObject({ seat: 0, from: card('KS'), into: card('7W') })
  })
  it('follows the perks of the card it copies', () => {
    const five = act(asking, choose('0-3'))
    expect(pair(five, 0, 0)).toEqual([7, 5])
    expect(warot.viewFor(pass(five), 0).abilities[0]).toEqual([])
  })
  it('is itself again when it dies', () => {
    const state = act(copy, attack(0, 1, 1), ...[])
    expect(lost(state)[0]).toEqual(['pentagrams-3'])
    const dead = act(act(asking, choose('0-3')), attack(0, 0, 1))
    expect(lost(dead)[0]).toEqual(['wands-7'])
    expect(lastFight(dead).lost).toMatchObject([{ card: card('5C') }])
  })
  it('does not show the other player what it copied, or that a card in the hand is the same', () => {
    expect(view(copy)).not.toContain('"K"')
    expect(warot.viewFor(copy, 1).log.at(-2)).toMatchObject({ type: 'perk', perk: { id: 'shapeshifter' }, lane: 0, cards: [{ card: null }, { card: null }] })
  })
})

describe('Lamb', () => {
  const start = table({ lanes: ['7P', 'KS', '4S'], perks: ['lamb 7'], mana: { blue: 1, red: 1 } }, { lanes: ['AC', '9C', '8C'] })
  const lamb = act(start, use(0, 'lamb'))
  it('costs 1 white or 2 of any mana, and the turn', () => {
    expect([mana(lamb), lamb.turn, pair(lamb, 0, 0)]).toEqual([{ red: 0, blue: 0, white: 0 }, 1, [7, 7]])
    const white = act(table({ lanes: ['7P', 'KS'], perks: ['lamb 7'], mana: { white: 1, red: 2 } }, { lanes: ['AC'] }), use(0, 'lamb'))
    expect(mana(white)).toEqual({ red: 2, blue: 0, white: 0 })
    expect(refuse(table({ lanes: ['7P', 'KS'], perks: ['lamb 7'], mana: { blue: 1 } }, { lanes: ['AC'] }), use(0, 'lamb'))).toBe('You need more mana.')
    expect(refuse(table({ lanes: ['7P'], perks: ['lamb 7'], mana: { white: 1 } }, { lanes: ['AC'] }), use(0, 'lamb'))).toBe('You have no other card in play.')
  })
  const asking = act(lamb, attack(0, 1, 1))
  it('may die in place of another card, which stays with its numbers', () => {
    expect(asked(asking)).toEqual([0, 'lamb', [0]])
    const state = act(asking, choose(0))
    expect([lost(state), lanesOf(state, 0)]).toEqual([[['pentagrams-7'], []], ['-', 'swords-K', 'swords-4']])
    expect(lastFight(state)).toMatchObject({ winner: 'attacker', lost: [{ lane: 0, instead: 1, card: card('7P') }] })
    // The other player sees it now.
    expect(warot.viewFor(state, 1).pending).toMatchObject({ type: 'look', shown: [{}, { lost: false }, { card: card('7P'), instead: 1 }] })
    expect(lost(act(asking, choose(null)))).toEqual([['swords-K'], []])
  })
  it('is a secret until then', () => {
    expect(warot.viewFor(lamb, 1).log.filter(({ type }) => type === 'perk')).toEqual([{ type: 'perk', seat: 0, perk: null, lane: null, cards: [] }])
    expect(view(lamb)).not.toContain('"lamb":true')
    expect(warot.viewFor(asking, 1).pending).toMatchObject({ type: 'choice', seat: 0, what: null, options: [], canSkip: false })
    // Skipping it leaves nothing in the log.
    const skipped = warot.viewFor(seen(act(asking, choose(null))), 1).log
    const never = warot.viewFor(seen(act({ ...lamb, players: [{ ...lamb.players[0], lanes: start.players[0].lanes }, lamb.players[1]] }, attack(0, 1, 1))), 1).log
    expect(skipped).toEqual(never)
  })
  it('is offered while the fight is still being shown, and only its owner is told what would kill the card', () => {
    const [mine, theirs] = [0, 1].map((seat) => warot.viewFor(asking, seat).pending)
    expect(mine).toMatchObject({ type: 'choice', what: 'lamb', during: { by: 'fight', from: { seat: 1, lane: 0, target: 1 } } })
    expect(theirs).toMatchObject({ type: 'choice', what: null, about: null, options: [], during: null })
  })
  it('does not die for itself or for another lamb', () => {
    expect(act(lamb, attack(2, 0, 1)).pending?.type).toBe('look')
  })
})

describe('Sore Loser', () => {
  it('gets +5 attack after a lost round, not after one nobody won', () => {
    const state = table({ lanes: ['7P'], perks: ['sore-loser 7'] }, { lanes: ['8C'] })
    expect(pair(state, 0, 0)).toEqual([7, 7])
    const sore = { ...state, players: [{ ...state.players[0], sore: true }, state.players[1]] }
    expect(pair(sore, 0, 0)).toEqual([12, 7])
    const over = seen(act(table({ lanes: ['3S'] }, { lanes: ['8C'] }), attack(0, 0)))
    expect(over.players.map((player) => player.sore)).toEqual([true, false])
    const draw = seen(act(table({ lanes: ['3S'] }, { lanes: ['3P'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' }))
    expect([draw.winner, draw.players.map((player) => player.sore)]).toEqual([null, [false, false]])
  })
})

describe('Aces', () => {
  it('Kamikaze takes the other card with it, only when the Ace attacks', () => {
    const state = act(table({ lanes: ['AS', '3S'], perks: ['kamikaze A'] }, { lanes: ['9C', '3C'] }), attack(0, 0))
    expect(lost(state)).toEqual([['swords-A'], ['cups-9']])
    expect(lastFight(state)).toMatchObject({ winner: 'defender', kamikaze: true })
    expect(lost(act({ ...table({ lanes: ['AS', '3S'], perks: ['kamikaze A'] }, { lanes: ['9C', '3C'] }), turn: 1 }, attack(0, 0, 1)))).toEqual([['swords-A'], []])
  })
  it('Kamikaze does nothing behind a shield', () => {
    expect(lost(act(table({ lanes: ['AS'], perks: ['kamikaze A'] }, { lanes: ['9C'], marks: [{ shield: 5 }] }), attack(0, 0)))).toEqual([[], []])
  })
  it('Cautious cannot be killed by an 8, 9 or 10, and both still get their mana', () => {
    const at = (name: string) => act(table({ lanes: [name] }, { lanes: ['AC', '3C'], perks: ['cautious A'] }), attack(0, 0))
    for (const name of ['8S', '9S', '10S']) {
      const state = at(name)
      expect([lost(state), mana(state), mana(state, 1)]).toEqual([[[], []], { red: 1, blue: 0, white: 0 }, { red: 0, blue: 1, white: 0 }])
      expect(lastFight(state)).toMatchObject({ winner: null, why: 'cautious' })
    }
    expect(lost(at('7S'))).toEqual([[], ['cups-A']])
    expect(lost(act(table({ lanes: ['AC'], perks: ['cautious A'] }, { lanes: ['9C'] }), attack(0, 0)))).toEqual([['cups-A'], []])
  })
  it('says why nobody died, unless a Hidden card was in the fight', () => {
    const spared = (marks: Side['marks'], seat: number) => {
      const { pending } = warot.viewFor(act(table({ lanes: ['9C'] }, { lanes: ['AC'], perks: ['cautious A'], marks }), attack(0, 0)), seat)
      return pending?.type === 'look' ? pending.spared : null
    }
    expect([spared([], 0), spared([], 1)]).toEqual(['cautious', 'cautious'])
    expect([spared([{ hidden: true }], 0), spared([{ hidden: true }], 1)]).toEqual([undefined, 'cautious'])
  })
  it('Subterfuge swaps an Ace in the hand with a 2 to 6 in play, for free', () => {
    const start = table({ lanes: ['6S', '7S', '9P'], marks: [{ shield: 3 }], hand: ['AW'], perks: ['subterfuge A', 'strong 6'] }, { lanes: ['KC'] })
    const state = act(start, useHand('0-3', 0))
    expect([lanesOf(state, 0), names(state.players[0].hand), state.turn]).toEqual([['wands-A', 'swords-7', 'pentagrams-9'], ['swords-6'], 0])
    expect(state.players[0].hand[0].marks).toBeUndefined()
    expect(refuse(start, useHand('0-3', 1))).toBe('It cannot be used on that.')
    expect(view(state)).not.toContain('"rank":"A"')
  })
  it.each<[string, Side['marks']]>([
    ['nothing on it', [{}]],
    ['a shield', [{ shield: 3 }]],
    ['a shield from a Hidden card', [{ shield: 5, shieldFrom: { perk: perk('bodyguard 8'), unseenBy: 1 } }]],
    ['a Taunt and a bomb', [{ taunting: true, bomb: perk('time-bomb 3') }]],
    ['a lamb', [{ lamb: true }]],
  ])('Subterfuge is a complete secret: the other player sees exactly the same before and after, with %s', (_, marks) => {
    const start = table({ lanes: ['3S', '7S'], marks, hand: ['AW', 'KS'], perks: ['subterfuge A'] }, { lanes: ['KC', '4C'], hand: ['5C'] })
    const state = act(start, useHand('0-2', 0))
    expect(lanesOf(state, 0)[0]).toBe('wands-A')
    expect(warot.viewFor(state, 1)).toEqual(warot.viewFor(start, 1))
    // Whoever did it still reads about it.
    expect(warot.viewFor(state, 0).log.at(-1)).toMatchObject({ type: 'perk', perk: { id: 'subterfuge' }, cards: [{ card: card('AW') }, { card: card('3S') }] })
  })
  it('Subterfuge on a card that lies face up leaves the Ace face up, and says nothing about it', () => {
    for (const marks of [{ revealed: true }, { glowing: true }] as const) {
      const start = table({ lanes: ['5C', '7S'], marks: [marks], hand: ['AW'], perks: ['subterfuge A'] }, { lanes: ['KC'] })
      const state = act(start, useHand('0-2', 0))
      const [before, after] = [start, state].map((each) => warot.viewFor(each, 1))
      expect(before.players[0].lanes[0]?.card).toEqual(card('5C'))
      expect(after.players[0].lanes[0]).toMatchObject({ card: card('AW'), open: true, glowing: false })
      expect({ ...after, players: null }).toEqual({ ...before, players: null })
      expect(after.players[0].cardsInHand).toBe(1)
    }
  })
  it('a perk nobody hears about stays a secret when the card is Hidden as well', () => {
    const start = table({ lanes: ['KS'], marks: [{ hidden: true }], hand: ['4S'], perks: ['mighty K'], mana: { white: 4 } }, { lanes: ['3C'] })
    expect(warot.viewFor(act(start, use(0, 'mighty')), 1).log).toEqual(warot.viewFor(start, 1).log)
  })
  it('Poisoner takes 6 defense from the card that kills it, for the round', () => {
    const state = seen(act({ ...table({ lanes: ['AP', '3S'], perks: ['poisoner A'] }, { lanes: ['9C'] }), turn: 1 }, attack(0, 0, 1)))
    expect(pair(state, 1, 0)).toEqual([9, 3])
    expect(pair(pass(pass(pass(state))), 1, 0)).toEqual([9, 3])
  })
})

describe('Jacks', () => {
  it('Relentless may attack again after every kill, until it does not kill', () => {
    let state = seen(act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['3C', '4C', 'QC'] }), attack(0, 0)))
    expect(asked(state)).toEqual([0, 'relentless', [1, 2]])
    state = seen(act(state, choose(1)))
    expect(asked(state)).toEqual([0, 'relentless', [2]])
    state = act(state, choose(2))
    expect(lost(state)).toEqual([['swords-J'], ['cups-3', 'cups-4']])
    const stop = act(seen(act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['3C', '4C', 'QC'] }), attack(0, 0))), choose(null))
    expect(stop.turn).toBe(1)
    expect(seen(act(table({ lanes: ['JS'], perks: ['relentless J'] }, { lanes: ['3C', '4C'], marks: [{ shield: 2 }] }), attack(0, 0))).turn).toBe(1)
  })
  it('Commander sends a number card at a different target for 1 blue mana, first the card and then the target', () => {
    const start = table({ lanes: ['JC', '9S', 'KP'], perks: ['commander J'], mana: { blue: 1 } }, { lanes: ['3C', '4C', 'QC'] })
    let state = seen(act(start, attack(0, 0)))
    expect(asked(state)).toEqual([0, 'commander', [1]])
    state = act(state, choose(1))
    expect([asked(state), mana(state).blue]).toEqual([[0, 'commander', [1, 2]], 1])
    state = act(state, choose(1))
    expect([lost(state)[1], mana(state).blue]).toEqual([['cups-3', 'cups-4'], 0])
    expect(seen(state).turn).toBe(1)
  })
  it('Commander works when the Jack died, but not at the same target, and not without mana', () => {
    const died = seen(act(table({ lanes: ['JC', '9S'], perks: ['commander J'], mana: { blue: 1 } }, { lanes: ['KC', '4C'] }), attack(0, 0)))
    expect(lost(died)[0]).toEqual(['cups-J'])
    expect(asked(act(died, choose(1)))).toEqual([0, 'commander', [1]])
    expect(seen(act(table({ lanes: ['JC', '9S'], perks: ['commander J'], mana: { blue: 1 } }, { lanes: ['KC'] }), attack(0, 0))).turn).toBe(1)
    expect(seen(act(table({ lanes: ['JC', '9S'], perks: ['commander J'] }, { lanes: ['3C', '4C'] }), attack(0, 0))).turn).toBe(1)
  })
  it('Devouring gives half the strength of a card in the hand, rounded up, and adds up over turns', () => {
    const start = (hand: string[]) => act(table({ lanes: ['JW', '3S'], hand, perks: ['devouring J', 'strong 5'], mana: { red: 4 } }, { lanes: ['3C', '4C'] }), use(0, 'devouring'))
    const gained = (name: string) => pair(act(start([name]), choose('0-2')), 0, 0)
    expect(['4S', '10S', 'KS', '5S', 'AS', 'J1'].map(gained)).toEqual([[13, 13], [16, 16], [18, 18], [14, 14], [12, 12], [12, 12]])
    let state = act(start(['4S', '10S']), choose('0-2'))
    expect([mana(state).red, state.turn, lost(state)[0]]).toEqual([3, 0, ['swords-4']])
    expect(refuse(state, use(0, 'devouring'))).toBe('It works once per turn.')
    state = act(pass(pass(state)), use(0, 'devouring'), choose('0-3'))
    expect(pair(state, 0, 0)).toEqual([18, 18])
    expect(act(start(['4S']), choose(null)).players[0]).toMatchObject({ mana: { red: 4 }, used: [] })
  })
  it('Sanguine grows with every kill, attacking or defending', () => {
    let state = seen(act(table({ lanes: ['JP'], perks: ['sanguine J'] }, { lanes: ['3C', '4C', '5C'] }), attack(0, 0)))
    expect(pair(state, 0, 0)).toEqual([12, 10])
    state = seen(act(state, attack(1, 0, 1)))
    expect(pair(state, 0, 0)).toEqual([13, 9])
  })
})

describe('Queens', () => {
  it('Inspiring and Beloved work from the hand, once, with 1 more for every suit among the Queens', () => {
    const at = (hand: string[], perks = ['inspiring Q']) => [0, 1, 2].map((lane) => pair(table({ lanes: ['5S', '5C', '5W'], hand, perks }, { lanes: ['3C'] }), 0, lane))
    expect(at(['QS'])).toEqual([[7, 5], [6, 5], [6, 5]])
    expect(at(['QS', 'QC'])).toEqual([[7, 5], [7, 5], [6, 5]])
    expect(at(['QC'], ['beloved Q'])).toEqual([[5, 6], [5, 7], [5, 6]])
    expect(at([])).toEqual([[5, 5], [5, 5], [5, 5]])
  })
  it('Demoralizing takes 3 attack from the rival’s cards in play for 2 of their turns', () => {
    let state = act(table({ lanes: ['3S'], hand: ['QW'], perks: ['demoralizing Q'] }, { lanes: ['9C', '2C'], hand: ['KC'] }), playCard('0-1', 1))
    const attacks: (number | undefined)[] = [pair(state, 1, 0)?.[0]]
    expect([pair(state, 1, 0), pair(state, 1, 1), pair(state, 1, 'cups-K')]).toEqual([[6, 9], [0, 2], [13, 13]])
    for (let i = 0; i < 4; i++) attacks.push(pair((state = pass(state)), 1, 0)![0])
    // Their first turn, yours, their second turn, and then it is over.
    expect(attacks).toEqual([6, 6, 6, 9, 9])
  })
  it('Knight may turn an 8, 9 or 10 in the hand into a Queen for the round, for 2 blue mana', () => {
    const start = (blue: number) => seen(act({ ...table({ lanes: ['QP', '3S'], hand: ['9C', '7C'], perks: ['knight Q', 'strong 9'], mana: { blue } }, { lanes: ['KC'] }), turn: 1 }, attack(0, 0, 1)))
    expect(asked(start(2))).toEqual([0, 'knight', ['0-2']])
    const state = act(start(2), choose('0-2'))
    expect(state.players[0].hand[0]).toMatchObject({ card: card('QC'), marks: { was: card('9C') } })
    // The Queen that died earned 1 blue mana herself.
    expect(mana(state).blue).toBe(1)
    expect(start(0).turn).toBe(0)
    expect(view(state)).not.toContain('"rank":"9"')
    const over = seen(act(state, attack(1, 0)))
    expect(over.players[0].lost.map(({ card: { ...one } }) => ('rank' in one ? one.rank : ''))).toEqual(['Q', '3', '9', '7'])
  })
})

describe('Kings', () => {
  it('Mighty gets +1 attack for every card of its suit in the hand, for this turn', () => {
    const start = table({ lanes: ['KS', '3S'], hand: ['4S', '5S', '6C', 'J1'], perks: ['mighty K'], mana: { red: 4 } }, { lanes: ['3C'] })
    const state = act(start, use(0, 'mighty'))
    expect([pair(state, 0, 0), state.turn, mana(state).red]).toEqual([[15, 13], 0, 2])
    expect(pair(pass(state), 0, 0)).toEqual([13, 13])
    expect(warot.viewFor(state, 1).log).toEqual(warot.viewFor(start, 1).log)
    expect(refuse(table({ lanes: ['KS'], hand: ['4C'], perks: ['mighty K'], mana: { red: 4 } }, { lanes: ['3C'] }), use(0, 'mighty'))).toBe('You have no card of its suit in your hand.')
  })
  it('Supportive has 3 less attack and gives your other cards 2 defense', () => {
    const state = table({ lanes: ['KC', '3S', null], hand: ['5S'], perks: ['supportive K'] }, { lanes: ['3C'] })
    expect([pair(state, 0, 0), pair(state, 0, 1), pair(state, 1, 0), pair(state, 0, 'swords-5')]).toEqual([[10, 13], [3, 5], [3, 3], [5, 5]])
  })
  it('Tyrant has 1 more attack, and takes 1 from every other card of its suit in play', () => {
    const state = table({ lanes: ['KP', '3P', '3S'], hand: ['5P'], perks: ['tyrant K'] }, { lanes: ['9P', '9C'] })
    expect([pair(state, 0, 0), pair(state, 0, 1), pair(state, 0, 2), pair(state, 1, 0), pair(state, 1, 1), pair(state, 0, 'pentagrams-5')]).toEqual([[14, 13], [2, 3], [3, 3], [8, 9], [9, 9], [5, 5]])
  })
  it('Tyrant on a face-down King does not tell the other player why their card is weaker', () => {
    const state = table({ lanes: ['KP'], perks: ['tyrant K'] }, { lanes: ['9P', '9C'] })
    expect(warot.viewFor(state, 1).players[1].lanes[0]!.numbers).toMatchObject({ attack: 8, changes: [{ from: { by: 'unseen' }, attack: -1 }] })
    expect(view(state)).not.toContain('"id":"tyrant","ranks":["K"]},"attack"')
  })
  it('Organize lets every card attack the one across from it, from left to right, for 2 blue', () => {
    const start = table({ lanes: ['9S', '3S', 'KW'], perks: ['organize K'], mana: { blue: 2 }, tarots: ['chariot'] }, { lanes: ['8C', null, 'QC'], perks: ['sturdy 8'] })
    let state = act(start, use(2, 'organize'))
    expect(state.log.filter(({ type }) => type === 'fight')).toHaveLength(1)
    state = seen(state)
    expect(state.log.filter(({ type }) => type === 'fight')).toHaveLength(2)
    expect([lost(state), state.phase]).toEqual([[['swords-9'], ['cups-Q']], 'playing'])
    // No shuffle afterwards, although a card was killed.
    expect([state.turn, state.pending]).toEqual([1, null])
    expect(refuse(table({ lanes: ['KW'], perks: ['organize K'], mana: { blue: 2 } }, { lanes: [null, '3C'] }), use(0, 'organize'))).toBe('None of your cards has one across from it.')
  })
  it('Organize ignores Taunt, and a card that died on the way does not attack', () => {
    let state = act(table({ lanes: ['9S', 'KW'], perks: ['organize K'], mana: { blue: 2 } }, { lanes: ['8C', '3C'], marks: [{}, { taunting: true }] }), use(1, 'organize'))
    expect(lastFight(state).sides[1].lane).toBe(0)
    state = seen(act(table({ lanes: ['3S', '9S', 'KW'], perks: ['organize K'], mana: { blue: 2 } }, { lanes: ['7W', '8C', '5C'], perks: ['counter 7'] }), use(2, 'organize')))
    expect(lost(state)[0]).toEqual(['swords-3'])
  })
})

describe('twos', () => {
  const change = (perk: string, more: Side = {}) => act(table({ lanes: ['2S', '3S'], perks: [`${perk} 2`], ...more }, { lanes: ['KC', '3C'] }), use(0, 'two'))
  const start = (state: ReturnType<typeof table>) => {
    const { card: now } = state.players[0].lanes[0]!
    return isJoker(now) ? null : now.rank
  }
  it('Surprise gives the new card +2 attack until the end of your next turn', () => {
    const states = [change('surprise')]
    for (let i = 0; i < 2; i++) states.push(pass(states.at(-1)!))
    expect(start(states[0])).not.toBe('2')
    const attacks = states.map((state) => pair(state, 0, 0)![0])
    expect([attacks[0] - attacks[2], attacks[1] - attacks[2]]).toEqual([2, 2])
  })
  it('Surprise is still there during that next turn', () => {
    const mine = pass(change('surprise'))
    expect(mine.turn).toBe(0)
    expect(warot.viewFor(mine, 0).players[0].lanes[0]!.numbers!.changes).toMatchObject([{ from: { perk: { id: 'surprise' } }, attack: 2 }])
    expect(warot.viewFor(pass(mine), 0).players[0].lanes[0]!.numbers!.changes).toEqual([])
  })
  it('Prepared gives it a 5 shield', () => expect(change('prepared').players[0].lanes[0]!.marks).toMatchObject({ shield: 5 }))
  it('Swift Shift does not take the turn', () => expect([change('swift-shift').turn, change('strong').turn]).toEqual([0, 1]))
  it('Intel shows a card of your choice, only to you', () => {
    const asking = change('intel')
    expect(asked(asking)).toEqual([0, 'intel', [0, 1]])
    const looking = act(asking, choose(0))
    expect(warot.viewFor(looking, 0).pending).toMatchObject({ type: 'look', why: 'intel', shown: [{ seat: 1, lane: 0, card: card('KC') }] })
    expect(warot.viewFor(looking, 1).pending).toMatchObject({ type: 'look', shown: [] })
    expect(seen(looking).turn).toBe(1)
    expect(act(asking, choose(null)).turn).toBe(1)
  })
  it('stay Glowing or Hidden, and keep a shield', () => {
    expect(change('strong', { marks: [{ glowing: true, shield: 4 }] }).players[0].lanes[0]!.marks).toEqual({ glowing: true, shield: 4, two: card('2S') })
    expect(change('strong', { marks: [{ hidden: true }] }).players[0].lanes[0]!.marks).toEqual({ hidden: true, two: card('2S') })
  })
})

describe('threes', () => {
  const bomb = act(table({ lanes: ['3S', '9S'], perks: ['time-bomb 3'] }, { lanes: ['9C', '10C', 'J1'], marks: [{}, {}, { shield: 4 }], hand: ['KC'] }), use(0, 'time-bomb'))
  it('Time Bomb reveals itself, and goes off at the start of your next turn', () => {
    expect(bomb.turn).toBe(1)
    expect(warot.viewFor(bomb, 1).players[0].lanes[0]).toMatchObject({ card: card('3S'), bomb: true, open: true })
    const state = pass(bomb)
    // The 9 dies, the 10 holds, and the Joker's shield breaks. The bomb itself was not killed.
    expect([lost(state), lanesOf(state, 0), lanesOf(state, 1)]).toEqual([[['swords-3'], ['cups-9']], ['-', 'swords-9', '-'], ['-', 'cups-10', 'joker-1']])
    expect(state.players[1].lanes[2]!.marks).toBeUndefined()
    expect(seen(state).turn).toBe(0)
  })
  it('Time Bomb does nothing when it died before, and can end the round', () => {
    const dead = seen(act(bomb, attack(0, 0, 1)))
    expect(lost(dead)).toEqual([['swords-3'], []])
    const last = act(table({ lanes: ['3S'], perks: ['time-bomb 3'] }, { lanes: ['9C'] }), use(0, 'time-bomb'))
    expect(seen(pass(last))).toMatchObject({ phase: 'roundEnd', winner: null })
    const alone = act(table({ lanes: ['3S'], perks: ['time-bomb 3'] }, { lanes: ['KC'] }), use(0, 'time-bomb'))
    expect(seen(pass(alone))).toMatchObject({ phase: 'roundEnd', winner: 1 })
  })
  it('Taunt gets +7 defense, stays face up, and is the only one that can be attacked', () => {
    const state = act(table({ lanes: ['3C', '9S'], perks: ['taunt 3'] }, { lanes: ['9C', 'KC'], hand: ['8S'], perks: ['ranged 8'], tarots: ['justice'], mana: { red: 4 }, lost: ['4C'] }), use(0, 'taunt'))
    expect(pair(state, 0, 0)).toEqual([3, 10])
    expect(refuse(state, attack(0, 1, 1))).toBe('Only the card that taunts can be attacked.')
    expect(refuse(state, useHand('1-2', 1, 1))).toBe('It cannot be used on that.')
    expect(refuse(act(state, { type: 'useTarot', seat: 1, tarot: 'justice' }), { type: 'aim', seat: 1, at: { lane: 1 } })).toBe('It cannot be used on that.')
    expect(warot.viewFor(state, 1).actions.filter(({ type }) => type === 'attack')).toHaveLength(2)
    expect(lost(act(state, attack(1, 0, 1)))[0]).toEqual(['cups-3'])
    expect(refuse(pass(state), use(0, 'taunt'))).toBe('It does that already.')
  })
  it('Taunt does not stop Death or a Lash Out', () => {
    const taunting: Side = { lanes: ['3C', '9S'], marks: [{ taunting: true }] }
    const reaped = useTarot(table({ lanes: ['4S', '5S'], tarots: ['death'], mana: { red: 2 } }, taunting), 'death', 1)
    expect(lost(reaped)).toEqual([['swords-5'], ['swords-9']])
    const targets = new Set(Array.from({ length: 20 }, (_, seed) => lastFight(act(table({ lanes: ['7S'], perks: ['lash-out 7'], mana: { white: 2 } }, taunting, seed), use(0, 'lash-out'))).sides[1].lane))
    expect(targets.size).toBe(2)
  })
  it('Slippery gets out of the way half the time, with mana for both, and nobody dies', () => {
    const fights = Array.from({ length: 300 }, (_, seed) => act(table({ lanes: ['9S'] }, { lanes: ['3W', '4C'], perks: ['slippery 3'] }, seed), attack(0, 0)))
    const missed = fights.filter((state) => lastFight(state).why === 'missed')
    expect(missed.length / fights.length).toBeGreaterThan(0.42)
    expect(missed.length / fights.length).toBeLessThan(0.58)
    for (const state of missed) expect([lost(state), mana(state), mana(state, 1)]).toEqual([[[], []], { red: 1, blue: 0, white: 0 }, { red: 0, blue: 1, white: 0 }])
    for (const state of fights) if (!missed.includes(state)) expect(lost(state)).toEqual([[], ['wands-3']])
  })
  it('Shield Pack gives a card in play a 10 shield and goes to the bottom of the deck, for 2 blue', () => {
    const start = table({ lanes: ['9S', '4S'], hand: ['3P'], perks: ['shield-pack 3'], mana: { blue: 2 }, deck: ['5C', '6C'] }, { lanes: ['9C'] })
    const state = act(start, useHand('0-2', 1))
    expect(state.players[0].lanes[1]!.marks).toMatchObject({ shield: 10 })
    expect([names(state.players[0].deck), state.players[0].hand, mana(state).blue, state.turn]).toEqual([['cups-5', 'cups-6', 'pentagrams-3'], [], 0, 1])
  })
})
