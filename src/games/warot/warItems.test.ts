import { describe, expect, it } from 'vitest'
import { WAROT_WAR_ITEMS } from '../../data'
import { isOpen } from './cards'
import { goodsOf } from './goods'
import { arming } from './items'
import { deal } from './rounds'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { STANDARD, type WarotSettings } from './settings'
import { withPlayer, type Goods, type ItemChoice, type Plan, type Player, type TarotId, type WarotState } from './state'
import { act, attack, card, everyCard, having, lanesOf, lastFight, names, pair, pass, playCard, refuse, seen, table, type Side } from './testing'
import { weatherTurn } from './weather'

/** The start of a round for two players with these things. */
function round(you: Partial<Goods>, them: Partial<Goods> = {}, { settings = {}, seed = 5, more = [] }: { settings?: Partial<WarotSettings>; seed?: number; more?: Partial<Player>[] } = {}): WarotState {
  const base = createGame(['You', 'Ash'], seed, { ...STANDARD, tar: 0, auc: 0, wstart: 0, ...settings })
  let state: WarotState = { ...base, phase: 'between', round: 0, settings: { ...base.settings!, auc: 1 } }
  for (const [seat, goods] of [you, them].entries()) {
    const { deck, hand } = state.players[seat]
    state = having(withPlayer(state, seat, { deck: [...hand, ...deck], hand: [], ...more[seat] }), goods, seat)
  }
  return deal({ ...state, settings: { ...STANDARD, ...settings } })
}
const arm = (seat: number, ...items: ItemChoice[]): WarotAction => ({ type: 'arm', seat, items })
const items = (...list: string[]) => ({ items: list })
/** In the middle of a round, with these things at work. */
function during(you: Side, them: Side, { plans = [[], []], ground = [], banners = [[], []], seed }: { plans?: Plan[][]; ground?: (string | undefined)[]; banners?: string[][]; seed?: number } = {}): WarotState {
  let state = table(you, them, seed)
  for (const seat of [0, 1]) state = having(withPlayer(state, seat, { plans: plans[seat], ground: ground[seat] }), { banners: (banners[seat] ?? []).map((id) => ({ id, rounds: 2 })) }, seat)
  return state
}
const marks = (state: WarotState, seat: number, lane: number) => state.players[seat].lanes[lane]?.marks
const plansOf = (state: WarotState, seat = 0) => state.players[seat].plans?.map(({ id }) => id) ?? []
const NINES: Side = { lanes: ['9S', '9C', '9W'] }

