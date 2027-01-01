import { describe, expect, it } from 'vitest'
import { TAROTS as TEXTS } from '../../data'
import { addMana, manaHeld } from './mana'
import { createGame, legalActions, warot } from './rules'
import { CARDS_ONLY, NORMAL } from './settings'
import { TAROT_IDS, withPlayer, type TarotId, type WarotState } from './state'
import { TAROTS } from './tarots'
import { act, attack, card, lanesOf, lastFight, names, pair, pass, refuse, seen, table, use, useTarot, type Side } from './testing'
import { USES } from './uses'

const mana = (state: WarotState, seat = 0) => state.players[seat].mana
const RED2 = { red: 2, blue: 0, white: 0 }
/** The start of a round for a player with these Tarots. */
const round = (tarots: TarotId[], seed = 5) => {
  const game = createGame(['You', 'Ash'], seed, CARDS_ONLY)
  const players = game.players.map((player, seat) => ({ ...player, tarots: seat === 0 ? tarots.map((id) => ({ id, perks: [] })) : [], todo: seat === 0 ? [] : player.todo }))
  return act({ ...game, players }, { type: 'pick', seat: 1, option: 0 })
}
const openWith = (state: WarotState, lanes = 3) => {
  let now = state
  for (const seat of [0, 1]) for (let lane = 0; lane < lanes; lane++) now = act(now, { type: 'play', seat, card: now.players[seat].hand[0].key, lane })
  return now
}
const lose = (you: Side, them: Side = {}) =>
  act(seen(act(table({ lanes: ['3S'], ...you }, { lanes: ['KC', 'QC'], ...them }), attack(0, 0))), { type: 'nextRound' })

it('are the 22 of the deck', () => {
  expect(TEXTS.warot.map(({ id }) => id).sort()).toEqual([...TAROT_IDS].sort())
  expect(Object.keys(TAROTS).sort()).toEqual([...TAROT_IDS].sort())
})

describe('mana', () => {
  it('is 1 red for attacking and 1 blue for being attacked, win or lose', () => {
    for (const lanes of [['9S', '3S'], ['3S', '9S']]) {
      const state = act(table({ lanes }, { lanes: ['7C', '7W'] }), attack(0, 0))
      expect([mana(state, 0), mana(state, 1)]).toEqual([{ red: 1, blue: 0, white: 0 }, { red: 0, blue: 1, white: 0 }])
    }
  })
  it('with a full bar turns white: red turns a blue one, blue turns a red one', () => {
    expect(addMana({ red: 2, blue: 2, white: 0 }, 'red', 4)).toEqual({ red: 2, blue: 1, white: 1 })
    expect(addMana({ red: 2, blue: 2, white: 0 }, 'blue', 4)).toEqual({ red: 1, blue: 2, white: 1 })
    expect(addMana({ red: 4, blue: 0, white: 0 }, 'red', 4)).toEqual({ red: 4, blue: 0, white: 0 })
    expect(addMana({ red: 0, blue: 3, white: 1 }, 'white', 4)).toEqual({ red: 0, blue: 2, white: 2 })
    expect(addMana({ red: 0, blue: 0, white: 4 }, 'white', 4)).toEqual({ red: 0, blue: 0, white: 4 })
  })
  it('white pays for either colour, after the right one', () => {
    const state = table({ lanes: ['7S'], lost: ['KS'], tarots: ['justice'], mana: { red: 1, blue: 1, white: 2 } }, { lanes: ['8C', 'KC'] })
    expect(mana(useTarot(state, 'justice', 0))).toEqual({ red: 1, blue: 1, white: 1 })
  })
  it('is gone after the round', () => {
    const over = seen(act(table({ lanes: ['KS'], mana: { white: 3 } }, { lanes: ['3C'], mana: { blue: 2 } }), attack(0, 0)))
    expect(over.players.map(({ mana: left }) => manaHeld(left))).toEqual([0, 0])
    expect(NORMAL.mana).toBe(4)
  })
})

