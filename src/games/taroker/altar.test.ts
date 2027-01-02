import { describe, expect, it } from 'vitest'
import { newSkies } from './skies'
import { RITUALS as TEXTS } from '../../data'
import { freePlaces, partnersOf } from './altar'
import { chooseMove } from './bots'
import { keyOf } from './cards'
import { constellation } from './constellations'
import { RITUAL_IDS, RITUALS, typeOf } from './rituals'
import { taroker } from './rules'
import { ritualCopy, withPlayer, type RitualId, type TarokerState } from './state'
import { act, altarStart, altarWith, choose, holdRituals, missing, lay, newRound, playRituals, refusal, start, throughAltar, withRituals } from './testing'

const [HEARTINESS, MAGIC, SCOUTING, TRAITORS, RITUALS_TOME, EXPANSION, FORTUNE, CHANCE] = [85, 206, 75, 79, 236, 68, 66, 59]
const [ETERNATOME, PERMAPOTION, HANDS, DECKSIGHT, SIZE, WRAPS, SHOVEL, MAP] = [48, 49, 220, 54, 218, 71, 72, 73]
const ME = 0
const view = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const place = (ritual: RitualId, partner?: RitualId) => ({ type: 'place', seat: ME, ritual, ...(partner !== undefined && { partner }) }) as const
const roundOver = (state: TarokerState): TarokerState => ({ ...state, phase: 'roundEnd', winners: [ME] })

it('has an entry for each of the 88 Rituals', () => {
  expect(RITUAL_IDS).toHaveLength(88)
  // And one for each of the four copies that can be in a deck.
  expect(Object.keys(RITUALS).map(Number).sort()).toEqual([1, 2, 3, 4].flatMap((nth) => RITUAL_IDS.map((id) => ritualCopy(id, nth))).sort())
  expect(['potion', 'tome', 'relic', 'bounty', 'sigil', 'specialty'].map((type) => TEXTS.filter((each) => each.type === type).length)).toEqual([20, 19, 13, 11, 22, 3])
})

describe('the Ritual deck', () => {
  it('deals everyone 3 of their own 88', () => {
    for (const { rituals, ritualDeck } of altarStart(4).players) {
      expect([rituals.length, ritualDeck.length]).toEqual([3, 85])
      expect([...rituals, ...ritualDeck].sort()).toEqual([...RITUAL_IDS].sort())
    }
  })
  it('fills the winner up to 3 and the others up to 5, and nobody loses one', () => {
    const ended = roundOver(start(3))
    expect(act(ended, { type: 'nextRound' }).players.map(({ rituals }) => rituals.length)).toEqual([3, 5, 5])
    const rich = holdRituals(ended, 1, RITUAL_IDS.slice(0, 7))
    expect(act(rich, { type: 'nextRound' }).players[1].rituals).toEqual(RITUAL_IDS.slice(0, 7))
  })
  it('shuffles the used ones back in when it runs out', () => {
    const state = withPlayer(roundOver(start(2)), 1, () => ({ rituals: [85, 86], ritualDeck: [87], usedRituals: RITUAL_IDS.filter((id) => ![85, 86, 87].includes(id)) }))
    const { rituals, ritualDeck, usedRituals } = act(state, { type: 'nextRound' }).players[1]
    expect(rituals.slice(0, 3)).toEqual([85, 86, 87])
    expect([rituals.length, ritualDeck.length, usedRituals.length]).toEqual([5, 83, 0])
  })
})

