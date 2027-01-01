import { describe, expect, it } from 'vitest'
import { WAROT_PACKS, WAROT_SPOILS } from '../../data'
import { isJoker, type PlayingCard } from '../../engine/cards'
import { gapOf, isAuctionDay, spoilAims } from './auction'
import { GEM_WORTHS, goodsOf, tradeUp, wages } from './goods'
import { betweenRounds } from './rounds'
import { createGame, legalActions, warot, type WarotAction } from './rules'
import { STANDARD, type WarotSettings } from './settings'
import { withPlayer, type Bid, type Goods, type Lot, type Packed, type Player, type Ware, type WarotState } from './state'
import { act, card, everyCard, having, names, refuse } from './testing'
import { isAlike, kindOf, newLot, openPack, unpack } from './wares'

interface Start {
  settings?: Partial<WarotSettings>
  seed?: number
  winner?: number | null
  round?: number
  more?: Partial<Player>[]
  unsold?: Lot[]
}
/** Two players who have just finished a round, with this from the rounds before. */
function after(you: Partial<Goods> = {}, them: Partial<Goods> = {}, { settings = {}, seed = 5, winner = 0, round = 1, more = [], unsold }: Start = {}): WarotState {
  const all = { ...STANDARD, g0: 0, wstart: 0, first: 0, ...settings }
  let state: WarotState = { ...createGame(['You', 'Ash'], seed, { ...all, field: 0, spell: 0 }), phase: 'roundEnd', round, winner, ...(unsold && { unsold }) }
  for (const [seat, goods] of [you, them].entries()) {
    const { deck, hand } = state.players[seat]
    state = having(withPlayer(state, seat, { deck: [...hand, ...deck], hand: [], ...more[seat] }), goods, seat)
  }
  return betweenRounds({ ...state, settings: all })
}
/** Both have taken their free card, and everybody looks at the lots. */
const atAuction = (...start: Parameters<typeof after>) => {
  let state = after(...start)
  for (const seat of [0, 1]) if (state.players[seat].todo[0].type === 'pick') state = act(state, { type: 'pick', seat, option: 0 })
  return state
}
const ready = (state: WarotState) => act(state, { type: 'ready', seat: 0 }, { type: 'ready', seat: 1 })
/** The auction with only these lots, and both ready. Whoever's turn it is, is seat 0. */
const bidding = (lots: Partial<Lot>[], you: Partial<Goods>, them: Partial<Goods> = {}, start: Start = {}) => {
  const state = atAuction({}, {}, start)
  const all = lots.map((lot, i): Lot => ({ key: `${i}`, ware: { item: 'battle' }, minimum: 0, bids: [], ...lot }))
  return ready(having(having({ ...state, auction: { ...state.auction!, lots: all, order: [0, 1], turn: 0 } }, { gems: [], ...you }, 0), { gems: [], ...them }, 1))
}
const bid = (seat: number, lot: number | string, gem: number): WarotAction => ({ type: 'bid', seat, lot: `${lot}`, gem })
const leave = (seat: number): WarotAction => ({ type: 'pass', seat })
const gems = (state: WarotState, seat = 0) => goodsOf(state.players[seat]).gems
const steps = (state: WarotState, seat = 0) => state.players[seat].todo.map(({ type }) => type)
const WON = { won: true }, LOST = { won: false }

describe('the day of an auction', () => {
  it('is every X - 1 rounds with X players, or as often as the settings say', () => {
    expect([2, 3, 5, 8].map((players) => gapOf(STANDARD, players))).toEqual([1, 2, 4, 7])
    expect([1, 2, 3, 4, 5, 6, 7].filter((round) => isAuctionDay(STANDARD, round, 4))).toEqual([3, 6])
    expect([1, 2, 3, 4, 5].filter((round) => isAuctionDay({ ...STANDARD, every: 2 }, round, 8))).toEqual([2, 4])
    expect([1, 2, 3].some((round) => isAuctionDay({ ...STANDARD, auc: 0 }, round, 2))).toBe(false)
  })
  it('first the free pick, then the auction, then how it is settled, then perks', () => {
    const state = after({}, {}, { winner: 0 })
    expect([steps(state), steps(state, 1)]).toEqual([['pick', 'auction', 'settled', 'arrange'], ['pick', 'auction', 'settled', 'arrange', 'first']])
    expect(state.players[0].todo[0]).toMatchObject({ free: true })
    // Without an auction there is no such step.
    expect(steps(after({}, {}, { settings: { every: 2 } }))).toEqual(['arrange'])
  })
  it('begins when both have taken their free card', () => {
    const state = after()
    const one = act(state, { type: 'pick', seat: 0, option: 0 })
    expect([one.auction, warot.waitingFor(one)]).toEqual([undefined, [1]])
    const both = act(one, { type: 'pick', seat: 1, option: 0 })
    expect([both.auction?.stage, warot.waitingFor(both)]).toEqual(['viewing', [0, 1]])
  })
  it('without auctions there are no gems', () => {
    const state = after({}, {}, { settings: { auc: 0 } })
    expect([steps(state), gems(state)]).toEqual([['arrange'], []])
  })
})