describe('Tarots that change numbers', () => {
  const numbersWith = (tarots: TarotId[], lanes: (string | null)[]) => {
    const state = table({ lanes, tarots }, { lanes: ['8C'] })
    return lanes.map((name, lane) => name && pair(state, 0, lane))
  }
  it('Empress: Queens +2, Kings -2', () => expect(numbersWith(['empress'], ['QS', 'KS', '9S'])).toEqual([[14, 14], [11, 11], [9, 9]]))
  it('Emperor: Kings +2, everything else -1', () => expect(numbersWith(['emperor'], ['QS', 'KS', 'AS'])).toEqual([[11, 11], [15, 15], [0, 0]]))
  it('Strength: number cards +1, so not an Ace', () => expect(numbersWith(['strength'], ['2S', '10S', 'AS'])).toEqual([[3, 3], [11, 11], [1, 1]]))
  it('Lovers: two of a rank in play have 11, before anything else counts', () => {
    expect(numbersWith(['lovers'], ['4S', '4C', '9S'])).toEqual([[11, 11], [11, 11], [9, 9]])
    expect(numbersWith(['lovers'], ['KS', 'KC', '9S'])).toEqual([[11, 11], [11, 11], [9, 9]])
    expect(numbersWith(['strength', 'lovers'], ['4S', '4C', null])).toEqual([[12, 12], [12, 12], null])
    const withPerk = table({ lanes: ['4S', '4C'], tarots: ['lovers'], perks: ['bloodthirsty 4'], hand: ['4W'] }, { lanes: ['8C'] })
    expect([pair(withPerk, 0, 0), pair(withPerk, 0, 'wands-4')]).toEqual([[15, 9], [8, 2]])
  })
  it('Hermit: the last card in play gets +5 up to 11, if it is a number', () => {
    expect(numbersWith(['hermit'], ['4S', null, null])).toEqual([[9, 9], null, null])
    expect(numbersWith(['hermit'], ['8S', null, null])).toEqual([[11, 11], null, null])
    expect(numbersWith(['hermit'], ['QS', null, null])).toEqual([[12, 12], null, null])
    expect(numbersWith(['hermit'], ['4S', '5S', null])).toEqual([[4, 4], [5, 5], null])
    // Not lowered when it is above 11 already.
    expect(pair(table({ lanes: ['10S'], tarots: ['hermit', 'sun'], marks: [{ glowing: true }] }, { lanes: ['8C'] }), 0, 0)).toEqual([13, 13])
  })
  it('do not touch Jokers', () => {
    const state = table({ lanes: ['J1'], tarots: ['emperor', 'hermit'] }, { lanes: ['8C'] })
    expect(pair(state, 0, 0)).toBeNull()
  })
  it('do not help an Ace beat a number, or a number beat an Ace’s rule', () => {
    // An Ace beats any face card and a Joker loses to everything, whatever the numbers say.
    const queen = table({ lanes: ['AS'] }, { lanes: ['QC', '9C'], tarots: ['empress'] })
    expect(lastFight(act(queen, attack(0, 0)))).toMatchObject({ winner: 'attacker', why: 'ace' })
    const joker = table({ lanes: ['2S'], tarots: ['emperor'] }, { lanes: ['J2', '9C'] })
    expect(lastFight(act(joker, attack(0, 0)))).toMatchObject({ winner: 'attacker', why: 'joker' })
    // With 5 more attack an Ace can beat a number.
    expect(lastFight(act(table({ lanes: ['AS'], tower: 0, tarots: ['tower'] }, { lanes: ['2C', '9C'] }), attack(0, 0)))).toMatchObject({ winner: 'attacker', why: 'numbers' })
  })
})

describe('The Fool', () => {
  it('gives your attacks -3 to +3, and never your defense', () => {
    const rolls = new Set<number>()
    for (let seed = 0; seed < 200; seed++) {
      const { sides } = lastFight(act(table({ lanes: ['8S', '3S'], tarots: ['fool'] }, { lanes: ['KC'] }, seed), attack(0, 0)))
      const { attack: total, defense, changes } = sides[0].numbers!
      expect([total, defense]).toEqual([8 + changes[0].attack, 8])
      rolls.add(changes[0].attack)
    }
    expect([...rolls].sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3])
    expect(lastFight(act({ ...table({ lanes: ['8S'], tarots: ['fool'] }, { lanes: ['KC', '3C'] }), turn: 1 }, attack(1, 0, 1))).sides[1].numbers!.changes).toEqual([])
  })
  it('keeps the same luck while you decide about a tie', () => {
    for (let seed = 0; seed < 60; seed++) {
      const state = act(table({ lanes: ['8S', '3S'], tarots: ['fool'] }, { lanes: ['9P', 'KC'] }, seed), attack(0, 0))
      if (state.pending?.type !== 'tie') continue
      const { sides } = lastFight(act(state, { type: 'tie', seat: 0, choice: 'stay' }))
      expect([sides[0].numbers!.attack, sides[1].numbers!.defense]).toEqual([9, 9])
      return
    }
    throw new Error('no seed gave a tie')
  })
})

