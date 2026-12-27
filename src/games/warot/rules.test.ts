import { afterEach, describe, expect, it } from 'vitest'
import { cardId, isJoker } from '../../engine/cards'
import { ABILITIES, targetChoices } from './abilities'
import { AFTER_TWO, fight, isNumber, strength } from './cards'
import { PERKS } from './perks'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { DECK_SIZE, inPlay, type Lane, type WarotState } from './state'
import { act, attack, card, everyCard, names, refuse, seen, table, use } from './testing'

/** A new game in which both took the first Tarot they were offered. */
const begin = (seed: number) => act(createGame(['You', 'Ash'], seed), { type: 'pick', seat: 0, option: 0 }, { type: 'pick', seat: 1, option: 0 })
/** Goes from the end of a round to the question who goes first: both take their first card and leave it at that. */
const toFirst = (state: WarotState): WarotState => {
  let now = act(state, { type: 'nextRound' })
  for (;;) {
    const [seat] = warot.waitingFor(now)
    if (now.phase !== 'between' || now.players[seat].todo[0].type === 'first') return now
    now = act(now, now.players[seat].todo[0].type === 'pick' ? { type: 'pick', seat, option: 0 } : { type: 'ready', seat })
  }
}

describe('a fight without anything special', () => {
  const start = (name: string) => {
    const played = card(name)
    return isJoker(played) ? 0 : strength(played.rank)
  }
  const wins = (a: string, b: string) => fight(card(a), start(a), card(b), start(b)).winner
  it('is won by the higher rank', () => {
    expect(wins('3C', '2P')).toBe('attacker')
    expect(wins('KW', 'QS')).toBe('attacker')
    expect(wins('JS', '10S')).toBe('attacker')
    expect(wins('9P', '10C')).toBe('defender')
  })
  it('lets an Ace beat J, Q and K, and lose to 2 through 10, attacking or defending', () => {
    for (const rank of ['J', 'Q', 'K']) expect([wins('AS', `${rank}S`), wins(`${rank}S`, 'AS')]).toEqual(['attacker', 'defender'])
    for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10']) {
      expect([wins('AS', `${rank}C`), wins(`${rank}C`, 'AS')]).toEqual(['defender', 'attacker'])
    }
  })
  it('is lost by a Joker against every other card, and an Ace beats it', () => {
    for (const other of ['2C', '7S', 'KP', 'AW']) expect([wins('J1', other), wins(other, 'J1')]).toEqual(['defender', 'attacker'])
  })
  it('between equal ranks is won by red. The same colour is a tie, also with Jokers', () => {
    for (const red of ['8S', '8P']) for (const black of ['8C', '8W']) expect([wins(red, black), wins(black, red)]).toEqual(['attacker', 'defender'])
    expect([wins('8S', '8P'), wins('8C', '8W'), wins('AS', 'AS')]).toEqual(['tie', 'tie', 'tie'])
    expect([wins('J1', 'J2'), wins('J2', 'J1'), wins('J2', 'J2')]).toEqual(['attacker', 'defender', 'tie'])
  })
})

describe('a new game', () => {
  it('gives each player 30 of their own 54 cards, and a hand of 7 once both have a Tarot', () => {
    const state = createGame(['You', 'Ash'], 3)
    for (const seat of [0, 1]) {
      const cards = names(everyCard(state, seat))
      expect(cards).toHaveLength(DECK_SIZE)
      expect(new Set(cards).size).toBe(DECK_SIZE)
      expect(state.players[seat].hand).toHaveLength(0)
    }
    expect(begin(3).players.map(({ hand, tarots }) => [hand.length, tarots.length])).toEqual([[7, 1], [7, 1]])
  })
  it('starts with an empty table, and flips a coin for the first turn', () => {
    const states = Array.from({ length: 40 }, (_, seed) => begin(seed))
    for (const state of states) expect(state.players.every((player) => inPlay(player).length === 0)).toBe(true)
    const first = states.filter((state) => state.turn === 0).length
    expect(first).toBeGreaterThan(8)
    expect(first).toBeLessThan(32)
  })
})

