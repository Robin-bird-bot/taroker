import { describe, expect, it } from 'vitest'
import type { ConstellationId } from '.'
import { isJoker } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { keyOf, nameOf, type TableCard } from '../cards'
import { discardAction, playAction, powersNow, taroker } from '../rules'
import { newSkies } from '../skies'
import { tarotOf, withPlayer, type SkyNote, type TarokerState } from '../state'
import { act, altarStart, cards, choose, hold, missing, named, playNow, refusal, stack, table, throughAltar, totals } from '../testing'
import { returnsLeft } from '../view'

/* What the rare Constellations do during a round. */

const ME: Seat = 0
/** Player 0 goes first, in round 3, with nobody playing Rituals. `text` is their hand when the first turn starts. */
function begin(sky: ConstellationId, text?: string, seats = 2, tarots: Parameters<typeof hold>[3] = []): TarokerState {
  const state = { ...altarStart(seats, 5, sky), dealer: ME, turn: ME }
  return throughAltar(text === undefined ? state : hold(state, ME, text, tarots))
}
const mine = (state: TarokerState) => state.players[ME]
const sizes = (state: TarokerState) => state.players.map(({ hand }) => hand.length)
const turns = (state: TarokerState) => state.players.map(({ handsLeft, discardsLeft }) => [handsLeft, discardsLeft])
const play = (state: TarokerState, text: string, tarots: Parameters<typeof hold>[3] = []) => act(state, playAction(ME, cards(text), undefined, tarots))
const toss = (state: TarokerState, text: string) => act(state, discardAction(state.turn, cards(text)))
/** What the cards of player 0 are now, whatever they were before. */
const faces = (state: TarokerState) => mine(state).hand.map((card) => (isJoker(card) ? '*' : `${card.rank}${card.suit[0]}`)).join(' ')
/** Player 1 plays their first card. */
const back = (state: TarokerState) => act(state, playAction(state.turn, state.players[state.turn].hand.filter((card) => !isJoker(card)).slice(0, 1)))
/** What the Constellation did for or to a player, newest last. */
const notes = (state: TarokerState, seat: Seat = ME) => state.log.filter((entry): entry is SkyNote => entry.type === 'sky' && entry.seat === seat)
/** With this few turns left for everyone. */
const only = (state: TarokerState, handsLeft: number, discardsLeft = 0): TarokerState => state.players.reduce((next, _, seat) => withPlayer(next, seat, () => ({ handsLeft, discardsLeft })), state)
const sound = (state: TarokerState) => expect(missing(state)).toBeNull()
/** Everyone's hands lie on the table, and the last of them is played now. */
const lastHand = (state: TarokerState, text: string) => play(hold(withPlayer(only(state, 0), ME, () => ({ handsLeft: 1 })), ME, text), text)