describe('Tarots at the start of a round or a turn', () => {
  it('Magician: 1 red and 1 blue before the cards are down', () => {
    expect(mana(round(['magician']))).toEqual({ red: 1, blue: 1, white: 0 })
  })
  it('High Priestess: 1 random mana every turn, the first one too', () => {
    const colors = new Set<string>()
    for (let seed = 0; seed < 30; seed++) {
      let state = openWith(round(['high-priestess'], seed))
      if (state.turn === 1) state = pass(state)
      expect(manaHeld(mana(state))).toBe(1)
      colors.add(JSON.stringify(mana(state)))
      expect(manaHeld(mana(pass(pass(state))))).toBe(2)
    }
    expect(colors.size).toBe(2)
  })
  it('Tower: one lane has +2 attack, known to both before any card is down', () => {
    const lanes = new Set<number>()
    for (let seed = 0; seed < 40; seed++) {
      const state = round(['tower', 'world'], seed)
      expect(state.phase).toBe('placing')
      const { tower } = state.players[0]
      lanes.add(tower!)
      for (const seat of [0, 1]) expect(warot.viewFor(state, seat).players[0].tower).toBe(tower)
    }
    expect([...lanes].sort()).toEqual([0, 1, 2, 3])
    const state = table({ lanes: ['8S', '8C'], tarots: ['tower'], tower: 1 }, { lanes: ['8C'] })
    expect([pair(state, 0, 0), pair(state, 0, 1)]).toEqual([[8, 8], [10, 8]])
  })
  it('World: a fourth lane on the right, with still three opening cards', () => {
    const state = round(['world'])
    expect(state.players.map(({ lanes }) => lanes.length)).toEqual([4, 3])
    expect(state.opening).toEqual([3, 3])
    expect(legalActions(state, 0).some((action) => action.type === 'play' && action.lane === 3)).toBe(true)
    let open = openWith(state)
    if (open.turn === 1) open = pass(open)
    const full = act(open, { type: 'play', seat: 0, card: open.players[0].hand[0].key, lane: 3 })
    expect(lanesOf(full, 0)).not.toContain('-')
  })
  it('Sun: one card of the hand glows. It has +3 and +3 and everyone sees it in play', () => {
    const state = round(['sun'])
    const glowing = state.players[0].hand.filter(({ marks }) => marks?.glowing)
    expect(glowing).toHaveLength(1)
    expect(warot.viewFor(state, 1).log.at(-1)).toMatchObject({ type: 'marked', tarot: 'sun', card: null })
    const down = act(state, { type: 'play', seat: 0, card: glowing[0].key, lane: 0 })
    const theirs = warot.viewFor(down, 1).players[0].lanes[0]!
    expect(theirs).toMatchObject({ card: glowing[0].card, open: true })
    expect(theirs.numbers!.attack - theirs.numbers!.start).toBe(3)
  })
  it('Moon: one card of the hand is Hidden, and only its owner knows which', () => {
    const state = round(['moon'])
    expect(state.players[0].hand.filter(({ marks }) => marks?.hidden)).toHaveLength(1)
    expect(warot.viewFor(state, 0).hand.filter(({ hidden }) => hidden)).toHaveLength(1)
    expect(warot.viewFor(state, 1).log.at(-1)).toMatchObject({ type: 'marked', tarot: 'moon', card: null })
  })
  it('Sun and Moon never pick the same card or a Joker', () => {
    for (let seed = 0; seed < 60; seed++) {
      const { hand } = round(['sun', 'moon'], seed).players[0]
      const marked = hand.filter(({ marks }) => marks)
      expect(marked).toHaveLength(2)
      expect(JSON.stringify(marked)).not.toContain('joker')
    }
  })
  it('Star: always draws 2, as long as there are that many', () => {
    const drawn = (lanes: string[], deck = ['3C', '4C', '5C']) => pass(table({ lanes, deck, tarots: ['star'] }, { lanes: ['8C'] })).players[0].hand.length
    expect([drawn(['8S']), drawn(['8S', '9S']), drawn(['8S', '9S', 'KS']), drawn(['8S'], ['3C'])]).toEqual([2, 2, 2, 1])
    expect(pass(table({ lanes: ['8S'] }, { lanes: ['8C'] })).players[0].hand).toHaveLength(1)
  })
})