describe('gems', () => {
  it('3 for a win and 4 for a loss or a round nobody won, for every round since the last auction', () => {
    const state = after({ owed: [WON, LOST] }, { owed: [LOST, { won: null }] })
    expect([gems(state).length, gems(state, 1).length]).toEqual([7, 8])
    expect(state.players.map((player) => goodsOf(player).owed)).toEqual([[], []])
    expect(gems(after({ owed: [WON] }, {}, { settings: { gw: 1 } }))).toHaveLength(1)
  })
  it('a round on a Golden field counts twice', () => {
    expect(gems(after({ owed: [{ ...WON, times: 2 }, LOST] }))).toHaveLength(8 + 2 - 2)
    expect(wages([{ ...WON, times: 2 }], { gw: 3, gl: 4 }, 5)[0]).toHaveLength(6)
  })
  it('are green in 42 of 100 cases, blue in 32, purple in 18 and gold in 8', () => {
    const all = Array.from({ length: 1500 }, (_, seed) => wages([LOST, LOST], { gw: 3, gl: 4 }, seed * 101 + 1)[1]).flat()
    for (const [i, share] of [0.42, 0.32, 0.18, 0.08].entries()) expect(Math.abs(all.filter((gem) => gem === GEM_WORTHS[i]).length / all.length - share)).toBeLessThan(0.02)
  })
  it('more than 8 at once are changed for bigger ones worth the same', () => {
    expect(tradeUp([25, 25, 25, 25, 50, 50], 3)).toEqual([50, 50, 100])
    expect(tradeUp([100, 100, 75, 75], 2)).toEqual([75, 75, 100, 100])
    const [won, lost] = wages([WON, WON, LOST, LOST, LOST], { gw: 3, gl: 4 }, 9)
    expect(won.length + lost.length).toBeLessThanOrEqual(10)
  })
  it('how many somebody has is known, what they are worth is not', () => {
    const view = warot.viewFor(after({ owed: [] }, { gems: [75, 100] }), 0)
    expect(view.players[1].pouches).toBe(2)
    const other = warot.viewFor(after({ owed: [] }, { gems: [25, 25] }), 0)
    expect(JSON.stringify(view)).toBe(JSON.stringify(other))
  })
})