describe('turns and places in the hand', () => {
  it('Centaurus gives two more play turns, and Ascended takes the discards', () => {
    expect([turns(begin('centaurus-rising')), turns(begin('centaurus-ascended'))]).toEqual([[[5, 2], [5, 2]], [[5, 0], [5, 0]]])
  })
  it('Lyra: 11 cards, or 9 and two more after every turn', () => {
    expect([sizes(begin('lyra-rising')), sizes(begin('canis-major-ascended'))]).toEqual([[11, 11], [11, 11]])
    let state = begin('lyra-ascended')
    expect(sizes(state)).toEqual([9, 9])
    state = back(play(state, named([mine(state).hand.find((card) => !isJoker(card))!]).replace(/(\w)\w*-(\w+)/, '$2$1')))
    expect(sizes(state)).toEqual([11, 11])
    expect(sizes(act(state, discardAction(ME, mine(state).hand.slice(0, 5))))).toEqual([13, 11])
  })
  it('Orion: one place for a hand with a Jack or an Ace, or one for each of them', () => {
    const after = (sky: ConstellationId, text: string) => sizes(play(begin(sky, text), text))[ME]
    expect([after('orion-rising', 'Jp Jc Js Ap Ac'), after('orion-rising', 'Kp Kc')]).toEqual([8, 7])
    expect([after('orion-ascended', 'Jp Jc Js Ap Ac'), after('orion-ascended', 'Jp *'), after('orion-ascended', 'Kp Kc')]).toEqual([12, 9, 7])
  })
  it('Hydrus Ascended gives three places for a straight, and Gemini Ascended for any hand', () => {
    const after = (sky: ConstellationId, text: string) => sizes(play(begin(sky, text), text))[ME]
    expect([after('hydrus-ascended', '5c 6p 7c 8c'), after('hydrus-ascended', 'Kp Kc'), after('gemini-ascended', 'Kp Kc')]).toEqual([10, 7, 10])
  })
  it('Taurus Ascended gives a place after every turn', () => expect(sizes(toss(begin('taurus-ascended', 'Kp Kc'), 'Kp'))[ME]).toBe(8))
  it('Andromeda Ascended takes a place for each victory, but one card is always left', () => {
    const at = (wins: number) => {
      const state = begin('andromeda-ascended', 'Kp Kc')
      return sizes(toss({ ...state, players: state.players.map((player) => ({ ...player, wins })) }, 'Kp Kc'))[ME]
    }
    expect([at(0), at(2), at(9)]).toEqual([7, 5, 1])
  })
  it('all the places are gone in the next round', () => {
    const state = play(begin('gemini-ascended', 'Kp Kc'), 'Kp Kc')
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null, skies: newSkies(['cloudy-sky', 'cloudy-sky']) }, { type: 'nextRound' })
    expect([sizes(next), mine(next).sky.grown]).toEqual([[7, 7], 0])
  })
  it('Cassiopeia Ascended gives another turn for a Queen, four times at most', () => {
    let state = begin('cassiopeia-ascended', 'Qp Qc')
    state = play(state, 'Qp Qc')
    expect(mine(state).handsLeft).toBe(3)
    expect(mine(play(begin('cassiopeia-ascended', 'Kp'), 'Kp')).handsLeft).toBe(2)
    for (let i = 0; i < 4; i++) state = playNow(back(state), 'Qp')
    expect([mine(state).handsLeft, mine(state).sky.plays, notes(state).length]).toEqual([2, 4, 4])
  })
  it('Aries: three cards of your choice go, or all of them, before you draw', () => {
    const asked = play(begin('aries-rising', 'Kp Kc 2c 3c 4s 9w 9s'), 'Kp Kc')
    expect(asked.pending).toMatchObject({ sky: 'aries-rising', seat: ME, of: 'hand', min: 3, max: 3 })
    expect(asked.pending).toMatchObject({ options: cards('2c 3c 4s 9w 9s').map(keyOf) })
    const state = choose(asked, 'cups-2', 'cups-3', 'swords-4')
    expect([mine(state).hand.length, named(mine(state).hand.slice(0, 2)), named(mine(state).discards)]).toEqual([7, 'wands-9 swords-9', 'cups-2 cups-3 swords-4'])
    expect(mine(state).discardsLeft).toBe(2)
    const all = play(begin('aries-ascended', 'Kp Kc 2c 3c 4s 9w 9s'), 'Kp Kc')
    expect([all.pending, mine(all).hand.length, mine(all).discards.length]).toEqual([null, 7, 5])
    ;[state, all].forEach(sound)
  })
  it('Aries asks nothing after somebody’s last turn', () => {
    const state = play(only(begin('aries-rising', 'Kp Kc 2c 3c 4s 9w 9s'), 1), 'Kp Kc')
    expect([state.pending, state.turn]).toEqual([null, 1])
  })
})