describe('the altar', () => {
  it('waits for everyone, whoever is ready first, before the first turn', () => {
    let state: TarokerState = { ...altarStart(3), dealer: 1, turn: 1 }
    for (const [seat, waiting] of [[2, [0, 1, 2]], [0, [0, 1]], [1, [1]]] as const) {
      expect(taroker.waitingFor(state)).toEqual(waiting)
      state = act(state, { type: 'begin', seat })
    }
    expect([state.phase, state.turn, taroker.waitingFor(state)]).toEqual(['playing', 1, [1]])
  })
  it('has one place in the first round of a game, two in the second, and three from then on', () => {
    for (const [round, places] of [[1, 1], [2, 2], [3, 3], [7, 3]]) {
      let state: TarokerState = { ...altarWith([85, 86, 87, 88]), round }
      for (const id of [85, 86, 87, 88].slice(0, places)) state = act(state, place(id))
      expect(refusal(state, place(88))).toMatch(/full|do not hold/)
      expect(refusal(state, place([85, 86, 87, 88][places]))).toMatch(/full/)
      // A Sigil from an earlier round takes one of them.
      const old = withPlayer({ ...altarWith([85]), round }, ME, () => ({ active: [{ id: HANDS }] }))
      expect(freePlaces(view(old))).toBe(places - 1)
    }
  })
  it('lets nobody play a hand before that', () => {
    const state = altarWith([])
    expect(refusal(state, { type: 'play', seat: ME, cards: [keyOf(state.players[ME].hand[0])] })).toMatch(/altar/)
    expect(refusal(act(state, { type: 'begin', seat: 1 }), { type: 'begin', seat: 1 })).toMatch(/done at the altar/)
    expect(refusal(state, { type: 'begin', seat: 9 })).toMatch(/no such player/)
    expect(refusal(start(3), { type: 'begin', seat: start(3).turn })).toMatch(/start of a round/)
  })
  it('takes three, and gives them back', () => {
    let state = altarWith([85, 86, 87, 88])
    for (const id of [85, 86, 87]) state = act(state, place(id))
    expect(freePlaces(view(state))).toBe(0)
    expect(refusal(state, place(88))).toMatch(/full/)
    expect(refusal(state, place(85))).toMatch(/do not hold/)
    state = act(act(state, { type: 'takeBack', seat: ME, place: 1 }), place(88))
    expect(view(state).altar.map(({ id }) => id)).toEqual([85, 87, 88])
    state = throughAltar(state)
    expect(state.players[ME].active.map(({ id }) => id)).toEqual([85, 87, 88])
    expect(state.players[ME].rituals).toEqual([86])
    expect(missing(state)).toBeNull()
  })
  it('throws away what you do not want', () => {
    let state = altarWith([85, 86])
    expect(refusal(state, { type: 'throwAway', seat: ME, ritual: 99 })).toMatch(/do not have/)
    state = act(state, { type: 'throwAway', seat: ME, ritual: 85 })
    expect([state.players[ME].rituals, state.players[ME].usedRituals]).toEqual([[86], [85]])
    expect(missing(state)).toBeNull()
  })
  it('asks for a partner where one is needed', () => {
    const state = altarWith([ETERNATOME, PERMAPOTION, SCOUTING, HEARTINESS, RITUALS_TOME])
    expect(partnersOf(view(state), ETERNATOME)).toEqual([SCOUTING])
    expect(partnersOf(view(state), PERMAPOTION)).toEqual([HEARTINESS])
    expect(partnersOf(view(state), HEARTINESS)).toBeNull()
    expect(refusal(state, place(ETERNATOME))).toMatch(/Pick what/)
    expect(refusal(state, place(ETERNATOME, HEARTINESS))).toMatch(/cannot be played with/)
    const laid = act(state, place(ETERNATOME, SCOUTING))
    expect(view(laid).altar).toEqual([{ id: ETERNATOME, with: SCOUTING }])
    // The attached one is gone from the hand too.
    expect(refusal(laid, place(SCOUTING))).toMatch(/do not hold/)
    expect(refusal(altarWith([ETERNATOME, HEARTINESS]), place(ETERNATOME))).toMatch(/nothing to play it with/)
  })
  it('puts Linen Wraps around a Relic, on the altar already or not, in the same place', () => {
    const first = act(act(altarWith([WRAPS, EXPANSION]), place(EXPANSION)), place(WRAPS, EXPANSION))
    const both = act(altarWith([WRAPS, EXPANSION]), place(WRAPS, EXPANSION))
    for (const state of [first, both]) {
      expect(view(state).altar).toEqual([{ id: EXPANSION, wrapped: true }])
      expect(freePlaces(view(state))).toBe(2)
    }
    let full = altarWith([85, 86, EXPANSION, WRAPS])
    for (const id of [85, 86, EXPANSION]) full = act(full, place(id))
    expect(view(act(full, place(WRAPS, EXPANSION))).altar).toHaveLength(3)
    expect(refusal(altarWith([WRAPS, CHANCE]), place(WRAPS))).toMatch(/nothing to play it with/)
  })
  it('finds a Relic or Tome with Relic Shovel and Relic Map', () => {
    let state = withPlayer(altarWith([SHOVEL, MAP]), ME, ({ ritualDeck }) => ({ ritualDeck: ritualDeck.filter((id) => id !== FORTUNE && id !== HEARTINESS), usedRituals: [FORTUNE, HEARTINESS] }))
    expect(partnersOf(view(state), SHOVEL)).toEqual([FORTUNE])
    const found = partnersOf(view(state), MAP)!
    expect(found).toContain(TRAITORS)
    expect(found.every((id) => ['relic', 'tome'].includes(typeOf(id)))).toBe(true)
    state = playRituals(state, [SHOVEL, FORTUNE], [MAP, EXPANSION])
    expect(state.players[ME].active.map(({ id }) => id)).toEqual([FORTUNE, EXPANSION])
    expect(state.players[ME].usedRituals.sort()).toEqual([SHOVEL, MAP, HEARTINESS].sort())
    expect(missing(state)).toBeNull()
    expect(refusal(altarWith([SHOVEL]), place(SHOVEL))).toMatch(/nothing to play it with/)
  })
  it('keeps everything you do there hidden until all are ready: not even the log says anything', () => {
    const empty = withPlayer(altarWith([HEARTINESS, MAGIC, SCOUTING]), ME, () => ({ active: [{ id: HANDS }] }))
    const kept = { ...empty, players: empty.players.map((player) => ({ ...player, choosing: player.choosing && { ...player.choosing, before: { active: player.active, rituals: player.rituals.length } } })) }
    const before = view(kept, 1)
    expect([before.players[ME].active, before.players[ME].ritualsInHand, before.players[ME].isChoosing]).toEqual([[{ id: HANDS }], 3, true])
    let state = kept
    for (const action of [place(HEARTINESS), { type: 'throwAway', seat: ME, ritual: HANDS }, { type: 'throwAway', seat: ME, ritual: SCOUTING }] as const) {
      state = act(state, action)
      expect(view(state, 1)).toEqual(before)
    }
    expect([view(state).altar, view(state).players[ME].active, view(state).rituals]).toEqual([[{ id: HEARTINESS }], [], [HEARTINESS, MAGIC]])
    // They are told that you are ready, and no more.
    state = act(state, { type: 'begin', seat: ME })
    const ready = view(state, 1)
    expect(ready).toEqual({ ...before, players: before.players.map((player, seat) => (seat === ME ? { ...player, isChoosing: false } : player)) })
    state = throughAltar(state)
    expect(view(state, 1).players[ME].active).toEqual([{ id: HEARTINESS }])
    expect(view(state, 1).log.slice(-2)).toMatchObject([{ ritual: HANDS, did: 'away' }, { ritual: HEARTINESS, did: 'placed' }])
  })
  it('can be saved and loaded at any moment', () => {
    let kept = altarWith([ETERNATOME, TRAITORS, SCOUTING, 58])
    let saved = kept
    const both = (step: (state: TarokerState) => TarokerState) => {
      kept = step(kept)
      saved = step(JSON.parse(JSON.stringify(saved)))
      expect(saved).toEqual(kept)
    }
    both((state) => act(state, place(ETERNATOME, TRAITORS)))
    both((state) => act(state, place(58)))
    for (const seat of [ME, 2, 1]) both((state) => act(state, { type: 'begin', seat }))
    expect(kept.pending).toMatchObject({ ritual: TRAITORS, of: 'ranks', min: 4 })
    both((state) => choose(state, '2', '3', '4', '5'))
    expect(kept.pending).toMatchObject({ ritual: 58, min: 3 })
    both((state) => choose(state, '6', '7', '8'))
    both((state) => act(state, chooseMove(view(state, state.turn))))
    expect(missing(kept)).toBeNull()
  })
})