describe('choosing War items', () => {
  it('comes after the cards are drawn and before any is put down. Whoever has none does not choose', () => {
    const state = round(items('scavenge'))
    expect([state.phase, arming(state), warot.waitingFor(state), state.players[0].hand.length]).toEqual(['arming', [0], [0], 7])
    expect(refuse(state, playCard(state.players[0].hand[0].key, 0))).toBe('Choose your War items first.')
    expect(act(state, arm(0)).phase).toBe('placing')
    expect(round({}).phase).toBe('placing')
  })
  it('waits for both, and neither is told what the other has, not even how many', () => {
    const state = round(items('scavenge', 'battle'), items('tactics'))
    const one = act(state, arm(0, { item: 'battle' }))
    expect([one.phase, warot.waitingFor(one)]).toEqual(['arming', [1]])
    const view = JSON.stringify(warot.viewFor(one, 1))
    for (const id of ['scavenge', 'battle']) expect(view).not.toContain(id)
    const both = act(one, arm(1, { item: 'tactics' }))
    expect([both.phase, plansOf(both), plansOf(both, 1)]).toEqual(['placing', ['battle'], ['tactics']])
    expect(JSON.stringify(warot.viewFor(both, 1))).not.toContain('scavenge')
  })
  it('are used up when they are played, and the others are kept', () => {
    const state = act(round(items('scavenge', 'battle', 'battle')), arm(0, { item: 'battle' }))
    expect(goodsOf(state.players[0]).items).toEqual(['scavenge', 'battle'])
  })
  it('are up to three, each a different kind, and one Battlefield', () => {
    const state = round(items('scavenge', 'dimensions', 'morphing', 'tactics', 'battle', 'battle', 'holy', 'golden'))
    const play = (...ids: string[]) => refuse(state, arm(0, ...ids.map((item) => ({ item }))))
    expect(play('scavenge', 'dimensions', 'morphing')).toBe('allowed')
    expect(play('scavenge', 'dimensions', 'morphing', 'tactics')).toBe('You can use 3 War items in one round.')
    expect(play('battle', 'battle')).toBe('Each has to be a different one.')
    expect(refuse(state, arm(0, { item: 'holy', side: 1 }, { item: 'golden' }))).toBe('There can only be one Battlefield.')
    expect(play('necrosis')).toBe('You cannot use that now.')
  })
  it('need what they ask for: a side, a rank or a Tarot', () => {
    const state = round(items('storm', 'corruption', 'rejuvenation', 'holy', 'golden'))
    const play = (choice: ItemChoice) => refuse(state, arm(0, choice)) === 'allowed'
    expect([play({ item: 'storm' }), play({ item: 'storm', side: 2 }), play({ item: 'storm', side: 0 }), play({ item: 'storm', side: 1 })]).toEqual([false, false, true, true])
    expect([play({ item: 'corruption' }), play({ item: 'corruption', rank: 'A' }), play({ item: 'rejuvenation', rank: '10' }), play({ item: 'rejuvenation', rank: 'J' })]).toEqual([false, true, true, false])
    expect([play({ item: 'golden' }), play({ item: 'golden', side: 0 }), play({ item: 'holy' }), play({ item: 'holy', side: 0 })]).toEqual([true, false, false, true])
  })
  it('do not exist when they are switched off', () => {
    const state = round(items('scavenge'), {}, { settings: { field: 0 } })
    expect([state.phase, warot.viewFor(state, 0).arming]).toEqual(['placing', null])
    expect(goodsOf(createGame(['You', 'Ash'], 5, { ...STANDARD, field: 0 }).players[0]).items).toEqual([])
  })
  it('everybody starts the game with one, or as many as the settings say', () => {
    for (const wstart of [0, 1, 3]) expect(createGame(['You', 'Ash'], 7, { ...STANDARD, wstart }).players.map((player) => goodsOf(player).items.length)).toEqual([wstart, wstart])
  })
  it('of two Battlefields the one of whoever lost the last round counts, and the other is kept', () => {
    const play = (sore: number | null, seed = 5) => {
      const state = round(items('storm'), items('icy'), { seed, more: [{ sore: sore === 0 }, { sore: sore === 1 }] })
      return act(state, arm(0, { item: 'storm', side: 1 }), arm(1, { item: 'icy', side: 0 }))
    }
    const lost = play(1)
    expect([lost.players.map(({ ground }) => ground), lost.players.map((player) => goodsOf(player).items)]).toEqual([['icy', undefined], [['storm'], []]])
    expect(play(0).players.map(({ ground }) => ground)).toEqual([undefined, 'storm'])
    // Otherwise it is a coin.
    expect(new Set(Array.from({ length: 30 }, (_, seed) => play(null, seed + 1).players.find(({ ground }) => ground)!.ground))).toEqual(new Set(['storm', 'icy']))
  })
  it('are in the log for both, and nothing of it is left after the round', () => {
    const state = act(round(items('corruption', 'golden')), arm(0, { item: 'corruption', rank: '9' }, { item: 'golden' }))
    expect(warot.viewFor(state, 1).log.filter(({ type }) => type === 'item')).toEqual([{ type: 'item', seat: 0, item: 'corruption', rank: '9' }, { type: 'item', seat: 0, item: 'golden' }])
    const over = seen(act(during({ lanes: ['KS'] }, { lanes: ['3C'] }, { plans: [[{ id: 'corruption', rank: '5' }], []], ground: ['holy', 'holy'] }), attack(0, 0)))
    expect([over.phase, over.players.map(({ plans, ground }) => [plans, ground])]).toEqual(['roundEnd', [[undefined, undefined], [undefined, undefined]]])
  })
})