describe('drawing', () => {
  it('Boötes: everyone sees more of their first cards too, and throws as many away', () => {
    let state = { ...altarStart(2, 5, 'bootes-rising'), dealer: ME, turn: ME }
    const first = named(mine(state).hand)
    state = throughAltar(state)
    expect([sizes(state), state.pending]).toMatchObject([[9, 9], { sky: 'bootes-rising', seat: ME, min: 2, max: 2 }])
    expect(named(mine(state).hand).startsWith(first)).toBe(true)
    // Nobody else sees which ones they are.
    expect(taroker.viewFor(state, 1).pending).toMatchObject({ options: [], cards: [] })
    state = choose(state, ...mine(state).hand.slice(0, 2).map(keyOf))
    expect(state.pending).toMatchObject({ seat: 1 })
    state = choose(state, ...state.players[1].hand.slice(0, 2).map(keyOf))
    expect([state.phase, sizes(state), state.pending]).toEqual(['playing', [7, 7], null])
    // Three thrown away: five to look at, two of them go. The four that were kept are not among them.
    const kept = mine(state).hand.slice(3).map(keyOf)
    state = act(state, discardAction(ME, mine(state).hand.slice(0, 3)))
    expect(state.pending).toMatchObject({ seat: ME, min: 2 })
    const { options } = state.pending as { options: string[] }
    expect([options.length, options.filter((key) => kept.includes(key))]).toEqual([5, []])
    state = choose(state, ...options.slice(0, 2))
    expect(sizes(state)[ME]).toBe(7)
    sound(state)
  })
  it('Boötes Ascended shows twice as many', () => {
    let state = throughAltar({ ...altarStart(2, 5, 'bootes-ascended'), dealer: ME, turn: ME })
    expect([sizes(state), state.pending]).toMatchObject([[14, 14], { min: 7, max: 7 }])
    for (const seat of [0, 1]) state = choose(state, ...state.players[seat].hand.slice(7).map(keyOf))
    state = act(state, discardAction(ME, mine(state).hand.slice(0, 4)))
    expect(state.pending).toMatchObject({ min: 4, max: 4 })
    expect((state.pending as { options: string[] }).options).toHaveLength(8)
  })
  it('Boötes shows what there is when the pile runs out', () => {
    let state = throughAltar({ ...altarStart(2, 5, 'bootes-ascended'), dealer: ME, turn: ME })
    for (const seat of [0, 1]) state = choose(state, ...state.players[seat].hand.slice(7).map(keyOf))
    state = withPlayer(state, ME, ({ draw, away }) => ({ draw: draw.slice(0, 5), away: [...away, ...draw.slice(5)] }))
    state = act(state, discardAction(ME, mine(state).hand.slice(0, 4)))
    expect(state.pending).toMatchObject({ min: 1, max: 1 })
  })
  it('Pisces gives four more cards for a pair or two pairs', () => {
    expect(sizes(play(begin('pisces-rising', 'Kp Kc'), 'Kp Kc'))[ME]).toBe(11)
    expect(sizes(play(begin('pisces-rising', 'Kp Kc 3s 3w'), 'Kp Kc 3s 3w'))[ME]).toBe(11)
    expect(sizes(play(begin('pisces-rising', 'Kp Kc Ks'), 'Kp Kc Ks'))[ME]).toBe(7)
  })
  it('Virgo lets you name a rank for every pair, on top of drawing back up', () => {
    const asked = play(begin('virgo-rising', 'Kp Kc'), 'Kp Kc')
    expect([asked.pending, sizes(asked)[ME]]).toMatchObject([{ sky: 'virgo-rising', of: 'ranks', min: 1 }, 7])
    const had = mine(asked).hand.length
    const state = choose(asked, 'A')
    expect([mine(state).hand.length, mine(state).hand.at(-1)]).toMatchObject([had + 1, { rank: 'A' }])
    sound(state)
    // Everyone sees which rank it was, and not which card.
    expect(taroker.viewFor(state, 1).log.at(-1)).toMatchObject({ rank: 'A' })
    expect(JSON.stringify(taroker.viewFor(state, 1).log)).not.toContain('"own"')
    // With none of them left to draw, a new one is made. It belongs to no deck.
    const empty = withPlayer(asked, ME, ({ draw, away }) => ({ draw: draw.filter((card) => isJoker(card) || card.rank !== 'A'), away: [...away, ...draw.filter((card) => !isJoker(card) && card.rank === 'A')] }))
    const made = choose(empty, 'A')
    expect(mine(made).hand.at(-1)).toMatchObject({ rank: 'A', extra: expect.any(Number) })
    sound(made)
  })
  it('Virgo asks for nothing else', () => expect(play(begin('virgo-rising', 'Kp Kc Ks'), 'Kp Kc Ks').pending).toBeNull())
  it('Supernova: 3 cards in hand, and ten more on the 5th turn', () => {
    let state = begin('supernova')
    expect(sizes(state)).toEqual([3, 3])
    for (let i = 0; i < 2; i++) state = act(act(state, discardAction(ME, mine(state).hand.slice(0, 1))), discardAction(1, state.players[1].hand.slice(0, 1)))
    for (let i = 0; i < 2; i++) state = playNow(playNow(state, '2p'), '2p')
    expect([mine(state).turns, sizes(state), notes(state).at(-1)]).toMatchObject([5, [13, 3], { did: 'gave', cards: 10 }])
  })
  it('Supernova comes on the last turn when there are fewer', () => {
    let state = begin('supernova')
    state = withPlayer(playNow(only(state, 2), '2p'), ME, () => ({ discardsLeft: 0 }))
    state = playNow(state, '2p')
    expect([mine(state).turns, mine(state).handsLeft, sizes(state)[ME]]).toEqual([2, 1, 13])
  })
})

