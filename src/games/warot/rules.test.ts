import { afterEach, describe, expect, it } from 'vitest'
import { cardId, isJoker, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { ABILITIES, SOURCES, type Ability } from './abilities'
import { AFTER_TWO, fight } from './cards'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { DECK_SIZE, inPlay, type Lane, type WarotState } from './state'

/** "QC" is the Queen of Cups, "10S" the 10 of Swords, "J1" the red Joker and "J2" the black one. */
const SUIT: Record<string, Suit> = { S: 'swords', C: 'cups', W: 'wands', P: 'pentagrams' }
const card = (name: string): PlayingCard =>
  name === 'J1' || name === 'J2' ? { joker: name === 'J1' ? 1 : 2 } : { rank: name.slice(0, -1) as Rank, suit: SUIT[name.at(-1)!] }

const act = (state: WarotState, action: WarotAction): WarotState => {
  const result = warot.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const refuse = (state: WarotState, action: WarotAction) => {
  const result = warot.applyAction(state, action)
  return result.ok ? 'allowed' : result.reason
}

interface Side {
  lanes?: (string | null)[]
  hand?: string[]
  deck?: string[]
}
/** A game in the middle of a round, with exactly these cards. Seat 0 to play. */
function table(you: Side, them: Side, seed = 5): WarotState {
  const base = createGame(['You', 'Ash'], seed)
  const players = [you, them].map(({ lanes = [], hand = [], deck = ['3C', '4C', '5C'] }, seat) => {
    let next = 0
    const held = (name: string) => ({ key: `${seat}-${next++}`, card: card(name) })
    return {
      ...base.players[seat],
      lanes: [0, 1, 2].map((lane) => (lanes[lane] ? { ...held(lanes[lane]!), faceUp: false } : null)),
      hand: hand.map(held),
      deck: deck.map(held),
      lost: [],
    }
  })
  return { ...base, players, phase: 'playing', turn: 0 }
}
const attack = (lane: Lane, target: Lane, seat = 0): WarotAction => ({ type: 'attack', seat, lane, target })
const use = (lane: Lane, ability: string, targets: never[] = []): WarotAction => ({ type: 'useAbility', seat: 0, lane, ability, targets })
/** Everyone has looked at the cards being shown. */
const seen = (state: WarotState): WarotState =>
  state.pending?.type === 'look' ? seen(act(state, { type: 'seen', seat: state.pending.seats[0] })) : state
const names = (cards: { card: PlayingCard }[]) => cards.map((held) => cardId(held.card))
const everyCard = (state: WarotState, seat: number) => {
  const { deck, hand, lanes, lost } = state.players[seat]
  return [...deck, ...hand, ...lanes.flatMap((held) => held ?? []), ...lost]
}

describe('a fight', () => {
  const wins = (a: string, b: string) => fight(card(a), card(b))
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
  it('gives each player 30 of their own 54 cards, and a hand of 7', () => {
    const state = createGame(['You', 'Ash'], 3)
    for (const seat of [0, 1]) {
      const cards = names(everyCard(state, seat))
      expect(cards).toHaveLength(DECK_SIZE)
      expect(new Set(cards).size).toBe(DECK_SIZE)
      expect(state.players[seat].hand).toHaveLength(7)
    }
  })
  it('starts with an empty table, and flips a coin for the first turn', () => {
    const states = Array.from({ length: 40 }, (_, seed) => createGame(['You', 'Ash'], seed))
    for (const state of states) expect(state.players.every((player) => inPlay(player).length === 0)).toBe(true)
    const first = states.filter((state) => state.turn === 0).length
    expect(first).toBeGreaterThan(8)
    expect(first).toBeLessThan(32)
  })
})

describe('opening cards', () => {
  const start = createGame(['You', 'Ash'], 11)
  const place = (state: WarotState, seat: number, lane: Lane) => act(state, { type: 'play', seat, card: state.players[seat].hand[0].key, lane })

  it('are placed by both at the same time, in lanes they choose', () => {
    expect(warot.waitingFor(start)).toEqual([0, 1])
    let state = place(start, 1, 2)
    state = place(state, 0, 1)
    expect(state.players.map((player) => player.lanes.map(Boolean))).toEqual([[false, true, false], [false, false, true]])
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 1 })).toBe('That lane is not empty.')
  })
  it('come before any turn, draw, attack or ability', () => {
    let state = start
    for (const lane of [0, 1, 2]) state = place(state, 0, lane)
    expect(warot.waitingFor(state)).toEqual([1])
    for (const seat of [0, 1]) {
      const tries: WarotAction[] = [{ type: 'draw', seat }, attack(0, 0, seat), { type: 'useAbility', seat, lane: 0, ability: 'joker', targets: [] }, { type: 'seen', seat }]
      for (const action of tries) expect(refuse(state, action)).not.toBe('allowed')
      expect(legalActions(state, seat).every(({ type }) => type === 'play')).toBe(true)
    }
    expect(refuse(state, { type: 'play', seat: 0, card: state.players[0].hand[0].key, lane: 0 })).toBe('The other player is still placing cards.')
    for (const lane of [0, 1, 2]) state = place(state, 1, lane)
    expect(state.phase).toBe('playing')
    expect(warot.waitingFor(state)).toEqual([start.turn])
    // They keep the other 4 and do not draw back up.
    expect(state.players.map((player) => player.hand.length)).toEqual([4, 4])
  })
  it('are all a player has when that is fewer than 3', () => {
    const ending = table({ lanes: ['KS'], deck: [] }, { lanes: ['3C'], hand: ['4C'], deck: ['5C', '6C'] })
    let state = seen(act(ending, attack(0, 0)))
    state = act(state, { type: 'nextRound' })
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
        expect(warot.viewFor(after, 1).players[0].lanes[lane]).toEqual({ card: null, faceUp: false })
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
  it('with the same rank and colour lets the attacker choose: both stay, or both die', () => {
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
    expect(warot.viewFor(state, 0).pending).toMatchObject({
      why: 'ability',
      shown: [{ seat: 1, lane: 0, card: card('QC') }, { seat: 1, lane: 2, card: card('3P') }],
    })
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('"K"')
    expect(warot.viewFor(state, 1).pending).toMatchObject({ shown: [] })
    expect(names(state.players[0].lost)).toEqual(['joker-1'])
    const after = seen(state)
    expect(after.turn).toBe(1)
    expect(warot.viewFor(after, 0).players[1].lanes).toEqual([{ card: null, faceUp: false }, null, { card: null, faceUp: false }])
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
    const won = seen(act({ ...state, turn: 0, players: [state.players[0], { ...state.players[1], lanes: [null, { key: 'x', card: card('J1'), faceUp: false }, null] }] }, attack(1, 1)))
    expect(won.phase).toBe('roundEnd')
    expect(names(won.players[0].deck).slice(-2)).toEqual(['swords-9', became])
    const beats = became.endsWith('A') ? '5C' : became.endsWith('K') ? 'AP' : 'KS'
    const attacker = { ...state.players[1], lanes: [{ key: 'x', card: card(beats), faceUp: false }, null, null] }
    const lost = act({ ...state, turn: 1, players: [state.players[0], attacker] }, attack(0, 1, 1))
    expect(names(lost.players[0].lost)).toEqual([became === cardId(card(beats)) ? 'none' : became])
  })
  it('never tells the other player what it became, until it is shown in a fight or by a Joker', () => {
    for (let seed = 0; seed < 60; seed++) {
      const state = act(start(seed), use(1, 'two'))
      const became = state.players[0].lanes[1]!.card
      const theirs = warot.viewFor(state, 1)
      expect(theirs.players[0].lanes[1]).toEqual({ card: null, faceUp: false })
      // Nothing in the whole view differs from the same game where it became another card.
      const otherwise = structuredClone(state)
      otherwise.players[0].lanes[1]!.card = card('AW')
      expect(JSON.stringify(warot.viewFor(otherwise, 1))).toBe(JSON.stringify(theirs))
      expect(theirs.log.at(-1)).toEqual({ type: 'ability', seat: 0, lane: 1, ability: 'two' })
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
  it('lets the loser pick who goes first', () => {
    const over = seen(act(table({ lanes: ['KS'] }, { lanes: ['9C'] }), attack(0, 0)))
    const asking = act(over, { type: 'nextRound' })
    expect(warot.waitingFor(asking)).toEqual([1])
    for (const first of [0, 1]) expect(act(asking, { type: 'first', seat: 1, first })).toMatchObject({ phase: 'placing', turn: first, round: 2 })
    expect(refuse(asking, { type: 'first', seat: 0, first: 0 })).toBe('It is not your turn.')
  })
  it('with an empty deck loses the game', () => {
    const state = seen(act(table({ lanes: ['KS'] }, { lanes: ['9C'], hand: ['8C'], deck: [] }), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'gameOver', champion: 0 })
    expect(refuse(state, { type: 'nextRound' })).toBe('The round is not over.')
  })

  const bothDie = (yours: string[], theirs: string[]) =>
    seen(act(act(table({ lanes: ['7S'], hand: ['3S'], deck: yours }, { lanes: ['7P'], hand: ['4S'], deck: theirs }), attack(0, 0)), { type: 'tie', seat: 0, choice: 'die' }))
  it('with both last cards gone together has no winner. Both discard, and a coin flip decides who is first', () => {
    const state = bothDie(['5S', '6S'], ['5P', '6P'])
    expect(state).toMatchObject({ phase: 'roundEnd', winner: null })
    expect(state.players.map((player) => player.lost.length)).toEqual([2, 2])
    expect(act(state, { type: 'nextRound' })).toMatchObject({ phase: 'placing', pending: null })
  })
  it('with both gone together loses the game for whoever has no deck. If neither has one, it is a draw', () => {
    expect(bothDie([], ['5P'])).toMatchObject({ phase: 'gameOver', champion: 1 })
    expect(bothDie(['5S'], [])).toMatchObject({ phase: 'gameOver', champion: 0 })
    expect(bothDie([], [])).toMatchObject({ phase: 'gameOver', champion: null, winner: null })
  })
})

describe('hidden cards', () => {
  it('are not in the other player’s view or the log, before or after they were shown', () => {
    let state = table({ lanes: ['9S', '2C'], hand: ['AC'], deck: ['5P'] }, { lanes: ['QC', '4W', '10P'], hand: ['KP'], deck: ['JW'] })
    const secret = (view: string) => ['"Q"', '"10"', '"K"', '"J"'].filter((rank) => view.includes(rank))
    expect(secret(JSON.stringify(warot.viewFor(state, 0)))).toEqual([])
    state = seen(act(state, attack(0, 0)))
    expect(state.players[0].lost).toHaveLength(1)
    expect(secret(JSON.stringify(warot.viewFor(state, 0)))).toEqual([])
    expect(JSON.stringify(state.log)).not.toContain('"Q"')
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('seed')
  })
})

describe('abilities as a general system', () => {
  const added: string[] = []
  const add = (id: string, ability: Ability) => {
    ABILITIES[id] = ability
    added.push(id)
  }
  afterEach(() => {
    for (const id of added.splice(0)) delete ABILITIES[id]
    SOURCES.length = 1
  })

  it('can need a target and leave the card in play', () => {
    // Only in this test, not in the game. It needs two targets picked first.
    add('swap', {
      name: 'Swap',
      text: 'Pick one of their cards and a card in your hand.',
      cost: 'turn',
      canUse: (state, seat) => (state.players[seat].hand.length > 0 ? null : 'You need a card in your hand.'),
      targets: ['theirs', 'hand'],
      resolve: (state) => ({ state }),
      after: 'stays',
    })
    SOURCES.push((abilities, held) => (!isJoker(held) && held.rank === '9' ? [...abilities, 'swap'] : abilities))
    const state = table({ lanes: ['9S'], hand: ['3C', '4C'] }, { lanes: ['QC', '5C'] })
    const uses = legalActions(state, 0).filter((action) => action.type === 'useAbility')
    expect(uses).toHaveLength(4)
    expect(refuse(state, use(0, 'swap'))).toBe('Pick something it can be used on.')
    const after = act(state, uses[0])
    expect(after.players[0].lanes[0]).not.toBeNull()
    expect(after.turn).toBe(1)
    const noHand = table({ lanes: ['9S'] }, { lanes: ['QC'] })
    expect(refuse(noHand, uses[0])).toBe('You need a card in your hand.')
    expect(warot.viewFor(noHand, 0).abilities[0]).toMatchObject([{ id: 'swap', reason: 'You need a card in your hand.' }])
  })

  it('can come from something other than rank, turn the card face up and leave the turn going', () => {
    add('boast', {
      name: 'Boast',
      text: 'Show this card.',
      cost: 'nothing',
      canUse: (state, seat, lane) => (state.players[seat].lanes[lane]!.faceUp ? 'It is already face up.' : null),
      targets: [],
      resolve: (state) => ({ state }),
      after: 'faceUp',
    })
    // Everything in seat 0's lanes has it once they have lost a card.
    SOURCES.push((abilities, _, state, seat) => (state.players[seat].lost.length > 0 ? [...abilities, 'boast'] : abilities))
    const plain = table({ lanes: ['9S', 'KS'] }, { lanes: ['QC', '5C'] })
    expect(refuse(plain, use(1, 'boast'))).toBe('That card cannot do that.')
    const state = { ...plain, players: [{ ...plain.players[0], lost: [{ key: 'z', card: card('3C') }] }, plain.players[1]] }
    const after = act(state, use(1, 'boast'))
    expect(after.turn).toBe(0)
    expect(warot.viewFor(after, 1).players[0].lanes[1]).toEqual({ card: card('KS'), faceUp: true })
    expect(refuse(after, use(1, 'boast'))).toBe('It is already face up.')
  })

  it('refuses an ability the card does not have', () => {
    expect(refuse(table({ lanes: ['9S'] }, { lanes: ['QC'] }), use(0, 'joker'))).toBe('That card cannot do that.')
  })
})