describe('choosing at the same time', () => {
  /** Every bot plays its Rituals, in this order of getting ready. */
  const chooseAll = (state: TarokerState, order: number[]) => {
    for (const seat of order) while (state.players[seat].choosing?.isReady === false) state = act(state, chooseMove(view(state, seat)))
    return state
  }
  it.each([2, 3, 4])('gives the same result in any order, and tells the others nothing on the way, with %i players', (seats) => {
    for (let seed = 1; seed <= 12; seed++) {
      let state = { ...altarStart(seats, seed), round: 1 + (seed % 3) }
      // Something to throw away as well.
      state = { ...state, players: state.players.map((player) => ({ ...player, active: [{ id: SIZE }], ritualDeck: player.ritualDeck.filter((id) => id !== SIZE), rituals: player.rituals.filter((id) => id !== SIZE) })) }
      state = { ...state, players: state.players.map((player) => ({ ...player, choosing: { altar: [], isReady: false, before: { active: player.active, rituals: player.rituals.length } } })) }
      const seatsNow = state.players.map((_, seat) => seat)
      const usual = chooseAll(state, seatsNow)
      for (const order of [[...seatsNow].reverse(), [...seatsNow.slice(1), 0]]) expect(chooseAll(state, order)).toEqual(usual)
      let now = state
      for (const seat of seatsNow.slice(0, -1)) {
        const others = seatsNow.filter((other) => other !== seat)
        while (now.players[seat].choosing?.isReady === false) {
          const next = act(now, chooseMove(view(now, seat)))
          for (const other of others) {
            const hide = (state: TarokerState) => JSON.stringify(view(state, other)).replaceAll(/"isChoosing":(true|false)/g, '')
            expect(hide(next)).toBe(hide(now))
          }
          now = next
        }
      }
    }
  })
  it.each([2, 3, 4])('goes on to the first turn with none, one, two or three Rituals each, with %i players', (seats) => {
    // Potions and Bounties, which ask nothing.
    const plain = [85, 97, 104]
    for (const count of [0, 1, 2, 3]) {
      let state: TarokerState = { ...altarStart(seats, count + 1), round: 3 }
      for (let seat = 0; seat < seats; seat++) state = holdRituals(state, seat, plain)
      for (let seat = 0; seat < seats; seat++) {
        for (const ritual of plain.slice(0, count)) state = act(state, { type: 'place', seat, ritual })
        state = act(state, { type: 'begin', seat })
      }
      expect([state.phase, state.pending, missing(state)]).toEqual(['playing', null, null])
      expect(state.players.map(({ active }) => active.length)).toEqual(Array(seats).fill(count))
    }
    // And everyone with another number.
    let state: TarokerState = { ...altarStart(seats, 9), round: 3 }
    for (let seat = 0; seat < seats; seat++) state = holdRituals(state, seat, plain)
    for (let seat = seats - 1; seat >= 0; seat--) {
      for (const ritual of plain.slice(0, seat)) state = act(state, { type: 'place', seat, ritual })
      state = act(state, { type: 'begin', seat })
    }
    expect([state.phase, ...state.players.map(({ active }) => active.length), missing(state)]).toEqual(['playing', ...Array.from({ length: seats }, (_, seat) => seat), null])
  })
  it('shows everything at once, and starts it player by player from the dealer', () => {
    let state: TarokerState = { ...altarWith([TRAITORS]), dealer: 1, turn: 1 }
    state = holdRituals(holdRituals(state, 1, [58]), 2, [HEARTINESS])
    state = throughAltar(lay(lay(lay(state, 0, TRAITORS), 1, 58), 2, HEARTINESS))
    expect(state.log.slice(1)).toMatchObject([{ seat: 1, ritual: 58 }, { seat: 2, ritual: HEARTINESS }, { seat: 0, ritual: TRAITORS }].map((each) => ({ ...each, did: 'placed' })))
    // Player 1 is asked first. What the others chose can be seen, but does nothing yet.
    expect(state.pending).toMatchObject({ seat: 1, ritual: 58 })
    expect(view(state, 1).players[2].active).toEqual([{ id: HEARTINESS, waits: true }])
    state = choose(state, '2', '3', '4')
    expect(state.pending).toMatchObject({ seat: 0, ritual: TRAITORS })
    expect(state.players[2].active).toEqual([{ id: HEARTINESS }])
    state = choose(state, '5', '6', '7', '8')
    expect([state.phase, state.turn, state.players[0].active[0].waits]).toEqual(['playing', 1, undefined])
  })
  it('counts nothing of a player whose Rituals have not started, when another changes the round', () => {
    // Relic of Stars gives everyone a play more. Relic of Swiftness, which starts after it, then makes 2 hands of each turn.
    let state: TarokerState = { ...altarWith([69]), skies: newSkies(['taurus', 'leo', 'virgo']) }
    const plays = constellation('taurus').extraPlays ?? 0
    state = holdRituals(state, 1, [63])
    state = choose(throughAltar(lay(lay(state, 0, 69), 1, 63)), 'taurus')
    expect(state.players.map(({ handsLeft }) => handsLeft)).toEqual([3 + plays, (3 + plays) * 2 - 2, 3 + plays])
  })
})