describe('plans', () => {
  const lost = (you: Side, them: Side, plans: Plan[][]) => seen(act(during({ lanes: ['KS'], ...you }, { lanes: ['3C'], ...them }, { plans }), attack(0, 0)))
  it('Scavenge: the winner takes what is left in the hand of the other', () => {
    const state = lost({}, { hand: ['5W', 'QP'] }, [[{ id: 'scavenge' }], []])
    expect(names(state.players[0].deck).slice(-3)).toEqual(['wands-5', 'pentagrams-Q', 'swords-K'])
    expect([names(state.players[1].lost), everyCard(state, 1).length]).toEqual([['cups-3'], 9])
    // Whoever played it, and only then.
    expect(names(lost({}, { hand: ['5W'] }, [[], [{ id: 'scavenge' }]]).players[0].deck)).toContain('wands-5')
    expect(names(lost({}, { hand: ['5W'] }, [[], []]).players[1].lost)).toContain('wands-5')
  })
  it('Dimensions: your hand goes under your deck if you lose, before Scavenge', () => {
    const state = lost({}, { hand: ['5W', 'QP'] }, [[{ id: 'scavenge' }], [{ id: 'dimensions' }]])
    expect([names(state.players[1].deck).slice(-2), names(state.players[1].lost)]).toEqual([['wands-5', 'pentagrams-Q'], ['cups-3']])
    expect(names(lost({ hand: ['5S'] }, { hand: ['5W'] }, [[{ id: 'dimensions' }], []]).players[1].lost)).toContain('wands-5')
  })
  it('Morphing: once a turn a hand card goes under the deck, and another comes', () => {
    const state = during({ lanes: ['KS'], hand: ['2S', 'JP'], deck: ['5C', '6C'] }, NINES, { plans: [[{ id: 'morphing' }], []] })
    const next = act(state, { type: 'morph', seat: 0, card: '0-1' })
    expect([names(next.players[0].hand), names(next.players[0].deck), next.turn]).toEqual([['pentagrams-J', 'cups-5'], ['cups-6', 'swords-2'], 0])
    expect(refuse(next, { type: 'morph', seat: 0, card: '0-2' })).toBe('It works once per turn.')
    expect(refuse(pass(pass(next)), { type: 'morph', seat: 0, card: '0-2' })).toBe('allowed')
    expect(refuse(during({ hand: ['2S'] }, NINES), { type: 'morph', seat: 0, card: '0-0' })).toBe('You cannot do that in this round.')
  })
  it('Morphing with a 2 that was used: the 2 itself goes under the deck', () => {
    const start = during({ lanes: ['KS'], hand: ['JP'], deck: ['5C'] }, NINES, { plans: [[{ id: 'morphing' }], []] })
    const state = withPlayer(start, 0, { hand: [{ key: '0-1', card: card('JP'), marks: { two: card('2S') } }] })
    expect(act(state, { type: 'morph', seat: 0, card: '0-1' }).players[0].deck).toEqual([{ key: '0-1', card: card('2S') }])
  })
  it('Necrosis: your first three cards that die go under your deck, the fourth does not', () => {
    const state = during({ lanes: ['KS'] }, { lanes: ['3C', '4C', '5C'] }, { plans: [[], [{ id: 'necrosis' }]] })
    const dead = seen(act(state, attack(0, 0)))
    expect([names(dead.players[1].deck).at(-1), dead.players[1].lost, lastFight(dead).lost[0].under]).toEqual(['cups-3', [], true])
    const three = withPlayer(state, 1, { plans: [{ id: 'necrosis', count: 3 }] })
    expect(names(seen(act(three, attack(0, 0))).players[1].lost)).toEqual(['cups-3'])
    // Only yours.
    expect(names(seen(act(during({ lanes: ['3S'] }, { lanes: ['KC'] }, { plans: [[], [{ id: 'necrosis' }]] }), attack(0, 0))).players[0].lost)).toEqual(['swords-3'])
  })
  it('Battle: one more lane, which makes five with The World', () => {
    const lanes = (tarots: TarotId[]) => act(round(items('battle'), {}, { more: [{ tarots: tarots.map((id) => ({ id, perks: [null] })) }] }), arm(0, { item: 'battle' })).players.map((player) => player.lanes.length)
    expect([lanes([]), lanes(['world'])]).toEqual([[4, 3], [5, 3]])
  })
  it('Tactics: three more cards to start with', () => {
    const state = act(round(items('tactics')), arm(0, { item: 'tactics' }))
    expect(state.players.map(({ hand }) => hand.length)).toEqual([10, 7])
  })
  it('Aroma: marks the card of theirs with the most defense at the start of each of your turns, and does not open it', () => {
    const state = during({ lanes: ['KS'] }, { lanes: ['3C', 'QC', '5C'] }, { plans: [[{ id: 'aroma' }], []] })
    const next = pass(pass(state))
    const view = warot.viewFor(next, 0)
    expect(view.players[1].lanes.map((held) => [held?.scented, held?.card])).toEqual([[false, null], [true, null], [false, null]])
    expect(warot.viewFor(next, 0).players[0].lanes[0]!.scented).toBe(false)
  })
})