describe('cards that change', () => {
  /** Player 0 throws nothing they need, player 1 plays, and it is player 0's turn again. */
  const later = (state: TarokerState, text: string) => back(toss(state, text))
  it('Capricornus: Swords that have been there for a turn become Cups', () => {
    const first = begin('capricornus-rising', '9s Ks 2p 3p 4p 5w 6w')
    expect(faces(first)).toContain('9s')
    const state = later(stack(first, ME, 'Qs'), '2p')
    // The new one stays a Sword for now.
    expect(faces(state)).toBe('9c Kc 3p 4p 5w 6w Qs')
    expect(notes(state).at(-1)).toMatchObject({ did: 'changed', cards: 2 })
    sound(state)
  })
  it('Scorpius Ascended: the same for Wands', () => {
    expect(faces(later(stack(begin('scorpius-ascended', '9s Ks 2p 3p 4p 5w 6w'), ME, 'Qw'), '2p'))).toBe('9s Ks 3p 4p 5c 6c Qw')
  })
  it('Aquarius Ascended: Swords and Cups go up, the others down, from the second turn on', () => {
    const first = begin('aquarius-ascended', '9s Ks Ac 2p Ap 7w * 5c')
    expect(faces(first)).toBe('9s Ks Ac 2p Ap 7w * 5c')
    const state = later(first, '5c')
    expect(faces(state)).toBe('10s As Ac 2p Kp 6w *')
    sound(state)
  })
  it('Mercury: every suit is by chance, from the first turn on, and no rank changes', () => {
    const text = '9s Ks Ac 2p Ap 7w 5c'
    const state = begin('mercury', text)
    const ranks = (list: TableCard[]) => list.map((card) => (isJoker(card) ? '*' : card.rank)).join()
    expect(ranks(mine(state).hand)).toBe(ranks(cards(text)))
    expect(faces(state)).not.toBe(text)
    const [before, after] = [state, later(state, '9s')].map((each) => faces(each).split(' '))
    expect(after.slice(0, 6)).not.toEqual(before.slice(1))
  })
  it('Cancer: two cards become copies of two others, at the start of every turn', () => {
    const text = '9s Ks Ac 2p Ap 7w *'
    const state = begin('cancer-rising', text)
    const names = faces(state).split(' ')
    const was = text.split(' ')
    const changed = names.filter((name, i) => name !== was[i])
    expect(changed).toHaveLength(2)
    changed.forEach((name) => expect(names.filter((each) => each === name)).toHaveLength(2))
    expect(names[6]).toBe('*')
    sound(state)
  })
  it('Cancer leaves a hand with fewer than four cards alone', () => expect(named(mine(begin('cancer-rising', '9s Ks Ac *')).hand)).toBe('swords-9 swords-K cups-A joker-1'))
  it('Cancer Ascended: up to seven become anything, and Jokers stay', () => {
    const counts = new Set<number>()
    for (let seed = 1; seed < 60; seed++) {
      const state = throughAltar(hold({ ...altarStart(2, seed, 'cancer-ascended'), dealer: ME, turn: ME }, ME, '9s Ks Ac 2p Ap 7w *'))
      expect(mine(state).hand.at(-1)).toEqual({ joker: 1 })
      counts.add(notes(state).at(-1)?.cards ?? 0)
      sound(state)
    }
    expect([...counts].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
  it('Pluto: only 2s, 3s, 4s and 5s, and Jokers. The deck is itself again afterwards', () => {
    const state = begin('pluto')
    const all = state.players.flatMap(({ hand, draw }) => [...hand, ...draw])
    expect([...new Set(all.map((card) => (isJoker(card) ? '*' : card.rank)))].sort()).toEqual(['*', '2', '3', '4', '5'])
    expect(all.filter((card) => !isJoker(card) && card.rank === '2')).toHaveLength(2 * 13)
    sound(state)
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null, skies: newSkies(['cloudy-sky', 'cloudy-sky']) }, { type: 'nextRound' })
    expect(new Set([...mine(next).hand, ...mine(next).draw].map(nameOf)).size).toBe(54)
    sound(next)
  })
  it('what has changed is itself again in the next round', () => {
    const state = begin('mercury')
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null, skies: newSkies(['cloudy-sky', 'cloudy-sky']) }, { type: 'nextRound' })
    expect([...mine(next).hand, ...mine(next).draw].some(({ was }) => was !== undefined)).toBe(false)
    sound(next)
  })
  it('Uranus: one number for the round, that everyone can see, and always the same for a seed', () => {
    const rolls = new Set(Array.from({ length: 200 }, (_, seed) => altarStart(2, seed + 1, 'uranus').roll))
    expect([Math.min(...rolls), Math.max(...rolls)]).toEqual([1, 20])
    const state = play(begin('uranus', 'Kp Kc'), 'Kp Kc')
    expect([totals(state, ME), taroker.viewFor(state, 1).roll]).toEqual([[state.roll * 2], state.roll])
    expect(begin('uranus').roll).toBe(state.roll)
  })
})

describe('extra hands', () => {
  it('Monoceros plays a card by itself after every turn, for nothing', () => {
    const state = play(begin('monoceros-rising', 'Kp Kc 2c 3c 4s 9w 9s'), 'Kp Kc')
    expect([mine(state).played.map(({ hand }) => hand), mine(state).handsLeft, sizes(state)[ME]]).toEqual([['pair', 'high-card'], 2, 7])
    expect(state.log.filter((entry) => entry.type === 'play').at(-1)).toMatchObject({ isBySky: true })
    const thrown = toss(begin('monoceros-rising', 'Kp Kc 2c 3c 4s 9w 9s'), '2c')
    expect(mine(thrown).played).toHaveLength(1)
    ;[state, thrown].forEach(sound)
  })
  it('Pisces Ascended: a pair costs nothing, draws again at once, and the turn goes on', () => {
    let state = play(begin('pisces-ascended', 'Kp Kc 9s 9w 2p 3p 4s'), 'Kp Kc')
    expect([state.turn, turns(state)[ME], sizes(state)[ME]]).toEqual([ME, [3, 2], 7])
    state = play(state, '9s 9w')
    expect([state.turn, turns(state)[ME]]).toEqual([ME, [3, 2]])
    expect(refusal(hold(state, ME, 'Ks Kw'), playAction(ME, cards('Ks Kw')))).toMatch(/does not allow/)
    const done = playNow(state, 'Ks Kw 2c 2s')
    expect([done.turn, turns(done)[ME], sizes(done)[ME]]).toEqual([1, [2, 2], 7])
    // They may discard after it too.
    expect(turns(toss(hold(state, ME, '5p 6p'), '5p'))[ME]).toEqual([3, 1])
  })
  it('Gemini: nobody has to play the kind that someone else plays', () => {
    let state = play(begin('gemini-rising', 'Kp Kc'), 'Kp Kc')
    expect(state.players.map(({ sky }) => sky.kind)).toEqual(['pair', null])
    state = playNow(state, '2p 2c 2s')
    expect(state.players.map(({ sky }) => sky.kind)).toEqual(['pair', 'three-of-a-kind'])
    expect(refusal(hold(state, ME, '9p'), playAction(ME, cards('9p')))).toMatch(/does not allow/)
    expect(taroker.viewFor(state, ME).players[1].sky.kind).toBe('three-of-a-kind')
  })
})