describe('opening cards', () => {
  const start = begin(11)
  const place = (state: WarotState, seat: number, lane: Lane) => act(state, { type: 'play', seat, card: state.players[seat].hand[0].key, lane })

  it('are placed by both at the same time, in lanes they choose', () => {
    expect(warot.waitingFor(start)).toEqual([0, 1])
    let state = place(start, 1, 2)
    state = place(state, 0, 1)
    expect(state.players.map((player) => player.lanes.slice(0, 3).map(Boolean))).toEqual([[false, true, false], [false, false, true]])
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 1 })).toBe('That lane is not empty.')
  })
  it('come before any turn, draw, attack or ability', () => {
    let state = start
    for (const lane of [0, 1, 2]) state = place(state, 0, lane)
    expect(warot.waitingFor(state)).toEqual([1])
    for (const seat of [0, 1]) {
      const tries: WarotAction[] = [{ type: 'draw', seat }, attack(0, 0, seat), use(0, 'joker', seat), { type: 'seen', seat }]
      for (const action of tries) expect(refuse(state, action)).not.toBe('allowed')
      expect(legalActions(state, seat).every(({ type }) => type === 'play')).toBe(true)
    }
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 0 })).toBe('The other player is not ready yet.')
    for (const lane of [0, 1, 2]) state = place(state, 1, lane)
    expect(state.phase).toBe('playing')
    expect(warot.waitingFor(state)).toEqual([start.turn])
    // They keep the other 4 and do not draw back up.
    expect(state.players.map((player) => player.hand.length)).toEqual([4, 4])
  })
  it('are all a player has when that is fewer than 3', () => {
    const ending = table({ lanes: ['KS'], deck: [] }, { lanes: ['3C'], hand: ['4C'], deck: ['5C', '6C'] })
    let state = toFirst(seen(act(ending, attack(0, 0))))
    state = act(state, { type: 'first', seat: 1, first: 1 })
    expect(state.players.map((player) => player.hand.length)).toEqual([1, 2])
    expect(state.opening).toEqual([1, 2])
    state = place(place(place(state, 0, 0), 1, 0), 1, 1)
    expect(state.phase).toBe('playing')
  })
})

describe('a turn', () => {
  const state = table({ lanes: ['9S', null, '4C'], hand: ['QP', '6W'] }, { lanes: ['8C', null, '5C'] })
  it('is one draw, which has no hand limit', () => {
    const big = table({ lanes: ['9S'], hand: Array(12).fill('3C') }, { lanes: ['8C'] })
    const next = act(big, { type: 'draw', seat: 0 })
    expect(next.players[0].hand).toHaveLength(13)
    expect(next.turn).toBe(1)
  })
  it('is one card played into an empty lane', () => {
    const next = act(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 1 })
    expect(names(inPlay(next.players[0]))).toEqual(['swords-9', 'pentagrams-Q', 'cups-4'])
    expect(next.turn).toBe(1)
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 0 })).toBe('That lane is not empty.')
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 3 })).toBe('That lane is not empty.')
  })
  it('cannot be a draw from an empty deck, but the round goes on', () => {
    const empty = table({ lanes: ['9S'], deck: [] }, { lanes: ['8C', '5C'] })
    expect(refuse(empty, { type: 'draw', seat: 0 })).toBe('Your deck is empty.')
    expect(seen(act(empty, attack(0, 0))).phase).toBe('playing')
  })
  it('belongs to one player', () => {
    expect(refuse(state, { type: 'draw', seat: 1 })).toBe('It is not your turn.')
    expect(legalActions(state, 1)).toEqual([])
  })
  it('refuses attacks from or on empty lanes, and changes nothing', () => {
    const before = JSON.stringify(state)
    for (const action of [attack(1, 0), attack(0, 1), attack(5, 0), attack(0, -1)]) expect(refuse(state, action)).not.toBe('allowed')
    expect(JSON.stringify(state)).toBe(before)
  })
})