describe('orbs', () => {
  it('Null: a Tarot of theirs does nothing for the round, and its perks neither', () => {
    const start = round(items('null'), {}, { more: [{}, { tarots: [{ id: 'world', perks: [{ key: 'x', id: 'strong', ranks: ['9'] }] }] }] })
    expect(refuse(start, arm(0, { item: 'null', tarot: 'sun' }))).toBe('You cannot use that now.')
    const state = act(start, arm(0, { item: 'null', tarot: 'world' }))
    expect([state.players[1].lanes.length, state.players[1].tarots, state.players[1].asleep?.tarot.id]).toEqual([3, [], 'world'])
    // It is still theirs to see, and back after the round.
    expect(warot.viewFor(state, 0).players[1]).toMatchObject({ tarots: [{ id: 'world' }], asleep: 'world' })
    const fight = withPlayer(table({ lanes: ['KS'] }, { lanes: ['3C'] }), 1, { tarots: [], asleep: state.players[1].asleep })
    expect(seen(act(fight, attack(0, 0))).players[1].tarots.map(({ id }) => id)).toEqual(['world'])
  })
  it('Null: Temperance and Judgement do nothing after that round either, but the next time again', () => {
    for (const [id, step] of [['temperance', 'takeBack'], ['judgement', 'judge']] as const) {
      const lose = (isNulled: boolean) => {
        const state = table({ lanes: ['KS'] }, { lanes: ['3C'], tarots: [id, 'sun'], lost: ['QC', '9C'] })
        const [tarot, ...others] = state.players[1].tarots
        return act(seen(act(isNulled ? withPlayer(state, 1, { tarots: others, asleep: { tarot, at: 0 } }) : state, attack(0, 0))), { type: 'nextRound' })
      }
      expect(lose(false).players[1].todo.map(({ type }) => type)).toContain(step)
      const nulled = lose(true)
      expect(nulled.players[1].todo.map(({ type }) => type)).not.toContain(step)
      expect(nulled.players[1].tarots.map((tarot) => tarot.id)).toEqual([id, 'sun'])
      // It has woken up, so it works after the round that comes.
      expect([nulled.players[1].slept, nulled.log.at(-1)]).toEqual([undefined, { type: 'slept', seat: 1, tarot: id }])
    }
  })
  it('Null: the Wheel of Fortune gives no extra choice after that round, whether its player won or lost it', () => {
    for (const lanes of [[['KS'], ['3C']], [['3S'], ['KC']]] as const) {
      const seat = 1
      const offered = (isNulled: boolean) => {
        const state = table({ lanes: [...lanes[0]], lost: ['QC'] }, { lanes: [...lanes[1]], tarots: ['wheel-of-fortune', 'sun'], lost: ['9C'] })
        const [tarot, ...others] = state.players[seat].tarots
        const over = seen(act(isNulled ? withPlayer(state, seat, { tarots: others, asleep: { tarot, at: 0 } }) : state, attack(0, 0)))
        const next = act(over, { type: 'nextRound' })
        return { picks: legalActions(next, seat).filter(({ type }) => type === 'pick').length, log: next.log.filter(({ type }) => type === 'slept'), tarots: next.players[seat].tarots.map(({ id }) => id) }
      }
      const [usual, nulled] = [offered(false), offered(true)]
      expect([usual.picks - nulled.picks, usual.log]).toEqual([1, []])
      expect([nulled.log, nulled.tarots]).toEqual([[{ type: 'slept', seat, tarot: 'wheel-of-fortune' }], ['wheel-of-fortune', 'sun']])
    }
  })
  it('Null: says nothing more about a Tarot that would have done nothing for the loser', () => {
    const state = table({ lanes: ['KS'] }, { lanes: ['3C'], tarots: ['sun'] })
    const nulled = act(seen(act(withPlayer(state, 1, { tarots: [], asleep: { tarot: state.players[1].tarots[0], at: 0 } }), attack(0, 0))), { type: 'nextRound' })
    expect([nulled.players[1].slept, nulled.log.some(({ type }) => type === 'slept')]).toEqual([undefined, false])
  })
  it('Null on the Hierophant takes the fourth slot, and every tome works once', () => {
    const list = ['arrow', 'ward', 'gale', 'warp'].map((id) => ({ key: id, id }))
    const state = round({ items: ['null'] }, { tomes: list }, { settings: { sblank: 0 }, more: [{}, { tarots: [{ id: 'hierophant', perks: [null, null] }] }] })
    expect(state.players[1].slots).toHaveLength(4)
    const next = act(state, arm(0, { item: 'null', tarot: 'hierophant' }))
    expect([next.players[1].slots!.length, goodsOf(next.players[1]).tomes.length]).toEqual([3, 4])
    expect(warot.viewFor(next, 1).slots.map((tome) => tome?.charges)).toEqual([1, 1, 1])
  })
  it('Rejuvenation: 4 more for one number, on both sides', () => {
    const state = during({ lanes: ['9S', '8S'] }, { lanes: ['9C'] }, { plans: [[{ id: 'rejuvenation', rank: '9' }], []] })
    expect([pair(state, 0, 0), pair(state, 0, 1), pair(state, 1, 0)]).toEqual([[13, 13], [8, 8], [13, 13]])
  })
  it('Corruption: one rank has nothing at all, on both sides', () => {
    const state = during({ lanes: ['9S', '8S'], perks: ['strong 9'] }, { lanes: ['9C'] }, { plans: [[], [{ id: 'corruption', rank: '9' }]] })
    expect([pair(state, 0, 0), pair(state, 0, 1), pair(state, 1, 0)]).toEqual([[0, 0], [8, 8], [0, 0]])
  })
  it('Revelation: all cards of one rank are open, in the hand too, and no others', () => {
    const start = round(items('revelation'), {}, { seed: 8 })
    const held = start.players[1].hand.find((one) => 'rank' in one.card)!
    const rank = 'rank' in held.card ? held.card.rank : 'A'
    const state = act(start, arm(0, { item: 'revelation', rank }))
    for (const player of state.players) for (const one of player.hand) expect(isOpen(one)).toBe('rank' in one.card && one.card.rank === rank)
    const view = warot.viewFor(state, 0)
    expect(view.players[1].openHand.map(({ card }) => card)).toContainEqual(held.card)
    expect(view.players[1].openHand.every(({ card }) => card && 'rank' in card && card.rank === rank)).toBe(true)
  })
  it('Chaos: each card in your hand gets something from -5 to 5, and never 0', () => {
    const counts = Array.from({ length: 40 }, (_, seed) => act(round(items('chaos'), {}, { seed: seed + 1 }), arm(0, { item: 'chaos' }))).flatMap((state) => {
      expect(state.players[1].hand.every((held) => !held.marks?.effects)).toBe(true)
      return state.players[0].hand.flatMap(({ card, marks }) => ('joker' in card ? [] : [marks!.effects![0].attack]))
    })
    expect(new Set(counts)).toEqual(new Set([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]))
  })
})