describe('the lots', () => {
  const many = (count = 300, start: Start = {}) => Array.from({ length: count }, (_, seed) => atAuction({}, {}, { seed: seed * 7919 + 3, ...start }))
  it('are four with two players, never with two Tarots, two alike, or a Tarot somebody has', () => {
    for (const state of many(200, { more: [{ tarots: [{ id: 'sun', perks: [] }] }] })) {
      const wares = state.auction!.lots.map(({ ware }) => ware)
      expect(wares).toHaveLength(4)
      const tarots = wares.flatMap((ware) => ('tarot' in ware ? [ware.tarot] : []))
      expect(tarots.length).toBeLessThan(2)
      const owned = state.players.flatMap((player) => player.tarots.map(({ id }) => id))
      for (const id of tarots) expect(owned).not.toContain(id)
      for (const [i, a] of wares.entries()) for (const b of wares.slice(i + 1)) expect(isAlike(a, b)).toBe(false)
    }
  })
  it('there are more when the auction comes rarely, and as many as the settings say', () => {
    const count = (settings: Partial<WarotSettings>, round: number) => atAuction({}, {}, { settings, round }).auction!.lots.length
    expect([count({ lots: 6 }, 1), count({ every: 3 }, 3), count({ every: 5 }, 5)]).toEqual([6, 5, 6])
  })
  it('are of all kinds, packs and spells the most, playing cards and Tarots the least', () => {
    const counts: Record<string, number> = {}
    for (const state of many(400)) for (const { ware } of state.auction!.lots) counts[kindOf(ware)] = (counts[kindOf(ware)] ?? 0) + 1
    expect(Object.keys(counts).sort()).toEqual(['cards', 'item', 'pack', 'perk', 'spell', 'tarot'])
    for (const common of ['pack', 'spell', 'perk', 'item']) for (const rare of ['cards', 'tarot']) expect(counts[common]).toBeGreaterThan(counts[rare])
  })
  it('have nothing that is switched off', () => {
    const off = { spell: 0, field: 0, off: { ...STANDARD.off, packs: WAROT_PACKS.map(({ id }) => id) } }
    const kinds = new Set(many(60, { settings: off }).flatMap((state) => state.auction!.lots.map(({ ware }) => kindOf(ware))))
    expect([...kinds].sort()).toEqual(['cards', 'perk', 'tarot'])
  })
  it('have the minimum bids of the table', () => {
    const state = atAuction()
    const least: Record<string, Set<number>> = {}
    for (let seed = 1; seed < 900; seed++) {
      const [{ ware, minimum }] = newLot({ ...state, seed: seed * 101, round: 9, auction: undefined })
      const name = 'perk' in ware ? `perk ${ware.perk.ranks.length > 2 ? 3 : ware.perk.ranks.length > 1 || ['J', 'Q', 'K'].includes(ware.perk.ranks[0]) ? 2 : 1}` : 'tarot' in ware ? 'tarot' : 'cards' in ware ? `${ware.cards.length} ${isJoker(ware.cards[0]) || ware.cards[0].rank !== 'A' ? 'face' : 'A'}` : null
      if (name) (least[name] ??= new Set()).add(minimum)
    }
    expect(Object.fromEntries(Object.entries(least).map(([name, list]) => [name, [...list]]))).toEqual({
      'perk 1': [50], 'perk 2': [75], 'perk 3': [100], tarot: [100], '1 face': [25], '2 face': [50], '1 A': [50], '2 A': [100],
    })
    // And none if they are switched off.
    for (let seed = 1; seed < 40; seed++) expect(newLot({ ...state, seed, settings: { ...STANDARD, min: 0 } })[0].minimum).toBe(0)
  })
})

describe('bidding', () => {
  it('goes in turns of up to two gems, and whoever is ahead begins', () => {
    const state = bidding([{}, {}], { gems: [25, 50, 50] }, { gems: [25, 25] })
    expect(state.auction).toMatchObject({ stage: 'bidding', turn: 0 })
    const one = act(state, bid(0, 0, 50))
    expect([gems(one), one.auction!.turn]).toEqual([[25, 50], 0])
    const two = act(one, bid(0, 1, 25))
    expect([two.auction!.turn, gems(two)]).toEqual([1, [50]])
    expect(refuse(two, bid(0, 0, 50))).not.toBe('allowed')
    const ahead = ready(atAuction({ gems: [25] }, { gems: [25] }, { more: [{}, {}] }))
    expect(ahead.auction!.order).toHaveLength(2)
    const wins = { ...after({}, {}), wins: [0, 3] }
    expect(wins.players.length && act(wins, { type: 'pick', seat: 0, option: 0 }, { type: 'pick', seat: 1, option: 0 }).auction!.order).toEqual([1, 0])
  })
  it('only with gems somebody has, and with two false bids', () => {
    const state = bidding([{}], { gems: [25] }, { gems: [25] })
    expect(refuse(state, bid(0, 0, 50))).toBe('You do not have that.')
    expect(refuse(state, bid(0, 7, 25))).toBe('You cannot bid on that.')
    const two = act(state, bid(0, 0, 0), bid(0, 0, 0))
    expect([two.auction!.bidders[0].fakes, two.auction!.turn]).toEqual([0, 1])
    expect(refuse(act(two, bid(1, 0, 25), { type: 'pass', seat: 1 }), bid(0, 0, 0))).toBe('You do not have that.')
  })
  it('passing at the start of a turn is final, stopping after one gem is not', () => {
    const state = act(bidding([{}], { gems: [25, 25] }, { gems: [25, 25, 25] }), bid(0, 0, 25), leave(0), bid(1, 0, 25), leave(1))
    expect([state.auction!.turn, state.auction!.bidders.map(({ out }) => out)]).toEqual([0, [false, false]])
    const out = act(state, leave(0))
    expect([out.auction!.turn, out.auction!.bidders[0].out]).toEqual([1, true])
    expect(act(out, bid(1, 0, 25), leave(1)).auction!.turn).toBe(1)
  })
  it('ends when nobody has anything left or everybody has passed', () => {
    expect(act(bidding([{}], { gems: [25] }, {}, { settings: { fake: 0 } }), bid(0, 0, 25)).auction!.stage).toBe('over')
    expect(act(bidding([{}], { gems: [25] }, { gems: [25] }), leave(0), leave(1)).auction!.stage).toBe('over')
  })
  it('what is in a pouch is only known to whoever laid it, until the lot is settled', () => {
    const start = bidding([{}], { gems: [25, 100] }, { gems: [50] })
    const view = (state: WarotState, seat: number) => warot.viewFor(state, seat)
    const [gem, fake] = [act(start, bid(0, 0, 25)), act(start, bid(0, 0, 0))].map((state) => view(state, 1))
    expect(gem.auction!.lots[0].bids).toEqual([{ by: 0, gem: null, worth: null }])
    expect(JSON.stringify(gem)).toBe(JSON.stringify(fake))
    expect(view(act(start, bid(0, 0, 25)), 0).auction!.lots[0].bids).toEqual([{ by: 0, gem: 25, worth: 25 }])
    const over = act(start, bid(0, 0, 25), leave(0), leave(1), leave(0))
    expect(view(over, 1).auction!.lots[0].bids).toEqual([{ by: 0, gem: 25, worth: 25 }])
  })
})