describe('nobody is ever stuck', () => {
  it('lets someone discard who can play nothing and has no discards left', () => {
    const state = begin('canis-major-ascended', 'Kp Kc 2s 3w 4p 6c 7s')
    expect([turns(state)[ME], notes(state)]).toEqual([[3, 2], []])
    const empty = hold(withPlayer(state, ME, () => ({ discardsLeft: 0 })), ME, 'Kp Kc 2s 3w 4p 6c 7s 9s')
    // It is given as soon as it is their turn, so here it takes a round of turns.
    const round = act({ ...empty, turn: 1, soFar: empty.soFar }, discardAction(1, empty.players[1].hand.slice(0, 1)))
    expect([round.turn, turns(round)[ME], notes(round).at(-1)?.did]).toEqual([ME, [3, 1], 'helped'])
    // That costs them a play turn. The next time it is the same again, so it comes to an end.
    const first = toss(round, 'Kp Kc 2s')
    expect([first.turn, turns(first)[ME], sizes(first)[ME]]).toEqual([1, [2, 0], 11])
    sound(first)
  })
  const stuck = (text: string, tarots: Parameters<typeof hold>[3] = [], handsLeft = 3) => {
    const state = begin('gemini-rising', text, 2, tarots)
    const ready = withPlayer(state, ME, ({ sky }) => ({ handsLeft, discardsLeft: 0, sky: { ...sky, kind: 'flush' as const } }))
    return act({ ...ready, turn: 1 }, discardAction(1, ready.players[1].hand.slice(0, 1)))
  }
  it('is over after the last play turn, also when every one of them goes into discarding', () => {
    let state = stuck('Kp Kc 2s 3w 4p 6c 7s', [], 1)
    expect([state.turn, turns(state)[ME]]).toEqual([ME, [1, 1]])
    state = toss(state, 'Kp')
    expect(turns(state)[ME]).toEqual([0, 0])
    sound(state)
  })
  it('a discard from Death is a real one, and costs no play turn', () => {
    const state = act(stuck('Kp Kc 2s 3w 4p 6c 7s', ['death']), { type: 'tarot', seat: ME, tarot: 'death' })
    expect(turns(toss(state, 'Kp'))[ME]).toEqual([3, 0])
  })
  it('the discard is gone again if a Tarot finds them a hand after all', () => {
    const state = hold(stuck('Kp Kc 2s 3w 4p 6c 7s'), ME, '2c 4c 6c 8c 10c')
    const done = play(state, '2c 4c 6c 8c 10c')
    expect([done.turn, turns(done)[ME]]).toEqual([1, [2, 0]])
  })
  it('ends the round for someone with nothing left to draw', () => {
    const state = begin('canis-major-ascended', 'Kp Kc 2s 3w')
    const empty = withPlayer(state, ME, ({ draw, away }) => ({ discardsLeft: 0, draw: [], away: [...away, ...draw] }))
    const round = act({ ...empty, turn: 1 }, discardAction(1, empty.players[1].hand.slice(0, 1)))
    expect([round.turn, mine(round).handsLeft, notes(round).at(-1)?.did]).toEqual([1, 0, 'stuck'])
  })
})

describe('powers', () => {
  it('Sagittarius: a Sword takes its value off a rival’s hand, as often as you like, and uses no turn', () => {
    let state = table(begin('sagittarius-rising', 'Ks 5s 9c *'), 1, '9p 9w')
    expect(powersNow(taroker.viewFor(state, ME))).toEqual([{ sky: 'sagittarius-rising', uses: [{ cards: ['swords-K'], on: { seat: 1, hand: 0 } }, { cards: ['swords-5'], on: { seat: 1, hand: 0 } }] }])
    state = act(state, { type: 'power', seat: ME, sky: 'sagittarius-rising', cards: ['swords-K'], on: { seat: 1, hand: 0 } })
    expect([totals(state, 1), named(mine(state).discards), state.turn, turns(state)[ME]]).toEqual([[5], 'swords-K', ME, [3, 2]])
    state = act(state, { type: 'power', seat: ME, sky: 'sagittarius-rising', cards: ['swords-5'], on: { seat: 1, hand: 0 } })
    expect([totals(state, 1), powersNow(taroker.viewFor(state, ME))]).toEqual([[0], []])
    sound(state)
  })
})