describe('what stays', () => {
  it('is only Sigils with what is attached to them, and Relics in Linen Wraps for one more round', () => {
    let state = withRituals([HANDS, [WRAPS, EXPANSION], HEARTINESS])
    state = newRound(state)
    expect(state.players[ME].active).toEqual([{ id: HANDS }, { id: EXPANSION }])
    expect(state.players[ME].usedRituals.sort()).toEqual([WRAPS, HEARTINESS].sort())
    expect(state.players[ME].hand).toHaveLength(10)
    expect(freePlaces(view(state))).toBe(1)
    state = newRound(throughAltar(state))
    expect(state.players[ME].active).toEqual([{ id: HANDS }])
    expect(state.players[ME].hand).toHaveLength(8)
    expect(missing(state)).toBeNull()
  })
  it('leaves no room with three Sigils, until one is thrown away', () => {
    let state = newRound(withRituals([HANDS, DECKSIGHT, SIZE]))
    state = holdRituals(state, ME, [HEARTINESS])
    expect(refusal(state, place(HEARTINESS))).toMatch(/full/)
    state = act(act(state, { type: 'throwAway', seat: ME, ritual: DECKSIGHT }), place(HEARTINESS))
    expect(state.players[ME].usedRituals).toContain(DECKSIGHT)
    expect(missing(state)).toBeNull()
  })
  it('goes away together with the Sigil it is attached to', () => {
    let state = newRound(withRituals([[PERMAPOTION, HEARTINESS]]))
    expect(state.players[ME].active).toEqual([{ id: PERMAPOTION, with: { id: HEARTINESS } }])
    state = act(state, { type: 'throwAway', seat: ME, ritual: PERMAPOTION })
    expect([state.players[ME].active, state.players[ME].usedRituals.sort()]).toEqual([[], [PERMAPOTION, HEARTINESS].sort()])
  })
})

describe('a tiebreak', () => {
  it('has an altar too, for those who are in it', () => {
    const tied: TarokerState = { ...start(3), phase: 'roundEnd', winners: [0, 2], players: start(3).players.map((player, seat) => ({ ...player, wins: seat === 1 ? 0 : 3 })) }
    const state = act(tied, { type: 'nextRound' })
    expect([state.tiebreak, state.phase]).toEqual([1, 'rituals'])
    expect(state.players.map(({ rituals }) => rituals.length)).toEqual([3, 3, 3])
    expect(taroker.waitingFor(state)).toEqual([0, 2])
    expect(refusal(state, { type: 'begin', seat: 1 })).toMatch(/done at the altar/)
    expect(act(act(state, { type: 'begin', seat: 2 }), { type: 'begin', seat: 0 }).phase).toBe('playing')
  })
})