describe('attacking', () => {
  it('works from any lane to any lane, and survivors end face down', () => {
    for (const lane of [0, 1, 2]) {
      for (const target of [0, 1, 2]) {
        const state = act(table({ lanes: ['KS', 'KS', 'KS'] }, { lanes: ['3C', '3C', '3C'] }), attack(lane, target))
        expect(state.players[1].lanes[target]).toBeNull()
        expect(names(state.players[1].lost)).toEqual(['cups-3'])
        const after = seen(state)
        expect(warot.viewFor(after, 1).players[0].lanes[lane]).toMatchObject({ card: null, numbers: null, open: false })
        expect(after.turn).toBe(1)
      }
    }
  })
  it('shows both cards to both players, until each has seen them', () => {
    let state = act(table({ lanes: ['9S', '2C'] }, { lanes: ['QC', '3C'] }), attack(0, 0))
    const shown = [
      { seat: 0, lane: 0, card: card('9S'), lost: true },
      { seat: 1, lane: 0, card: card('QC'), lost: false },
    ]
    for (const seat of [0, 1]) expect(warot.viewFor(state, seat).pending).toMatchObject({ type: 'look', shown })
    state = act(state, { type: 'seen', seat: 0 })
    expect(warot.viewFor(state, 0).pending).toMatchObject({ shown: [] })
    expect(warot.viewFor(state, 1).pending).toMatchObject({ shown })
    state = act(state, { type: 'seen', seat: 1 })
    expect(state.pending).toBeNull()
  })
  it('with equal numbers and the same colour lets the attacker choose: both stay, or both die', () => {
    const tie = act(table({ lanes: ['7S', '3C'] }, { lanes: ['7P', '4C'] }), attack(0, 0))
    expect(warot.waitingFor(tie)).toEqual([0])
    expect(refuse(tie, { type: 'tie', seat: 1, choice: 'die' })).toBe('It is not your turn.')
    expect(refuse(tie, { type: 'draw', seat: 0 })).toBe('Something else has to be answered first.')
    const stay = seen(act(tie, { type: 'tie', seat: 0, choice: 'stay' }))
    expect(stay.players.map((player) => inPlay(player).length)).toEqual([2, 2])
    const die = seen(act(tie, { type: 'tie', seat: 0, choice: 'die' }))
    expect(die.players.map((player) => names(player.lost))).toEqual([['swords-7'], ['pentagrams-7']])
    expect([stay.turn, die.turn]).toEqual([1, 1])
  })
})

describe('using a Joker', () => {
  const start = table({ lanes: ['J1', '9S'] }, { lanes: ['QC', null, '3P'], hand: ['KS', 'KP'] })
  it('shows only its owner the cards in play, not the hand, and discards the Joker', () => {
    const state = act(start, use(0, 'joker'))
    expect(warot.viewFor(state, 0).pending).toMatchObject({ type: 'look', shown: [{ seat: 1, lane: 0, card: card('QC') }, { seat: 1, lane: 2, card: card('3P') }] })
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('"K"')
    expect(warot.viewFor(state, 1).pending).toMatchObject({ shown: [] })
    expect(names(state.players[0].lost)).toEqual(['joker-1'])
    const after = seen(state)
    expect(after.turn).toBe(1)
    expect(warot.viewFor(after, 0).players[1].lanes.map((held) => held && held.card)).toEqual([null, null, null])
  })
  it('as the last card in play loses the round', () => {
    const state = seen(act(table({ lanes: [null, 'J2'] }, { lanes: ['QC'] }), use(1, 'joker')))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: 1 })
  })
})