describe('the result', () => {
  const end = (state: WarotState) => {
    let now = state
    while (now.auction!.stage === 'bidding') now = act(now, leave(now.auction!.turn))
    return now
  }
  it('the highest total wins, and every gem that was bid is gone', () => {
    const state = end(act(bidding([{}, {}], { gems: [50, 50] }, { gems: [75, 25] }), bid(0, 0, 50), bid(0, 0, 50), bid(1, 0, 75)))
    expect(state.auction!.lots.map(({ end }) => end)).toEqual([expect.objectContaining({ how: 'won', winner: 0, total: 100 }), { how: 'gone', winner: null, total: 0, order: [] }])
    expect([gems(state), gems(state, 1), goodsOf(state.players[0]).items, goodsOf(state.players[1]).items]).toEqual([[], [25], ['battle'], []])
  })
  it('it has to reach the minimum', () => {
    const state = end(act(bidding([{ minimum: 75 }], { gems: [50] }), bid(0, 0, 50)))
    expect([state.auction!.lots[0].end!.how, goodsOf(state.players[0]).items, gems(state)]).toEqual(['gone', [], []])
    expect(end(act(bidding([{}], {}), bid(0, 0, 0))).auction!.lots[0].end!.how).toBe('gone')
  })
  it('those with one bidder at most come first, then the most fought over last', () => {
    const state = end(act(bidding([{}, {}, {}], { gems: [25, 50] }, { gems: [25] }), bid(0, 1, 50), bid(0, 2, 25), bid(1, 1, 25)))
    expect(state.auction!.settled).toEqual(['0', '2', '1'])
  })
  it('the smallest total opens first', () => {
    for (let seed = 1; seed < 20; seed++) {
      const state = end(act(bidding([{}], { gems: [100, 100] }, { gems: [25] }, { seed }), bid(0, 0, 100), bid(0, 0, 100), bid(1, 0, 25)))
      expect(state.auction!.lots[0].end!.order).toEqual([1, 0])
    }
  })
  it('of a tie nobody gets anything. The lot comes back with its bids, open, in the next auction', () => {
    const state = end(act(bidding([{ ware: { spell: 'gale', copies: 3 } }], { gems: [50, 25] }, { gems: [50] }), bid(0, 0, 50), leave(0), bid(1, 0, 50)))
    expect([state.auction!.lots[0].end!.how, state.players.map((player) => goodsOf(player).tomes)]).toEqual(['tied', [[], []]])
    expect(state.unsold).toEqual([expect.objectContaining({ key: '0', tied: true, bids: [{ by: 0, gem: 50, worth: 50, open: true }, { by: 1, gem: 50, worth: 50, open: true }] })])
    const next = atAuction({}, {}, { unsold: state.unsold })
    expect([next.auction!.lots[0].key, next.auction!.lots.length, next.unsold]).toEqual(['0', 4, []])
    expect(warot.viewFor(next, 1).auction!.lots[0]).toMatchObject({ tied: true, bids: [{ by: 0, gem: 50 }, { by: 1, gem: 50 }] })
    // One more gem decides it.
    const won = end(act(bidding(next.auction!.lots.slice(0, 1), { gems: [25] }), bid(0, 0, 25)))
    expect([won.auction!.lots[0].end!.winner, goodsOf(won.players[0]).tomes.map(({ id }) => id)]).toEqual([0, ['gale', 'gale', 'gale']])
  })
  it('gives what was won: a perk, a Tarot, spells, a War item, cards', () => {
    const win = (ware: Ware) => end(act(bidding([{ ware }], { gems: [100] }), bid(0, 0, 100)))
    expect(win({ perk: { key: 'x', id: 'strong', ranks: ['9'] } }).players[0].spare.some(({ key }) => key === 'x')).toBe(true)
    expect(win({ tarot: 'sun' }).players[0].tarots.map(({ id }) => id)).toContain('sun')
    const before = bidding([{}], {})
    const cards = win({ cards: [card('AS'), card('AS')] })
    expect([everyCard(cards, 0).length - everyCard(before, 0).length, names(cards.players[0].deck).filter((name) => name === 'swords-A').length]).toEqual([2, names(before.players[0].deck).filter((name) => name === 'swords-A').length + 2])
    expect(new Set(everyCard(cards, 0).map(({ key }) => key)).size).toBe(everyCard(cards, 0).length)
  })
  it('packs stay shut until everybody has seen the result, and then each is opened by its owner', () => {
    const state = end(act(bidding([{ ware: { pack: 'militia', count: 4 } }, { ware: { pack: 'champions', count: 1, see: 4 } }], { gems: [100, 100] }), bid(0, 0, 100), bid(0, 1, 100)))
    expect([steps(state), steps(state, 1)]).toEqual([['settled', 'pack', 'pack', 'arrange'], ['settled', 'arrange', 'first']])
    const open = act(state, { type: 'seen', seat: 0 })
    const [step] = open.players[0].todo
    if (step.type !== 'pack') throw new Error('No pack')
    expect(step.options).toHaveLength(4)
    // Nobody else learns what is in it.
    const view = JSON.stringify(warot.viewFor(open, 1))
    const other = withPlayer(open, 0, { todo: [{ ...step, options: step.options!.map((): Packed => ({ card: card('AW') })) }, ...open.players[0].todo.slice(1)] })
    expect(JSON.stringify(warot.viewFor(other, 1))).toBe(view)
    expect(refuse(open, { type: 'unpack', seat: 0, keep: [0, 1] })).not.toBe('allowed')
    const next = act(open, { type: 'unpack', seat: 0, keep: [0, 1, 2, 3] })
    expect([everyCard(next, 0).length - everyCard(open, 0).length, steps(next)[0]]).toEqual([4, 'pack'])
    expect(warot.viewFor(next, 1).log.findLast(({ type }) => type === 'unpacked') ?? null).toBeNull()
  })
})