describe('Battlefields', () => {
  /** The start of a turn, many times with other luck. */
  const often = (state: WarotState, count = 300, isFirst = false) => Array.from({ length: count }, (_, seed) => weatherTurn({ ...state, seed: seed * 7919 + 1 }, isFirst))
  const share = (states: WarotState[], test: (state: WarotState) => boolean) => states.filter(test).length / states.length
  const total = (state: WarotState, seat: number) => [0, 1, 2].reduce((sum, lane) => sum + (state.players[seat].lanes[lane] ? pair(state, seat, lane)![0] : 0), 0)

  it('Storm strikes a card of its side one time in three: 2 more attack, 2 less defense', () => {
    const all = often(during(NINES, NINES, { ground: [undefined, 'storm'] }))
    expect(Math.abs(share(all, (state) => total(state, 1) === 29) - 1 / 3)).toBeLessThan(0.08)
    for (const state of all) {
      expect(total(state, 0)).toBe(27)
      const numbers = [0, 1, 2].map((lane) => pair(state, 1, lane)!.join())
      expect(numbers.every((one) => one === '9,9' || one === '11,7')).toBe(true)
    }
  })
  it('Storm leaves Aces and Jokers alone', () => {
    for (const state of often(during(NINES, { lanes: ['AC', 'J1'] }, { ground: [undefined, 'storm'] }), 60)) expect(marks(state, 1, 0)).toBeUndefined()
  })
  it('Magical turns the numbers around: a 2 is as strong as a King, and an Ace stays', () => {
    const state = during({ lanes: ['2S', 'KS', 'AS'] }, { lanes: ['2C'] }, { ground: ['magical'] })
    expect([pair(state, 0, 0), pair(state, 0, 1), pair(state, 1, 0)]).toEqual([[13, 13], [2, 2], [2, 2]])
    expect(pair(state, 0, 2)).toEqual(pair(during({ lanes: ['2S', 'KS', 'AS'] }, { lanes: ['2C'] }), 0, 2))
    // Only in play.
    expect(pair(during({ lanes: ['KS'], hand: ['2P'] }, NINES, { ground: ['magical'] }), 0, 'pentagrams-2')).toEqual([2, 2])
  })
  it('Fiery sets cards on fire, which burn from turn to turn wherever they are', () => {
    const all = often(during(NINES, NINES, { ground: ['fiery'] }))
    const burning = all.reduce((sum, state) => sum + [0, 1, 2].filter((lane) => marks(state, 0, lane)?.burning).length, 0) / (3 * all.length)
    expect(Math.abs(burning - 0.15)).toBeLessThan(0.04)
    expect(all.some((state) => [0, 1, 2].some((lane) => marks(state, 1, lane)?.burning))).toBe(false)
    const elsewhere = weatherTurn(during(NINES, { ...NINES, marks: [{ burning: true }] }, { ground: ['fiery'] }), false)
    expect([pair(elsewhere, 1, 0), pair(elsewhere, 1, 1)]).toEqual([[10, 8], [9, 9]])
  })
  it('a burning card sets fire to what it attacks', () => {
    const state = seen(act(during({ lanes: ['5S', '9P'], marks: [{ burning: true }] }, NINES, { ground: ['fiery'] }), attack(0, 0)))
    // It died, but the card it attacked burns.
    expect(marks(state, 1, 0)?.burning).toBe(true)
    const ace = seen(act(during({ lanes: ['5S', '9P'], marks: [{ burning: true }] }, { lanes: ['AC', '9C'] }, { ground: ['fiery'] }), attack(0, 0)))
    expect(marks(ace, 1, 0)?.burning).toBeUndefined()
  })
  it('Icy freezes each card of its side one time in five, never all of them', () => {
    const all = often(during(NINES, NINES, { ground: [undefined, 'icy'] }))
    const cold = all.map((state) => [0, 1, 2].filter((lane) => marks(state, 1, lane)?.frozen).length)
    expect(Math.abs(cold.reduce((sum, count) => sum + count, 0) / (3 * all.length) - 0.2)).toBeLessThan(0.04)
    expect(Math.max(...cold)).toBeLessThan(3)
    for (const state of often(during(NINES, { lanes: ['9C'] }, { ground: [undefined, 'icy'] }), 40)) expect(marks(state, 1, 0)?.frozen).toBeUndefined()
  })
  it('Grassy: a card there stays hidden when it is attacked, and has 2 less defense', () => {
    const state = during(NINES, { lanes: ['QC'] }, { ground: [undefined, 'grassy'] })
    expect([pair(state, 1, 0), pair(state, 0, 0)]).toEqual([[12, 10], [9, 9]])
  })
  it('Smoky: its cards change places after every turn, and have 1 less attack', () => {
    const state = during({ lanes: ['7S', '8S', '9S'] }, NINES, { ground: ['smoky'] })
    expect(pair(state, 0, 0)).toEqual([6, 7])
    expect(lanesOf(pass(state), 0)).not.toEqual(lanesOf(state, 0))
    expect(lanesOf(pass(pass(state)), 0)).not.toEqual(lanesOf(pass(state), 0))
    expect(lanesOf(pass(state), 1)).toEqual(lanesOf(state, 1))
  })
  it('Void: a new bonus from -3 to 3 every turn, also before the first, in place of the old one', () => {
    const seen = new Set(often(during(NINES, NINES, { ground: ['void'] }), 200, true).flatMap((state) => [0, 1, 2].map((lane) => pair(state, 0, lane)![0] - 9)))
    expect(seen).toEqual(new Set([-3, -2, -1, 0, 1, 2, 3]))
    for (const state of often(during(NINES, NINES, { ground: ['void'] }), 50)) {
      const again = weatherTurn(state, false)
      for (const lane of [0, 1, 2]) expect(Math.abs(pair(again, 0, lane)![0] - 9)).toBeLessThanOrEqual(3)
      expect(total(again, 1)).toBe(27)
    }
  })
  it('the others do nothing before the first turn', () => {
    for (const id of ['storm', 'fiery', 'icy', 'windy', 'holy']) {
      const state = during({ ...NINES, hand: ['5S'] }, NINES, { ground: [id, id] })
      for (const after of often(state, 30, true)) expect(after.players).toEqual(state.players)
    }
  })
  it('Windy: about one time in three a card changes places with one from the hand', () => {
    const all = often(during({ ...NINES, hand: ['5S'] }, { ...NINES, hand: ['5C'] }, { ground: ['windy'] }))
    expect(Math.abs(share(all, (state) => lanesOf(state, 0).includes('swords-5')) - 0.35)).toBeLessThan(0.08)
    expect(share(all, (state) => lanesOf(state, 1).includes('cups-5'))).toBe(0)
    for (const state of often(during(NINES, NINES, { ground: ['windy'] }), 30)) expect(lanesOf(state, 0)).toEqual(['swords-9', 'cups-9', 'wands-9'])
  })
  it('Holy: each card of its side has a 15% chance, each its own, to be open for good with 2 more defense', () => {
    const all = often(during(NINES, NINES, { ground: [undefined, 'holy'] }), 600)
    const opened = (state: WarotState, seat = 1) => state.players[seat].lanes.filter((held) => held && isOpen(held)).length
    for (const count of [0, 1, 2]) expect(Math.abs(share(all, (state) => opened(state) === count) - [0.614, 0.325, 0.057][count])).toBeLessThan(0.06)
    for (const state of all) {
      expect(opened(state, 0)).toBe(0)
      for (const lane of [0, 1, 2]) expect(pair(state, 1, lane)).toEqual(isOpen(state.players[1].lanes[lane]!) ? [9, 11] : [9, 9])
      // Both are told, and whoever looks on.
      if (opened(state) > 0) expect(warot.viewFor(state, 0).log.at(-1)).toMatchObject({ type: 'weather', item: 'holy' })
    }
  })
  it('Holy: a card gets it once, one that is open already gets nothing, a Joker only opens, and nothing opens a Hidden one', () => {
    const after = (them: Side, turns = 60) => Array.from({ length: turns }).reduce<WarotState>((now) => weatherTurn(now, false), during(NINES, them, { ground: [undefined, 'holy'] }))
    const long = after({ lanes: ['9S', 'J1', '9W'], marks: [{}, {}, { revealed: true }] })
    expect([pair(long, 1, 0), isOpen(long.players[1].lanes[1]!), pair(long, 1, 2)]).toEqual([[9, 11], true, [9, 9]])
    expect(marks(after({ lanes: ['9S'], marks: [{ hidden: true }] }), 1, 0)).toEqual({ hidden: true })
    // Smoke closes it again, and the next time it is only opened.
    const closed = withPlayer(long, 1, { lanes: long.players[1].lanes.map((held) => held && { ...held, marks: { ...held.marks, revealed: undefined } }) })
    const again = Array.from({ length: 60 }).reduce<WarotState>((now) => weatherTurn(now, false), closed)
    expect([isOpen(again.players[1].lanes[0]!), pair(again, 1, 0)]).toEqual([true, [9, 11]])
  })
  it('Golden: both get their gems twice for this round, and it is not in a game without auctions', () => {
    const state = seen(act(during({ lanes: ['KS'] }, { lanes: ['3C'] }, { ground: ['golden', 'golden'] }), attack(0, 0)))
    expect(state.players.map((player) => goodsOf(player).owed)).toEqual([[{ won: true, times: 2 }], [{ won: false, times: 2 }]])
    expect(refuse(round(items('golden', 'holy'), {}, { settings: { auc: 0 } }), arm(0, { item: 'golden' }))).toBe('You cannot use that now.')
  })
  it('weather never kills the last card of a side', () => {
    const state = during(NINES, { lanes: ['2C'], marks: [{ burning: true, wounds: 1 }] }, { ground: [undefined, 'fiery'] })
    const after = weatherTurn(weatherTurn(state, false), false)
    expect([lanesOf(after, 1), pair(after, 1, 0)![1]]).toEqual([['cups-2', '-', '-'], 1])
    // With another one beside it, it can.
    const two = weatherTurn(during(NINES, { lanes: ['2C', 'KC'], marks: [{ burning: true, wounds: 1 }] }, { ground: [undefined, 'fiery'] }), false)
    expect(two.tasks.some(({ do: what }) => what === 'die')).toBe(true)
  })
})