describe('using a 2', () => {
  const start = (seed: number) => table({ lanes: ['9S', '2C'] }, { lanes: ['QC'] }, seed)
  it('turns it into a card from 3 to Ace in any suit, never a 2 or a Joker', () => {
    expect(AFTER_TWO).toHaveLength(48)
    const results = new Set<string>()
    for (let seed = 0; seed < 1500; seed++) {
      const state = act(start(seed), use(1, 'two'))
      const became = state.players[0].lanes[1]!.card
      expect(!isJoker(became) && became.rank !== '2').toBe(true)
      expect(state.turn).toBe(1)
      results.add(cardId(became))
    }
    expect(results.size).toBe(48)
  })
  it('keeps the new card in the deck and the discard pile', () => {
    const state = act(start(1), use(1, 'two'))
    const became = cardId(state.players[0].lanes[1]!.card)
    const won = seen(act({ ...state, turn: 0, players: [state.players[0], { ...state.players[1], lanes: [null, { key: 'x', card: card('J1') }, null] }] }, attack(1, 1)))
    expect(won.phase).toBe('roundEnd')
    expect(names(won.players[0].deck).slice(-2)).toEqual(['swords-9', became])
    const beats = became.endsWith('A') ? '5C' : became.endsWith('K') ? 'AP' : 'KS'
    const attacker = { ...state.players[1], lanes: [{ key: 'x', card: card(beats) }, null, null] }
    const lost = act({ ...state, turn: 1, players: [state.players[0], attacker] }, attack(0, 1, 1))
    expect(names(lost.players[0].lost)).toEqual([became])
  })
  it('never tells the other player what it became, until it is shown in a fight or by a Joker', () => {
    for (let seed = 0; seed < 60; seed++) {
      const state = act(start(seed), use(1, 'two'))
      const became = state.players[0].lanes[1]!.card
      const theirs = warot.viewFor(state, 1)
      expect(theirs.players[0].lanes[1]).toMatchObject({ card: null, numbers: null })
      // Nothing in the whole view differs from the same game where it became another card.
      const otherwise = structuredClone(state)
      otherwise.players[0].lanes[1]!.card = card('AW')
      expect(JSON.stringify(warot.viewFor(otherwise, 1))).toBe(JSON.stringify(theirs))
      expect(theirs.log.findLast(({ type }) => type === 'ability')).toEqual({ type: 'ability', seat: 0, lane: 1, ability: 'two', card: card('2C'), became: null })
      const fought = act(state, attack(0, 1, 1))
      expect(warot.viewFor(fought, 1).pending).toMatchObject({ shown: [{ seat: 1 }, { seat: 0, card: became }] })
    }
  })
})