describe('a Hidden card', () => {
  const hidden: Side = { lanes: ['KW', '3W'], tarots: ['moon'], perks: ['curse 9'], marks: [{ hidden: true }] }
  const never = (state: WarotState) => expect(JSON.stringify(warot.viewFor(state, 0))).not.toMatch(/"wands","rank":"K"|"rank":"K"/)
  it('is not shown in a fight, in the log or in the discard', () => {
    const wins = act(table({ lanes: ['9S', '4S'] }, hidden), attack(0, 0))
    never(wins)
    expect(warot.viewFor(wins, 0).pending).toMatchObject({ shown: [{ card: card('9S') }, { card: null, hidden: true }] })
    expect(warot.viewFor(wins, 0).log.at(-1)).toMatchObject({ winner: 'defender', why: null, sides: [{}, { card: null, numbers: null }] })
    never(seen(wins))
    const loses = act(table({ lanes: ['AS', '4S'] }, hidden), attack(0, 0))
    never(loses)
    expect(warot.viewFor(loses, 0).players[1].lost).toEqual([null])
    expect(warot.viewFor(loses, 1).players[1].lost).toEqual([card('KW')])
    never(seen(loses))
  })
  it('is not shown when it attacks, or by a Joker', () => {
    never(act({ ...table({ lanes: ['9S', '4S'] }, hidden), turn: 1 }, attack(0, 0, 1)))
    const joker = act(table({ lanes: ['J1', '4S'] }, hidden), use(0, 'joker'))
    never(joker)
    expect(warot.viewFor(joker, 0).pending).toMatchObject({ shown: [{ lane: 1, card: card('3W') }] })
  })
  it('does not name its perk when that perk does something to your card', () => {
    const cursing: Side = { lanes: ['9W', '3W'], perks: ['curse 9'], marks: [{ hidden: true }] }
    const state = act(table({ lanes: ['KS', '4S'] }, cursing), attack(0, 0))
    const { changes } = warot.viewFor(state, 0).players[0].lanes[0]!.numbers!
    expect(changes).toEqual([{ from: { by: 'unseen' }, attack: -4, defense: 0 }])
  })
})

describe('Chariot', () => {
  const start = table({ lanes: ['KS', '4S', null], tarots: ['chariot'] }, { lanes: ['8C', '9C'] })
  it('asks after an attack that kills, once both have seen the cards', () => {
    const asking = seen(act(start, attack(0, 0)))
    expect(asking.pending).toEqual({ type: 'shuffle', seat: 0 })
    expect(act(asking, { type: 'shuffle', seat: 0, yes: false })).toMatchObject({ turn: 1, players: [{ lanes: start.players[0].lanes }, {}] })
    const orders = new Set(Array.from({ length: 20 }, (_, seed) => lanesOf(act({ ...asking, seed }, { type: 'shuffle', seat: 0, yes: true }), 0).join()))
    expect([...orders].sort()).toEqual(['swords-4,swords-K,-', 'swords-K,swords-4,-'])
  })
  it('does not ask after a lost attack, a broken shield, the last card, or with one card left', () => {
    expect(seen(act(start, attack(1, 0))).turn).toBe(1)
    const shield = table({ lanes: ['KS', '4S'], tarots: ['chariot'] }, { lanes: ['8C'], marks: [{ shield: 3 }] })
    expect(seen(act(shield, attack(0, 0))).turn).toBe(1)
    expect(seen(act(table({ lanes: ['KS', '4S'], tarots: ['chariot'] }, { lanes: ['8C'] }), attack(0, 0))).phase).toBe('roundEnd')
    expect(seen(act(table({ lanes: ['KS'], tarots: ['chariot'] }, { lanes: ['8C', '9C'] }), attack(0, 0))).turn).toBe(1)
  })
})