describe('banners', () => {
  const plus = (id: string, you: Side, lane: number) => {
    const [without, now] = [during(you, you), during(you, you, { banners: [[id], []] })].map((state) => [pair(state, 0, lane)!, pair(state, 1, lane)!])
    // Never for the other side.
    expect(now[1]).toEqual(without[1])
    return now[0].map((value, i) => value - without[0][i])
  }
  it.each([['bswords', '9S', '9C'], ['bcups', '9C', '9W'], ['bwands', '9W', '9P'], ['bpentagrams', '9P', '9S']])('%s: 2 more for one suit', (id, its, other) => {
    expect([plus(id, { lanes: [its] }, 0), plus(id, { lanes: [other] }, 0)]).toEqual([[2, 2], [0, 0]])
  })
  it('Numbers: 1 more for 2 to 10', () => {
    expect(['2S', '10S', 'JS', 'AS'].map((name) => plus('bnumbers', { lanes: [name] }, 0)[0])).toEqual([1, 1, 0, 0])
  })
  it('Middle Lane: 2 more in the second lane', () => {
    expect([0, 1, 2].map((lane) => plus('bmiddle', NINES, lane)[1])).toEqual([0, 2, 0])
  })
  it('Inspiring: 5 more for the first attack of the round', () => {
    const state = during({ lanes: ['9S', '8S'] }, { lanes: ['KC', 'QC'] }, { banners: [['binspiring'], []] })
    expect(pair(state, 0, 0)).toEqual([14, 9])
    const after = seen(act(state, attack(0, 0)))
    expect([lanesOf(after, 1)[0], pair(after, 0, 1)]).toEqual(['-', [8, 8]])
  })
  it('Avenging: each time one of yours dies, the others get 1 more for the round', () => {
    const state = during({ lanes: ['3S', '8S', '9S'] }, { lanes: ['KC'] }, { banners: [['bavenging'], ['bavenging']] })
    const one = seen(act(state, attack(0, 0)))
    expect([pair(one, 0, 1), pair(one, 0, 2), pair(one, 1, 0)]).toEqual([[9, 9], [10, 10], [13, 13]])
    expect(pair(seen(act(pass(one), attack(1, 0))), 0, 2)).toEqual([11, 11])
  })
  it('hang for three rounds, this one included', () => {
    let state = act(round(items('bcups')), arm(0, { item: 'bcups' }))
    for (const left of [3, 2, 1]) {
      expect(goodsOf(state.players[0]).banners).toEqual([{ id: 'bcups', rounds: left }])
      state = deal({ ...state, phase: 'between' })
    }
    expect(goodsOf(state.players[0]).banners).toEqual([])
    expect(state.log.at(-1)).toEqual({ type: 'banner', seat: 0, item: 'bcups' })
  })
  it('there are three at most, and the same one again starts anew', () => {
    const banners = [{ id: 'bcups', rounds: 3 }, { id: 'bwands', rounds: 2 }, { id: 'bmiddle', rounds: 3 }]
    const again = act(round({ items: ['bwands'], banners }), arm(0, { item: 'bwands' }))
    expect(goodsOf(again.players[0]).banners).toEqual([{ id: 'bcups', rounds: 2 }, { id: 'bwands', rounds: 3 }, { id: 'bmiddle', rounds: 2 }])
    const fourth = act(round({ items: ['bswords'], banners }), arm(0, { item: 'bswords' }))
    expect(goodsOf(fourth.players[0]).banners.map(({ id }) => id)).toEqual(['bcups', 'bmiddle', 'bswords'])
  })
})

it('everything in the data can be played', () => {
  for (const { id, kind } of WAROT_WAR_ITEMS) {
    const start = round(items(id), {}, { more: [{}, { tarots: [{ id: 'sun', perks: [null, null] }] }] })
    const choices = legalActions(start, 0).filter((action) => action.type === 'arm' && action.items.length === 1)
    expect([id, choices.length > 0]).toEqual([id, true])
    for (const action of choices) {
      const state = act(start, action)
      expect([id, state.phase]).toEqual([id, 'placing'])
      if (kind === 'banner') expect(goodsOf(state.players[0]).banners).toEqual([{ id, rounds: 3 }])
    }
  }
})