describe('spoils', () => {
  const play = (state: WarotState, spoil: string, aim: object = {}, seat = 0) => act(state, { type: 'spoil', seat, spoil, ...aim } as WarotAction)
  const problem = (state: WarotState, spoil: string, aim: object = {}, seat = 0) => refuse(state, { type: 'spoil', seat, spoil, ...aim } as WarotAction)
  /** Before the bell, and after it. */
  const both = (spoil: string, more: Partial<Goods> = {}, lots?: Partial<Lot>[]) => {
    const goods = { spoils: [spoil], gems: [25, 50], ...more }
    const base = atAuction(goods)
    const before = having(lots ? { ...base, auction: { ...base.auction!, lots: lots.map((lot, i): Lot => ({ key: `${i}`, ware: { item: 'battle' }, minimum: 75, bids: [], ...lot })) } } : base, goods)
    return [before, bidding(lots ?? [{ minimum: 75 }], goods, { gems: [25, 25] })] as const
  }
  it('two for every round somebody lost, when the auction begins, and five are kept', () => {
    const state = after({ owed: [LOST, LOST] }, { owed: [WON, { won: null }] })
    expect(state.players.map((player) => goodsOf(player).spoils)).toEqual([[], []])
    const now = act(state, { type: 'pick', seat: 0, option: 0 }, { type: 'pick', seat: 1, option: 0 })
    expect(now.players.map((player) => goodsOf(player).spoils.length)).toEqual([4, 0])
    expect(goodsOf(atAuction({ owed: [LOST, LOST], spoils: ['sight', 'sight', 'sight'] }).players[0]).spoils).toHaveLength(5)
    expect(goodsOf(atAuction({ owed: [LOST] }, {}, { settings: { spo: 0 } }).players[0]).spoils).toEqual([])
    expect(goodsOf(atAuction({ owed: [LOST] }, {}, { settings: { spl: 1 } }).players[0]).spoils).toHaveLength(1)
  })
  it('the others see how many there are, and each one when it is played', () => {
    const [before] = both('minor')
    expect(JSON.stringify(warot.viewFor(before, 1))).not.toContain('minor')
    expect(warot.viewFor(before, 1).players[0].spoils).toBe(1)
    const played = warot.viewFor(play(before, 'minor'), 1)
    expect([played.players[0].spoils, played.log.at(-1)]).toEqual([0, { type: 'spoil', seat: 0, spoil: 'minor' }])
  })
  it.each(['exchange', 'haggling', 'stinginess', 'luxury', 'deflation'])('%s is only for before the bell', (id) => {
    const [before, later] = both(id)
    const aim = id === 'exchange' ? { gems: [25] } : {}
    expect([problem(before, id, aim), problem(later, id, aim)]).toEqual(['allowed', 'Only before the bell.'])
  })
  it('Exchange: as many new gems as went in', () => {
    const [before] = both('exchange', { gems: [25, 25, 100] })
    const state = play(before, 'exchange', { gems: [25, 25] })
    expect([gems(state).length, gems(state)[0]]).toEqual([3, 100])
    for (const wrong of [[], [50], [25, 25, 25]]) expect(problem(before, 'exchange', { gems: wrong })).toBe('Pick some of your gems.')
  })
  it('Haggling: 50 less for you, Stinginess: 50 more for everyone', () => {
    const least = (state: WarotState) => [0, 1].map((seat) => warot.viewFor(state, seat).auction!.lots[0].least)
    const lots = [{ minimum: 75 }, { minimum: 25 }]
    const haggling = play(both('haggling', {}, lots)[0], 'haggling')
    expect([least(haggling), warot.viewFor(haggling, 0).auction!.lots[1].least]).toEqual([[25, 75], 0])
    expect(least(play(both('stinginess', {}, lots)[0], 'stinginess'))).toEqual([125, 125])
  })
  it('Luxury and Deflation: every gem counts 100 or 25, the later one holds, and false bids stay 0', () => {
    for (const [id, worth] of [['luxury', 100], ['deflation', 25]] as const) {
      const before = having(both(id, {}, [{}])[0], { spoils: [id, 'luxury', 'deflation'], gems: [50, 25] })
      const state = ready(play(before, id))
      const now = act({ ...state, auction: { ...state.auction!, turn: 0 } }, bid(0, 0, 50), bid(0, 0, 0))
      expect([now.auction!.lots[0].bids.map((one) => one.worth), gems(now)]).toEqual([[worth, 0], [25]])
      expect(problem(play(before, id), id)).not.toBe('allowed')
      const other = id === 'luxury' ? 'deflation' : 'luxury'
      expect(play(play(before, id), other).auction!.worth).toBe(id === 'luxury' ? 25 : 100)
    }
  })
  it('Wares: one more lot, Surplus: two, and never more than 10', () => {
    for (const [id, more] of [['wares', 1], ['surplus', 2]] as const) {
      for (const state of both(id)) {
        const count = state.auction!.lots.length
        expect(play(state, id).auction!.lots).toHaveLength(count + more)
        const full = { ...state, auction: { ...state.auction!, lots: Array.from({ length: 11 - more }, (_, i): Lot => ({ key: `x${i}`, ware: { item: 'battle' }, minimum: 0, bids: [] })) } }
        expect(problem(full, id)).toBe('There is no room for more lots.')
      }
    }
  })
  it('Request: one more, of the kind you say', () => {
    for (const state of both('request')) {
      for (const kind of ['perk', 'tarot', 'pack', 'spell', 'item'] as const) expect(kindOf(play(state, 'request', { kind }).auction!.lots.at(-1)!.ware)).toBe(kind)
      expect(problem(state, 'request', { kind: 'cards' })).toBe('It cannot be used on that.')
      expect(problem(state, 'request')).toBe('It cannot be used on that.')
    }
  })
  it('Sight: every bid on one lot, for you alone', () => {
    const [before, later] = both('sight', {}, [{ bids: [{ by: 1, gem: 75, worth: 75 }] }, {}])
    expect(problem(before, 'sight', { lot: '0' })).toBe('Only in your own turn.')
    const state = play(later, 'sight', { lot: '0' })
    expect([0, 1].map((seat) => warot.viewFor(state, seat).auction!.lots[0].bids[0].gem)).toEqual([75, 75])
    expect(warot.viewFor(later, 0).auction!.lots[0].bids[0].gem).toBeNull()
    expect(problem(later, 'sight', { lot: '1' })).toBe('It cannot be used on that.')
    expect(problem(later, 'sight', { lot: '0' }, 1)).toBe('It is not your turn.')
  })
  it('Sealing: one perk, spell or War item that nobody else has bid on is only for you', () => {
    const lots = [{}, { bids: [{ by: 1, gem: 25, worth: 25 }] as Bid[] }, { ware: { tarot: 'sun' } as Ware }, { ware: { pack: 'royals', count: 1 } as Ware }]
    const [, state] = both('sealing', {}, lots)
    expect(spoilAims(state, 0, 'sealing')).toEqual([{ lot: '0' }])
    const sealed = act(play(state, 'sealing', { lot: '0' }), bid(0, 0, 25), leave(0))
    expect(refuse(sealed, bid(1, 0, 25))).toBe('You cannot bid on that.')
    expect(refuse(sealed, bid(1, 1, 25))).toBe('allowed')
  })
  it('the three Fortunes: 2, 3 and 5 gems, at any time', () => {
    for (const [id, more] of [['minor', 2], ['good', 3], ['major', 5]] as const) for (const state of both(id)) expect(gems(play(state, id))).toHaveLength(2 + more)
    expect(problem(both('minor')[0], 'minor', {}, 1)).toBe('You do not have that.')
    expect(problem(both('minor')[1], 'minor', {}, 1)).toBe('It is not your turn.')
  })
  it('do not use up the turn, and every one of them can be played', () => {
    for (const { id, when } of WAROT_SPOILS) {
      const state = both(id, {}, [{}, { bids: [{ by: 1, gem: 75, worth: 75 }] }])[when === 'before the bell' ? 0 : 1]
      const [action] = legalActions(state, 0).filter(({ type }) => type === 'spoil')
      expect([id, action !== undefined]).toEqual([id, true])
      const next = act(state, action)
      expect([next.auction!.laid, next.auction!.turn, goodsOf(next.players[0]).spoils]).toEqual([0, 0, []])
    }
  })
})