describe('Justice', () => {
  const start = table({ lanes: ['3S', '4S'], lost: ['5S', 'QS'], tarots: ['justice'], mana: RED2 }, { lanes: ['8C', 'KC'] })
  it('attacks with the top card of the discard, which stays there', () => {
    const state = useTarot(start, 'justice', 0)
    expect(names(state.players[1].lost)).toEqual(['cups-8'])
    expect(names(state.players[0].lost)).toEqual(['swords-5', 'swords-Q'])
    expect(lastFight(state)).toMatchObject({ how: 'justice', sides: [{ lane: 'lost', card: card('QS') }, {}] })
    // It costs 2 red. The attack earns 1.
    expect(mana(state)).toEqual({ red: 1, blue: 0, white: 0 })
    expect(seen(state).turn).toBe(1)
  })
  it('and nothing more happens when that card loses', () => {
    const extra = table({ lanes: ['7S', '4S'], lost: ['9S'], tarots: ['justice', 'hanged-man'], perks: ['avenger 7', 'curse 9'], mana: RED2 }, { lanes: ['8C', 'KC'] })
    const state = useTarot(extra, 'justice', 1)
    expect(names(state.players[0].lost)).toEqual(['swords-9'])
    expect(lastFight(state)).toMatchObject({ winner: 'defender', lost: [] })
    expect([pair(state, 0, 0), pair(state, 1, 1)]).toEqual([[7, 7], [13, 13]])
    expect(mana(state)).toEqual({ red: 1, blue: 0, white: 0 })
  })
  it('can be cancelled before it costs anything, and needs 2 red and a card in the discard', () => {
    const aiming = act(start, { type: 'useTarot', seat: 0, tarot: 'justice' })
    expect(mana(aiming)).toEqual(RED2)
    expect(act(aiming, { type: 'cancel', seat: 0 })).toEqual(start)
    expect(refuse(aiming, { type: 'aim', seat: 0, at: { lane: 2 } })).toBe('It cannot be used on that.')
    expect(refuse(table({ lanes: ['3S'], lost: ['QS'], tarots: ['justice'], mana: { red: 1 } }, { lanes: ['8C'] }), { type: 'useTarot', seat: 0, tarot: 'justice' })).toBe('You need more mana.')
    expect(refuse(table({ lanes: ['3S'], tarots: ['justice'], mana: RED2 }, { lanes: ['8C'] }), { type: 'useTarot', seat: 0, tarot: 'justice' })).toBe('Your discard pile is empty.')
  })
})

describe('Death', () => {
  const start = table({ lanes: ['3S', '4S', '5S'], tarots: ['death'], mana: RED2 }, { lanes: ['KC', '9C'], marks: [{ shield: 9 }] })
  it('takes your card and the one across from it, through a shield', () => {
    const state = useTarot(start, 'death', 0)
    expect([lanesOf(state, 0), lanesOf(state, 1)]).toEqual([['-', 'swords-4', 'swords-5'], ['-', 'cups-9', '-']])
    expect(mana(state)).toEqual({ red: 0, blue: 0, white: 0 })
    expect(seen(state).turn).toBe(1)
  })
  it('only works on a lane with a card on both sides', () => {
    const aiming = act(start, { type: 'useTarot', seat: 0, tarot: 'death' })
    expect(refuse(aiming, { type: 'aim', seat: 0, at: { lane: 2 } })).toBe('It cannot be used on that.')
    expect(refuse(table({ lanes: ['3S'], tarots: ['death'], mana: RED2 }, { lanes: [null, 'KC'] }), { type: 'useTarot', seat: 0, tarot: 'death' })).toBe('None of your cards has one across from it.')
  })
  it('can end the round for both', () => {
    const state = seen(useTarot(table({ lanes: ['3S'], tarots: ['death'], mana: RED2 }, { lanes: ['KC'] }), 'death', 0))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: null })
  })
})