describe('the end of a round', () => {
  it('puts the winner’s cards at the bottom of their deck, and discards the loser’s hand', () => {
    const state = seen(act(table({ lanes: ['KS', '4P'], hand: ['5S'], deck: ['6S'] }, { lanes: ['9C'], hand: ['8C', '7C'], deck: ['3W'] }), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: 0, champion: null })
    expect(names(state.players[0].deck)).toEqual(['swords-6', 'swords-K', 'pentagrams-4', 'swords-5'])
    expect(names(state.players[1].lost)).toEqual(['cups-9', 'cups-8', 'cups-7'])
    expect(names(state.players[1].deck)).toEqual(['wands-3'])
  })
  it('lets the loser pick who goes first, after everyone has picked a card', () => {
    const over = seen(act(table({ lanes: ['KS'] }, { lanes: ['9C'] }), attack(0, 0)))
    const asking = toFirst(over)
    expect(warot.waitingFor(asking)).toEqual([1])
    for (const first of [0, 1]) expect(act(asking, { type: 'first', seat: 1, first })).toMatchObject({ phase: 'placing', turn: first, round: 2 })
    expect(refuse(asking, { type: 'first', seat: 0, first: 0 })).toBe('The other player is not ready yet.')
  })
  it('with an empty deck loses the game, before anyone picks a card', () => {
    const state = seen(act(table({ lanes: ['KS'] }, { lanes: ['9C'], hand: ['8C'], deck: [] }), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'gameOver', champion: 0 })
    expect(refuse(state, { type: 'nextRound' })).toBe('The round is not over.')
  })

  const bothDie = (yours: string[], theirs: string[]) =>
    seen(act(table({ lanes: ['7S'], hand: ['3S'], deck: yours }, { lanes: ['7P'], hand: ['4S'], deck: theirs }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' }))
  it('with both last cards gone together has no winner. Both discard, and a coin flip decides who is first', () => {
    const state = bothDie(['5S', '6S'], ['5P', '6P'])
    expect(state).toMatchObject({ phase: 'roundEnd', winner: null })
    expect(state.players.map((player) => player.lost.length)).toEqual([2, 2])
    expect(toFirst(state)).toMatchObject({ phase: 'placing', pending: null, round: 2 })
  })
  it('with both gone together loses the game for whoever has no deck. If neither has one, it is a draw', () => {
    expect(bothDie([], ['5P'])).toMatchObject({ phase: 'gameOver', champion: 1 })
    expect(bothDie(['5S'], [])).toMatchObject({ phase: 'gameOver', champion: 0 })
    expect(bothDie([], [])).toMatchObject({ phase: 'gameOver', champion: null, winner: null })
  })
})

describe('hidden information', () => {
  it('is not in the other player’s view or the log, before or after a card was shown', () => {
    let state = table({ lanes: ['9S', '2C'], hand: ['AC'], deck: ['5P'] }, { lanes: ['QC', '4W', '10P'], hand: ['KP'], deck: ['JW'] })
    const secret = (of: unknown) => ['"Q"', '"10"', '"K"', '"J"'].filter((rank) => JSON.stringify(of).includes(rank))
    expect(secret(warot.viewFor(state, 0))).toEqual([])
    state = seen(act(state, attack(0, 0)))
    expect(state.players[0].lost).toHaveLength(1)
    const { log, ...view } = warot.viewFor(state, 0)
    // The log keeps what both saw in the fight, and nothing else.
    expect(secret(view)).toEqual([])
    expect(secret(log)).toEqual(['"Q"'])
    expect(JSON.stringify(view)).not.toContain('seed')
  })
})

describe('abilities as a general system', () => {
  const { bolster } = PERKS
  afterEach(() => {
    delete ABILITIES.swap
    PERKS.bolster = bolster
  })
  it('can come from a perk, need a target and keep the card in play', () => {
    // Only in this test, not in the game. It needs two targets picked first.
    ABILITIES.swap = {
      name: 'Swap',
      text: 'Pick one of their cards and a card in your hand.',
      endsTurn: true,
      problem: (state, seat) => (state.players[seat].hand.length > 0 ? null : 'You need a card in your hand.'),
      targets: ['theirs', 'hand'],
      resolve: (state) => state,
    }
    PERKS.bolster = { ability: 'swap' }
    const perks = ['bolster 9']
    const state = table({ lanes: ['9S'], hand: ['3C', '4C'], perks }, { lanes: ['QC', '5C'] })
    const uses = legalActions(state, 0).filter((action) => action.type === 'useAbility')
    expect(uses).toHaveLength(4)
    expect(targetChoices(state, 0, 0, ['theirs', 'theirs'])).toHaveLength(2)
    expect(refuse(state, use(0, 'swap'))).toBe('Pick something it can be used on.')
    const after = act(state, uses[0])
    expect(after.players[0].lanes[0]).not.toBeNull()
    expect(after.turn).toBe(1)
    const noHand = table({ lanes: ['9S'], perks }, { lanes: ['QC'] })
    expect(refuse(noHand, uses[0])).toBe('You need a card in your hand.')
    expect(warot.viewFor(noHand, 0).abilities[0]).toMatchObject([{ id: 'swap', reason: 'You need a card in your hand.' }])
  })
  it('are refused for a card that does not have them', () => {
    const state = table({ lanes: ['9S'] }, { lanes: ['QC'] })
    expect(refuse(state, use(0, 'joker'))).toBe('That card cannot do that.')
    expect(refuse(state, use(0, 'toString'))).toBe('That card cannot do that.')
    expect(isNumber('9') && !isNumber('A') && !isNumber('J')).toBe(true)
  })
})