describe('packs', () => {
  const open = (pack: string, count: number, see?: number, more: Partial<Player> = {}, seeds = 60) =>
    Array.from({ length: seeds }, (_, seed) => {
      const start = withPlayer(having(createGame(['You', 'Ash'], seed * 101 + 7, STANDARD), {}), 0, more)
      return [openPack(start, 0, { pack, count, ...(see && { see }) })[0], start] as const
    })
  const cardsIn = (list: readonly Packed[]) => list.map((one) => ('card' in one ? one.card : null)) as PlayingCard[]
  const every = (pack: string, count: number, test: (card: PlayingCard) => boolean) => {
    for (const [list] of open(pack, count)) {
      expect(list).toHaveLength(count)
      expect(cardsIn(list).every(test)).toBe(true)
    }
  }
  const inSuits = (...suits: string[]) => (card: PlayingCard) => 'suit' in card && suits.includes(card.suit)
  it('with cards have only those they say', () => {
    every('royals', 3, (card) => 'rank' in card && ['J', 'Q', 'K', 'A'].includes(card.rank))
    every('militia', 7, (card) => 'rank' in card && ['2', '3', '4', '5', '6'].includes(card.rank))
    every('red', 4, inSuits('swords', 'pentagrams'))
    every('black', 4, inSuits('cups', 'wands'))
    every('recruits', 4, () => true)
    every('champions', 4, () => true)
    // In those with any card there can be a Joker.
    expect(open('recruits', 4, undefined, {}, 200).some(([list]) => cardsIn(list).some(isJoker))).toBe(true)
  })
  it('Veterans: cards from your own discard pile, which leave it. The others stay there', () => {
    const lost = ['KS', 'QC', '5W', '2P', '9C'].map((name, i) => ({ key: `l${i}`, card: card(name) }))
    for (const [list, start] of open('veterans', 2, 4, { lost }, 10)) {
      expect(list).toHaveLength(4)
      const state = unpack(start, 0, list.slice(0, 2))
      expect([state.players[0].lost.length, everyCard(state, 0).length]).toEqual([3, everyCard(start, 0).length])
      for (const one of list.slice(0, 2)) expect(state.players[0].deck.some(({ key }) => 'key' in one && key === one.key)).toBe(true)
    }
    // With nothing in there, no such pack is for sale.
    const state = atAuction()
    for (let seed = 1; seed < 200; seed++) expect(newLot({ ...state, seed: seed * 7 }, 'pack')[0].ware).not.toMatchObject({ pack: 'veterans' })
  })
  it.each([['arsenal', 'basic'], ['grove', 'nature'], ['embers', 'fire'], ['frost', 'ice'], ['thunder', 'electric'], ['zephyr', 'wind'], ['arcane', 'magic'], ['blessings', 'holy'], ['mayhem', 'chaos']])('%s: spells of one element', async (pack, element) => {
    const { spellText } = await import('./goods')
    for (const [list, start] of open(pack, 3)) {
      expect(list).toHaveLength(3)
      for (const one of list) expect('spell' in one && spellText(one.spell).element).toBe(element)
      expect(goodsOf(unpack(start, 0, list).players[0]).tomes).toHaveLength(3)
    }
  })
  it('Sorcery: any spells. Archmage: one of some with 2 or 3 stars, all different', async () => {
    const { spellText } = await import('./goods')
    expect(new Set(open('sorcery', 4, undefined, {}, 150).flatMap(([list]) => list.map((one) => 'spell' in one && one.spell))).size).toBeGreaterThan(20)
    for (const [list] of open('archmage', 1, 4)) {
      expect(new Set(list.map((one) => 'spell' in one && one.spell)).size).toBe(4)
      for (const one of list) expect('spell' in one && spellText(one.spell).stars).toBeGreaterThan(1)
    }
  })
  it('Training: perks, all different. Destiny: Tarots you do not have', () => {
    for (const [list, start] of open('training', 2, 5)) {
      expect(new Set(list.map((one) => 'perk' in one && one.perk.id)).size).toBe(5)
      expect(unpack(start, 0, list.slice(0, 2)).players[0].spare).toHaveLength(2)
    }
    for (const [list, start] of open('destiny', 1, 4, { tarots: [{ id: 'sun', perks: [null, null] }] })) {
      const ids = list.map((one) => 'tarot' in one && one.tarot)
      expect([new Set(ids).size, ids.includes('sun')]).toEqual([4, false])
      expect(unpack(start, 0, list.slice(0, 1)).players[0].tarots).toHaveLength(2)
    }
  })
  it('the cards that are not kept are gone, and every pack there is has something in it', () => {
    for (const { id, see, keep, howMany } of WAROT_PACKS) {
      const count = (howMany ?? keep)![1]
      const lost = Array.from({ length: 8 }, (_, i) => ({ key: `l${i}`, card: card('5C') }))
      for (const [list, start] of open(id, count, see?.[1], { lost }, 8)) {
        expect([id, list.length]).toEqual([id, see?.[1] ?? count])
        const state = unpack(start, 0, list.slice(0, count))
        const size = (one: WarotState) => everyCard(one, 0).length + goodsOf(one.players[0]).tomes.length + one.players[0].spare.length + one.players[0].tarots.length
        expect([id, size(state) - size(start)]).toEqual([id, id === 'veterans' ? 0 : count])
      }
    }
  })
})