describe('Devil', () => {
  const start = table({ lanes: ['3S'], hand: ['4S', '5S'], tarots: ['devil', 'hanged-man'] }, { lanes: ['KC'] })
  it('gives 2 red mana for a card from the hand, once per turn, and the turn goes on', () => {
    const state = useTarot(start, 'devil', start.players[0].hand[0].key)
    expect(mana(state)).toEqual(RED2)
    expect(names(state.players[0].lost)).toEqual(['swords-4'])
    expect([state.turn, state.pending]).toEqual([0, null])
    expect(refuse(state, { type: 'useTarot', seat: 0, tarot: 'devil' })).toBe('It works once per turn.')
    expect(refuse(pass(pass(state)), { type: 'useTarot', seat: 0, tarot: 'devil' })).toBe('allowed')
  })
  it('needs a card in the hand', () => {
    expect(refuse(table({ lanes: ['3S'], tarots: ['devil'] }, { lanes: ['KC'] }), { type: 'useTarot', seat: 0, tarot: 'devil' })).toBe('You have no cards in your hand.')
  })
})

describe('Hanged Man', () => {
  const tarots: TarotId[] = ['hanged-man']
  it('gives red for a card that died attacking, blue for defending, white for any other way', () => {
    expect(mana(act(table({ lanes: ['3S', '4S'], tarots }, { lanes: ['KC'] }), attack(0, 0)))).toEqual({ red: 2, blue: 0, white: 0 })
    expect(mana(act({ ...table({ lanes: ['3S', '4S'], tarots }, { lanes: ['KC'] }), turn: 1 }, attack(0, 0, 1)))).toEqual({ red: 0, blue: 2, white: 0 })
    const death = table({ lanes: ['3S', '4S'], tarots: ['hanged-man', 'death'], mana: RED2 }, { lanes: ['KC', '9C'] })
    expect(mana(useTarot(death, 'death', 0))).toEqual({ red: 0, blue: 0, white: 1 })
  })
})