describe('Tarots', () => {
  it('Crux: all of them come back at the end of the round', () => {
    const state = act(begin('crux-rising', 'Kp Kc', 2, ['fool', 'star']), { type: 'tarot', seat: ME, tarot: 'fool' })
    const done = play(state, 'Kp Kc', ['star'])
    expect(mine(done).tarots).toEqual([])
    const next = act({ ...done, phase: 'roundEnd', winners: [ME], todo: [], pending: null }, { type: 'nextRound' })
    expect(mine(next).tarots).toEqual(expect.arrayContaining(['fool', 'star']))
    sound(next)
  })
  it('Crux: the round that is over stays as it was, so that it can be played on from there again', () => {
    const done = play(begin('crux-rising', 'Kp Kc', 2, ['fool', 'star']), 'Kp Kc', ['star'])
    const over: TarokerState = { ...done, phase: 'roundEnd', winners: [ME], todo: [], pending: null }
    const before = JSON.stringify(over)
    const first = act(over, { type: 'nextRound' })
    expect(JSON.stringify(over)).toBe(before)
    expect(act(over, { type: 'nextRound' })).toEqual(first)
  })
  it('Crux Ascended: they come back after every hand you play, but no Fools', () => {
    const state = act(begin('crux-ascended', 'Kp Kc', 2, ['fool', 'star']), { type: 'tarot', seat: ME, tarot: 'fool' })
    const done = play(state, 'Kp Kc', ['star'])
    expect([done.turn, mine(done).tarots]).toEqual([1, ['star']])
    // The one on the hand goes on doing what it does there.
    expect(mine(done).played[0].tarots).toHaveLength(1)
    expect(totals(done, ME)).toEqual(totals(play(begin('cloudy-sky', 'Kp Kc', 2, ['star']), 'Kp Kc', ['star']), ME))
    sound(done)
  })
  it('Crux Ascended: a discard brings nothing back, so nobody can go on discarding for ever', () => {
    const state = act(begin('crux-ascended', 'Kp Kc 2s 3w', 2, ['death']), { type: 'tarot', seat: ME, tarot: 'death' })
    const thrown = back(toss(state, '2s'))
    expect([thrown.turn, mine(thrown).tarots, turns(thrown)[ME]]).toEqual([ME, [], [3, 2]])
    expect(mine(play(thrown, 'Kp Kc')).tarots).toEqual(['death'])
  })
  it('Crux Ascended: also after the last hand of the round', () => {
    const state = only(begin('crux-ascended', 'Kp Kc', 2, ['star']), 1)
    expect(mine(play(state, 'Kp Kc', ['star'])).tarots).toEqual(['star'])
  })
  it('Crux Ascended: each of them comes back three times, and then only when the round is over', () => {
    let state = begin('crux-ascended', '2c', 2, ['star', 'fool'])
    const four = ['2c', '3p', '4s', '5w']
    const playStar = (time: number) => play(hold(only(state, 3), ME, four[time], ['star', 'fool']), four[time], ['star'])
    for (const time of [0, 1, 2]) {
      state = playStar(time)
      expect([mine(state).tarots, mine(state).sky.returned]).toEqual([expect.arrayContaining(['star']), { star: time + 1 }])
      expect(returnsLeft(taroker.viewFor(state, ME), 'star')).toBe(2 - time)
      state = back(state)
    }
    state = playStar(3)
    expect(mine(state).tarots).toEqual(['fool'])
    expect(state.log.findLast(({ type }) => type === 'sky')).toMatchObject({ did: 'rests', seat: ME, tarots: 1, own: { tarots: ['star'] } })
    // Nobody else learns which one it was.
    expect(taroker.viewFor(state, 1).log.findLast(({ type }) => type === 'sky')).not.toHaveProperty('own')
    expect(taroker.viewFor(state, 1).returned).toBeUndefined()
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null }, { type: 'nextRound' })
    expect(mine(next).tarots.filter((held) => tarotOf(held) === 'star')).toHaveLength(1)
    expect(mine(next).sky.returned).toBeUndefined()
    sound(next)
  })
  it('Crux Ascended: counts for each Tarot by itself, and a used Fool goes back to the deck', () => {
    let state = play(only(begin('crux-ascended', 'Kp Kc', 2, ['star', 'moon', 'fool']), 3), 'Kp Kc', ['star'])
    expect([returnsLeft(taroker.viewFor(state, ME), 'star'), returnsLeft(taroker.viewFor(state, ME), 'moon'), returnsLeft(taroker.viewFor(state, ME), 'fool')]).toEqual([2, 3, 0])
    state = act(hold(back(state), ME, '2c', ['fool']), { type: 'tarot', seat: ME, tarot: 'fool' })
    const next = act({ ...state, phase: 'roundEnd', winners: [ME], todo: [], pending: null }, { type: 'nextRound' })
    // It may have been drawn from the deck again for the new round, but it was not simply handed back.
    expect(next.players[ME].tarots.length + next.players[ME].tarotDeck.length).toBe(state.players[ME].tarots.length + state.players[ME].tarotDeck.length + 1)
    sound(next)
  })
  it('Saturn: everyone draws one more at the start', () => {
    const counts = (sky: ConstellationId) => altarStart(2, 5, sky).players.map(({ tarots }) => tarots.length)
    expect(counts('saturn')).toEqual(counts('cloudy-sky').map((count) => count + 1))
  })
  it('Eclipse: no altar, no Tarots, and Rituals wait for the next round', () => {
    const base = altarStart(2, 5, 'cloudy-sky')
    const next = act({ ...withPlayer(base, ME, () => ({ active: [{ id: 220 }] })), phase: 'roundEnd', winners: [ME], skies: newSkies(['eclipse', 'cloudy-sky', 'cloudy-sky']) } as TarokerState, { type: 'nextRound' })
    expect([next.constellation, next.phase, sizes(next)]).toEqual(['eclipse', 'playing', [7, 7]])
    expect(mine(next).active).toMatchObject([{ id: 220, waits: true }])
    const { turn } = next
    expect(refusal(hold(next, turn, 'Kp', ['fool']), { type: 'tarot', seat: turn, tarot: 'fool' })).toMatch(/No Tarots/)
    const after = act({ ...next, phase: 'roundEnd', winners: [ME], todo: [], pending: null }, { type: 'nextRound' })
    expect(mine(throughAltar(after)).active).toMatchObject([{ id: 220 }])
    expect(sizes(throughAltar(after))[ME]).toBe(8)
  })
})

describe('Black Hole, Neptune, Jupiter, Mars and Comet', () => {
  it('set how many cards and turns everyone has', () => {
    expect((['black-hole', 'neptune', 'jupiter', 'supernova'] as const).map((sky) => sizes(begin(sky))[ME])).toEqual([3, 5, 12, 3])
    expect((['mars', 'comet'] as const).map((sky) => turns(begin(sky))[ME])).toEqual([[3, 6], [1, 5]])
  })
  it('Mars takes half of all that was thrown away off the score, rounded down', () => {
    let state = toss(begin('mars', 'Kp 9c 3s *'), 'Kp *')
    const { score } = taroker.viewFor(state, 1).players[ME]
    expect([mine(state).gains, score]).toEqual([[{ sky: 'mars', points: -11 }], -11])
    state = toss(hold(back(state), ME, '3s 2c'), '3s')
    expect(mine(state).gains).toEqual([{ sky: 'mars', points: -13 }])
  })
})

describe('the end of the round', () => {
  /** Player 0 plays the last hand of the round, and player 1 has these on the table. */
  const finish = (sky: ConstellationId, last: string, theirs: string, change: (state: TarokerState) => TarokerState = (state) => state, seats = 2) =>
    lastHand(change(table(begin(sky, undefined, seats), 1, theirs)), last)
  const wins = (state: TarokerState) => state.players.map((player) => player.wins)
  const having = (...counts: number[]) => (state: TarokerState): TarokerState => ({ ...state, players: state.players.map((player, seat) => ({ ...player, wins: counts[seat], constellations: Array(counts[seat]).fill('cloudy-sky') })) })

  it('Libra: whoever is closest to 60 wins, also from above', () => {
    const below = finish('libra-rising', 'Kp Kc 9s 9w', 'Kp Kc Ks Kw')
    // 44 is 16 away, and 62 only 2.
    expect([below.winners, below.phase]).toEqual([[1], 'roundEnd'])
    expect(finish('libra-rising', '10p 10c 10s Kp Kc', '9p 9c').winners).toEqual([0])
  })
  it('Libra: 50 and 70 share it, like any tie', () => {
    const state = lastHand(table(table(begin('libra-rising'), 1, '10p 10c 10s 10w'), 1, '10p 10c'), 'Kp Kc')
    expect(state.winners).toEqual([1])
    const both = lastHand(table(table(begin('libra-rising'), 1, '10p 10c 10s 10w'), 1, '10p 10c'), '10p 10c 10s 10w')
    expect([both.players.map((_, seat) => totals(both, seat).reduce((sum, each) => sum + each)), both.winners]).toEqual([[50, 70], [0, 1]])
  })
  it('Libra Ascended gives 50 for exactly as many Cups and Swords as the others', () => {
    const state = finish('libra-ascended', 'Kp Kc *', '9c 9s')
    expect(state.players.map(({ gains }) => gains)).toEqual([[{ sky: 'libra-ascended', points: 50 }], []])
    expect(state.winners).toEqual([0])
  })
  it('Sagittarius Ascended: one hand each for free, until somebody has 100', () => {
    let state = begin('sagittarius-ascended', 'Kp Kc Ks Kw')
    state = playNow(state, 'Kp Kc Ks Kw')
    expect([state.turn, turns(state)[ME]]).toEqual([1, [3, 2]])
    state = playNow(playNow(state, '9p 9c'), '10p Jp Qp Kp Ap')
    // That is 134. Player 1 has one more turn.
    expect([state.turn, state.players.map(({ handsLeft }) => handsLeft), notes(state).at(-1)?.did]).toEqual([1, [0, 1], 'won'])
    state = playNow(state, '10p Jp Qp Kp Ap')
    expect([state.phase, state.winners]).toEqual(['roundEnd', [0]])
  })
  it('Sagittarius Ascended: what a King gives with Tome of Martyrs comes on top of the last turn, also for whoever has 100', () => {
    const left = (who: number) => {
      let state = begin('sagittarius-ascended', 'Kp Kc Ks Kw')
      state = withPlayer(state, who, () => ({ active: [{ id: 84 }] }))
      const king = () => (state = act(hold(state, state.turn, 'Kp Kw 2c'), { type: 'power', seat: state.turn, ritual: 84, cards: ['wands-K'] }))
      if (who === ME) king()
      state = playNow(state, 'Qp Qc Qs Qw')
      if (who === 1) king()
      state = playNow(playNow(state, '3p'), '10p Jp Qp Kp Ap')
      expect(state.raceOver).toBe(true)
      return state.players.map(({ handsLeft }) => handsLeft)
    }
    expect([left(2), left(ME), left(1)]).toEqual([[0, 1], [1, 1], [0, 2]])
  })
  it('Sagittarius Ascended ends when the cards have run out', () => {
    let state = begin('sagittarius-ascended')
    let steps = 0
    while (state.phase === 'playing' && steps++ < 200) {
      const { turn } = state
      const low = state.players[turn].hand.filter((card) => !isJoker(card))
      state = act({ ...state, players: state.players.map((player) => ({ ...player, played: [] })) }, playAction(turn, (low.length > 0 ? low : state.players[turn].hand).slice(0, 1)))
    }
    expect(state.phase).toBe('roundEnd')
  })
  it('Comet and Aurora count as two victories, but never more than are needed', () => {
    for (const sky of ['comet', 'aurora'] as const) {
      const state = finish(sky, 'Kp Kc', '9p 9c')
      expect([wins(state), mine(state).constellations]).toEqual([[2, 0], [sky, sky]])
      const goal = state.settings.wins
      const last = finish(sky, 'Kp Kc', '9p 9c', having(goal - 1, 0))
      expect([wins(last), last.phase]).toEqual([[goal, 0], 'gameOver'])
      ;[state, last].forEach(sound)
    }
  })
  it('Blood Moon takes a victory from everyone under 100, the winner too, and nobody goes below 0', () => {
    const state = finish('blood-moon', 'Kp Kc', '9p 9c', having(2, 0))
    expect([wins(state), state.winners]).toEqual([[2, 0], [0]])
    const goal = state.settings.wins
    const almost = finish('blood-moon', 'Kp Kc', '9p 9c', having(goal - 1, 2))
    expect([wins(almost), almost.phase]).toEqual([[goal - 1, 1], 'roundEnd'])
    ;[state, almost].forEach(sound)
  })
  it('Blood Moon leaves someone with 100 alone', () => {
    const rich = lastHand(table(having(1, 1)(begin('blood-moon')), 0, 'Kp Kc Ks Kw'), '10p Jp Qp Kp Ap')
    expect(wins(rich)).toEqual([2, 0])
  })
  it('False Star: nobody wins, and everyone gets a Tarot for every 40 points', () => {
    const before = begin('false-star')
    const state = finish('false-star', '10p Jp Qp Kp Ap', 'Kp Kc Ks Kw', (now) => table(now, 0, '9p 9c'))
    expect([wins(state), state.winners, state.phase]).toEqual([[0, 0], [], 'roundEnd'])
    // 82 + 18 is 100, and that is two. 62 is one.
    expect(state.players.map(({ tarots }, seat) => tarots.length - (seat === ME ? 0 : before.players[seat].tarots.length))).toEqual([2, 1])
    sound(state)
  })
  it('Invasion takes three Tarots from the winner, or all they have', () => {
    const state = finish('invasion', 'Kp Kc', '9p 9c')
    expect(state.winners).toEqual([0])
    const rich = lastHand(table(begin('invasion'), 1, '9p 9c'), 'Kp Kc')
    expect(rich.players[1].tarots).toHaveLength(begin('invasion').players[1].tarots.length)
    const held = act(withPlayer(hold(withPlayer(only(table(begin('invasion'), 1, '9p 9c'), 0), ME, () => ({ handsLeft: 1 })), ME, 'Kp Kc', ['fool', 'star', 'moon', 'sun']), ME, (player) => player), playAction(ME, cards('Kp Kc')))
    expect([mine(held).tarots.length, notes(held).at(-1)]).toMatchObject([1, { did: 'took', tarots: 3 }])
    ;[state, held].forEach(sound)
  })
})