describe('Temperance and Judgement', () => {
  it('Temperance: after losing a round, one of the cards of your discard goes under your deck', () => {
    const state = lose({ tarots: ['temperance'], lost: ['QS'], hand: ['4S'] })
    // The winner does not wait for that.
    expect(warot.waitingFor(state)).toEqual([0, 1])
    expect(warot.viewFor(state, 0).step).toMatchObject({ type: 'takeBack' })
    const queen = state.players[0].lost.find((held) => held.card === state.players[0].lost[0].card)!
    const back = act(state, { type: 'takeBack', seat: 0, card: queen.key })
    expect(names(back.players[0].deck).at(-1)).toBe('swords-Q')
    expect(names(back.players[0].lost)).toEqual(['swords-3', 'swords-4'])
    expect(back.players[0].todo[0].type).toBe('arrange')
  })
  it('Temperance: with more than five, a random five of them come up', () => {
    const lost = ['2S', '3C', '4W', '5P', '6S', '7C', '8W', '9P', '10S', 'JC', 'QW', 'KP']
    const pick = (seed: number) => {
      const state = act(seen(act({ ...table({ lanes: ['3S'], tarots: ['temperance'], lost }, { lanes: ['KC'] }), seed }, attack(0, 0))), { type: 'nextRound' })
      const step = warot.viewFor(state, 0).step
      if (step?.type !== 'takeBack') throw new Error('There is nothing to take back')
      expect(step.cards).toHaveLength(5)
      expect(new Set(step.cards.map(({ key }) => key)).size).toBe(5)
      const rest = state.players[0].lost.filter(({ key }) => !step.cards.some((held) => held.key === key))
      expect(rest).toHaveLength(8)
      expect(refuse(state, { type: 'takeBack', seat: 0, card: rest[0].key })).toBe('Pick one of the cards you were shown.')
      expect(warot.viewFor(state, 0).actions.map((action) => action.type === 'takeBack' && action.card).sort()).toEqual(step.cards.map(({ key }) => key).sort())
      // Only they see which ones came up.
      expect(JSON.stringify(warot.viewFor(state, 1))).not.toContain('"takeBack"')
      const after = act(state, { type: 'takeBack', seat: 0, card: step.cards[2].key })
      expect([after.players[0].deck.at(-1)!.key, after.players[0].lost.length]).toEqual([step.cards[2].key, 12])
      return names(step.cards).sort().join()
    }
    expect(pick(1)).toBe(pick(1))
    expect(new Set(Array.from({ length: 12 }, (_, seed) => pick(seed + 1))).size).toBeGreaterThan(6)
  })
  it('Temperance: a game that was saved while any card could be taken goes on', () => {
    const state = lose({ tarots: ['temperance'], lost: ['2S', '3C', '4W', '5P', '6S', '7C', 'QS'], hand: ['4S'] })
    const old = withPlayer(state, 0, { todo: state.players[0].todo.map((step) => (step.type === 'takeBack' ? { type: 'takeBack' } : step)) })
    const step = warot.viewFor(old, 0).step
    expect(step?.type === 'takeBack' && step.cards).toHaveLength(9)
    expect(act(old, { type: 'takeBack', seat: 0, card: old.players[0].lost[6].key }).players[0].todo[0].type).toBe('arrange')
  })
  it('Judgement: shows the top 3 of the winner’s deck. One may go, or none', () => {
    const state = lose({ tarots: ['judgement'] }, { deck: ['9W', '8W', '7W', '6W'] })
    const step = warot.viewFor(state, 0).step
    expect(step?.type === 'judge' && names(step.cards)).toEqual(['wands-9', 'wands-8', 'wands-7'])
    expect(JSON.stringify(warot.viewFor(state, 1))).not.toContain('"judge"')
    const gone = act(state, { type: 'judge', seat: 0, card: state.players[1].deck[1].key })
    expect(names(gone.players[1].deck).slice(0, 3)).toEqual(['wands-9', 'wands-7', 'wands-6'])
    expect(names(gone.players[1].lost)).toEqual(['wands-8'])
    expect(act(state, { type: 'judge', seat: 0, card: null }).players[1].deck).toEqual(state.players[1].deck)
    expect(refuse(state, { type: 'judge', seat: 0, card: state.players[1].deck[3].key })).toBe('Pick one of the cards you were shown.')
  })
  it('come only after checking for the end of the game, and not for the winner', () => {
    const over = seen(act(table({ lanes: ['3S'], deck: [], tarots: ['temperance'] }, { lanes: ['KC'] }), attack(0, 0)))
    expect(over.phase).toBe('gameOver')
    const winner = act(seen(act(table({ lanes: ['KS'], tarots: ['temperance', 'judgement'] }, { lanes: ['3C'] }), attack(0, 0))), { type: 'nextRound' })
    expect(winner.players[0].todo.map(({ type }) => type)).toEqual(['arrange'])
  })
  it('work for both when nobody wins the round, and both pick from 5', () => {
    const both: Side = { lanes: ['7S'], tarots: ['temperance', 'judgement'] }
    const state = act(seen(act(table(both, both), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' })), { type: 'nextRound' })
    for (const { todo } of state.players) {
      expect(todo.map(({ type }) => type)).toEqual(['takeBack', 'judge', 'arrange'])
      expect(todo.find((step) => step.type === 'arrange')!.options).toHaveLength(5)
    }
    // Everyone takes their card back before anyone looks at a deck.
    const one = act(state, { type: 'takeBack', seat: 0, card: state.players[0].lost[0].key })
    expect(warot.waitingFor(one)).toEqual([1])
  })
  it('Judgement never touches the last card of a deck', () => {
    const state = act(seen(act(table({ lanes: ['7S'], tarots: ['judgement'] }, { lanes: ['7P'], deck: ['9C'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' })), { type: 'nextRound' })
    expect(state.players[0].todo[0].type).toBe('arrange')
  })
})

it('Justice, Death and the Devil are the ones with a Use button', () => {
  expect(Object.keys(USES).sort()).toEqual(['death', 'devil', 'justice'])
  const state = table({ lanes: ['3S'], tarots: ['justice', 'sun', 'devil'] }, { lanes: ['KC'] })
  expect(warot.viewFor(state, 0).uses).toEqual([
    { id: 'justice', cost: { red: 2 }, reason: 'You need more mana.' },
    { id: 'devil', cost: {}, reason: 'You have no cards in your hand.' },
  ])
})
