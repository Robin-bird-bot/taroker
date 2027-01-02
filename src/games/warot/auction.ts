import { WAROT_ECONOMY } from '../../data'
import { allowed, refused, type Outcome } from '../../engine/game'
import { shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { taken } from './decks'
import { drawGems, goodsOf, spoilText, wages, weighted, withGoods } from './goods'
import { settingsOf, spoilsIn, type WarotSettings } from './settings'
import { note, type Auction, type Bidder, type Lot, type Player, type Step, type WareKind, type WarotState } from './state'
import { give, kindOf, newLot, seenByAll, waresNow } from './wares'

/*
 * The auction. Everybody in `players` is at it: the two of an ordinary game, or up to eight of a tournament. It runs as a
 * step between rounds: everybody looks at the lots, then they bid in turns, and then all of it is settled at once. How
 * that is shown, lot by lot, is up to the screen.
 */

const { mostLots, mostLotsAtTheStart, mostSpoils, revealedByChance } = WAROT_ECONOMY

// ---------- When there is one, and what it pays ----------

/** How many rounds from one auction to the next, with so many players at the start of the game. */
export const gapOf = ({ every }: WarotSettings, players: number) => every || Math.max(1, players - 1)
export const isAuctionDay = (settings: WarotSettings, round: number, players: number) => settings.auc > 0 && round > 0 && round % gapOf(settings, players) === 0

/** Everybody gets their gems for the rounds since the last auction, and whoever lost some may draw spoils when it begins. */
export function payDay(state: WarotState, seat: Seat, players: number): WarotState {
  const settings = settingsOf(state)
  const { gems, owed, draws } = goodsOf(state.players[seat])
  const [won, lost, seed] = wages(owed, settings, state.seed)
  const perLoss = settings.spl || (players > 3 ? 1 : 2)
  const more = settings.spo ? owed.filter((round) => round.won === false).length * perLoss : 0
  const next = withGoods({ ...state, seed }, seat, { gems: [...gems, ...won, ...lost], owed: [], draws: draws + more })
  return note(next, { type: 'paid', seat, won, lost })
}

// ---------- The start ----------

function drawSpoils(state: WarotState, seat: Seat): WarotState {
  const { spoils, draws } = goodsOf(state.players[seat])
  const list = spoilsIn(settingsOf(state))
  const drawn: string[] = []
  let { seed } = state
  for (let i = 0; i < draws && list.length > 0 && spoils.length + drawn.length < mostSpoils; i++) {
    const [spoil, next] = weighted(list, ({ weight }) => weight, seed)
    seed = next
    drawn.push(spoil.id)
  }
  return draws > 0 ? withGoods({ ...state, seed }, seat, { spoils: [...spoils, ...drawn], draws: 0 }) : state
}
const cardsOf = ({ deck, hand }: Player) => deck.length + hand.length

/** Everybody has arrived. Lots that were tied come first, then there are new ones. `gap`: how many rounds lie between two auctions. */
export function openAuction(before: WarotState, gap: number): WarotState {
  const settings = settingsOf(before)
  const seats = before.players.map((_, seat) => seat)
  let next = seats.reduce(drawSpoils, before)
  // Later is better, so whoever is ahead begins.
  const [mixed, seed] = shuffle(seats, next.seed)
  const order = mixed.sort((a, b) => next.wins[b] - next.wins[a] || cardsOf(next.players[b]) - cardsOf(next.players[a]))
  const count = Math.min(mostLotsAtTheStart, settings.lots + Math.max(0, seats.length - 2) + (gap > 2 ? 1 : 0) + (gap > 4 ? 1 : 0))
  const tied = (next.unsold ?? []).slice(0, count)
  const auction: Auction = {
    stage: 'viewing', lots: tied, order, turn: order[0], laid: 0, worth: null, minimum: 0, settled: [],
    bidders: seats.map((): Bidder => ({ ready: false, out: false, fakes: settings.fake, minimum: 0, sees: [] })),
  }
  next = { ...next, seed, auction, unsold: next.unsold?.slice(count) }
  tied.forEach((lot, at) => {
    const [all, after] = seenByAll(next, lot)
    next = { ...after, auction: { ...after.auction!, lots: after.auction!.lots.with(at, all) } }
  })
  while (next.auction!.lots.length < count) next = addLot(next)
  const held = (state: WarotState, seat: Seat) => goodsOf(state.players[seat]).spoils.length
  return note(next, { type: 'auction', drew: seats.map((seat) => held(next, seat) - held(before, seat)) })
}
function addLot(state: WarotState, kind?: WareKind): WarotState {
  const [lot, next] = newLot(state, kind)
  return { ...next, auction: { ...next.auction!, lots: [...next.auction!.lots, lot] } }
}

// ---------- Bidding ----------

const withBidder = (state: WarotState, seat: Seat, change: Partial<Bidder>): WarotState => ({
  ...state, auction: { ...state.auction!, bidders: state.auction!.bidders.map((bidder, at) => (at === seat ? { ...bidder, ...change } : bidder)) },
})
const withLot = (state: WarotState, key: string, change: Partial<Lot>): WarotState => ({
  ...state, auction: { ...state.auction!, lots: state.auction!.lots.map((lot) => (lot.key === key ? { ...lot, ...change } : lot)) },
})
/** The least a player has to lay on a lot to win it. */
export const minimumFor = ({ minimum, bidders }: Auction, lot: Lot, seat: Seat) => Math.max(0, lot.minimum + minimum + (bidders[seat]?.minimum ?? 0))
/** What somebody has laid on a lot so far. */
export const totalOf = ({ bids }: Lot, seat: Seat) => bids.reduce((sum, { by, worth }) => sum + (by === seat ? worth : 0), 0)
export const worthOf = ({ worth }: Auction, gem: number) => (gem === 0 ? 0 : (worth ?? gem))
export const canBidOn = ({ sealed }: Lot, seat: Seat) => sealed === undefined || sealed === seat
const biddersOn = ({ bids }: Lot) => [...new Set(bids.map(({ by }) => by))]

/** Whether a player has anything left to do in the bidding. */
function canGoOn({ players, auction }: WarotState, seat: Seat): boolean {
  const { gems, spoils } = goodsOf(players[seat])
  const { lots, bidders } = auction!
  const hasGems = gems.length > 0 || bidders[seat].fakes > 0
  return !bidders[seat].out && lots.some((lot) => canBidOn(lot, seat)) && (hasGems || spoils.some((id) => spoilText(id).gems))
}
/** The next one in order who can still do something. When there is nobody, the lots are settled. */
function nextBidder(state: WarotState): WarotState {
  const { order, turn } = state.auction!
  const at = order.indexOf(turn)
  let next = state
  for (const seat of [...order.slice(at + 1), ...order.slice(0, at + 1)]) {
    if (canGoOn(next, seat)) return { ...next, auction: { ...next.auction!, turn: seat, laid: 0 } }
    next = withBidder(next, seat, { out: true })
  }
  return settle(next)
}

export type AuctionAction =
  /** Ready for the bell. */
  | { type: 'ready'; seat: Seat }
  /** Lays a gem on a lot, or a false bid with 0. */
  | { type: 'bid'; seat: Seat; lot: string; gem: number }
  /** At the start of a turn: out of this auction. After a bid: done for this turn. */
  | { type: 'pass'; seat: Seat }
  | ({ type: 'spoil'; seat: Seat; spoil: string } & SpoilAim)

export function inAuction(state: WarotState, action: AuctionAction): Outcome<WarotState> {
  const { seat } = action
  const { stage, lots, bidders, laid, order } = state.auction!
  if (action.type === 'spoil') return playSpoil(state, seat, action.spoil, action)
  if (stage === 'viewing') {
    if (action.type !== 'ready') return refused('The bell has not rung yet.')
    const next = withBidder(state, seat, { ready: true })
    if (!next.auction!.bidders.every(({ ready }) => ready)) return allowed(next)
    // The one before the first in the order is the last.
    return allowed(nextBidder({ ...next, auction: { ...next.auction!, stage: 'bidding', turn: order.at(-1)! } }))
  }
  if (action.type === 'pass') return allowed(nextBidder(laid === 0 ? withBidder(state, seat, { out: true }) : state))
  if (action.type !== 'bid') return refused('The bidding has begun.')
  const lot = lots.find(({ key }) => key === action.lot)
  if (!lot || !canBidOn(lot, seat)) return refused('You cannot bid on that.')
  const { gems } = goodsOf(state.players[seat])
  if (action.gem === 0 ? bidders[seat].fakes < 1 : !gems.includes(action.gem)) return refused('You do not have that.')
  let next = action.gem === 0 ? withBidder(state, seat, { fakes: bidders[seat].fakes - 1 }) : withGoods(state, seat, { gems: gems.toSpliced(gems.indexOf(action.gem), 1) })
  next = withLot(next, lot.key, { bids: [...lot.bids, { by: seat, gem: action.gem, worth: worthOf(state.auction!, action.gem) }] })
  next = { ...next, auction: { ...next.auction!, laid: laid + 1 } }
  return allowed(laid + 1 >= settingsOf(state).turn || !canGoOn(next, seat) ? nextBidder(next) : next)
}

// ---------- The result ----------

/** Every lot goes to whoever laid the most on it, if that is enough. After a tie it comes back with its bids in the next auction. */
function settle(state: WarotState): WarotState {
  const auction = state.auction!
  let { seed } = state
  const lots = auction.lots.map((lot): Lot => {
    const totals = biddersOn(lot).map((seat) => ({ seat, total: totalOf(lot, seat) }))
    const able = totals.filter(({ seat, total }) => total > 0 && total >= minimumFor(auction, lot, seat))
    const total = Math.max(0, ...able.map((one) => one.total))
    const best = able.filter((one) => one.total === total)
    // The smallest opens first. Those close to the top come in any order, so that being last gives nothing away.
    const top = Math.max(0, ...totals.map((one) => one.total))
    const isClose = (one: { total: number }) => one.total >= top - revealedByChance
    let close: typeof totals
    ;[close, seed] = shuffle(totals.filter(isClose), seed)
    const order = [...totals.filter((one) => !isClose(one)).sort((a, b) => a.total - b.total), ...close].map(({ seat }) => seat)
    const how = best.length === 1 ? 'won' : best.length > 1 ? 'tied' : 'gone'
    return { ...lot, end: { how, winner: how === 'won' ? best[0].seat : null, total, order } }
  })
  const heat = (lot: Lot) => Math.max(1, biddersOn(lot).length)
  const settled = lots.toSorted((a, b) => heat(a) - heat(b))
  const tied = lots.filter(({ end }) => end!.how === 'tied').map(({ key, ware, theirs, minimum, bids }): Lot => ({ key, ware, ...(theirs && { theirs }), minimum, bids: bids.map((bid) => ({ ...bid, open: true })), tied: true }))
  let next: WarotState = {
    ...state, seed, auction: { ...auction, stage: 'over', lots, settled: settled.map(({ key }) => key) }, unsold: [...(state.unsold ?? []), ...tied],
    players: state.players.map((player) => ({ ...player, todo: player.todo.filter(({ type }) => type !== 'auction') })),
  }
  for (const { ware, theirs, end } of settled) {
    const { how, winner, total } = end!
    const got = winner === null ? null : theirs?.[winner]
    next = note(next, { type: 'lot', ware, how, winner, total, ...(got && { got }) })
    if (winner !== null) next = give(got ? taken(next, winner, got) : next, winner, got ?? ware)
  }
  return next
}

// ---------- Spoils ----------

/** What a spoil is played on: a lot, a kind of lot, or some gems. */
export interface SpoilAim {
  lot?: string
  kind?: WareKind
  gems?: number[]
}
interface SpoilEffect {
  /** Everything it can be played on. Without an entry it needs nothing. Of gems there are only some of the many ways. */
  aims?: (state: WarotState, seat: Seat) => SpoilAim[]
  play: (state: WarotState, seat: Seat, aim: SpoilAim) => WarotState
}

function moreGems(state: WarotState, seat: Seat, count: number): WarotState {
  const [gems, seed] = drawGems(count, state.seed)
  return withGoods({ ...state, seed }, seat, { gems: [...goodsOf(state.players[seat]).gems, ...gems] })
}
const isCovered = ({ open, by }: Lot['bids'][number], seat: Seat) => !open && by !== seat
const lotsWhere = (state: WarotState, test: (lot: Lot) => boolean): SpoilAim[] => state.auction!.lots.filter(test).map(({ key }) => ({ lot: key }))

const SPOILS: Record<string, SpoilEffect> = {
  exchange: {
    // All of one worth and everything below it.
    aims(state, seat) {
      const { gems } = goodsOf(state.players[seat])
      return [...new Set(gems)].sort((a, b) => a - b).map((most) => ({ gems: gems.filter((gem) => gem <= most) }))
    },
    play(state, seat, { gems: out = [] }) {
      const left = [...goodsOf(state.players[seat]).gems]
      for (const gem of out) left.splice(left.indexOf(gem), 1)
      return moreGems(withGoods(state, seat, { gems: left }), seat, out.length)
    },
  },
  haggling: { play: (state, seat) => withBidder(state, seat, { minimum: state.auction!.bidders[seat].minimum + spoilText('haggling').minimum! }) },
  stinginess: { play: (state) => ({ ...state, auction: { ...state.auction!, minimum: state.auction!.minimum + spoilText('stinginess').minimum! } }) },
  request: {
    aims: (state) => waresNow(state).filter((kind) => kind !== 'cards').map((kind) => ({ kind })),
    play: (state, _, { kind }) => addLot(state, kind),
  },
  sight: {
    aims: (state, seat) => lotsWhere(state, ({ key, bids }) => bids.some((bid) => isCovered(bid, seat)) && !state.auction!.bidders[seat].sees.includes(key)),
    play: (state, seat, { lot }) => withBidder(state, seat, { sees: [...state.auction!.bidders[seat].sees, lot!] }),
  },
  sealing: {
    aims: (state, seat) => lotsWhere(state, ({ ware, sealed, bids }) => ['perk', 'spell', 'item'].includes(kindOf(ware)) && sealed === undefined && bids.every(({ by }) => by === seat)),
    play: (state, seat, { lot }) => withLot(state, lot!, { sealed: seat }),
  },
}
/** One that only has numbers: gems, lots, or what every gem is worth. */
const plainSpoil = (id: string): SpoilEffect => ({
  play(state, seat) {
    const { gems = 0, lots = 0, worth } = spoilText(id)
    let next = gems > 0 ? moreGems(state, seat, gems) : state
    for (let i = 0; i < lots; i++) next = addLot(next)
    return worth === undefined ? next : { ...next, auction: { ...next.auction!, worth } }
  },
})
const effectOf = (id: string) => SPOILS[id] ?? plainSpoil(id)

/** Why a spoil cannot be played right now, or null when it can. */
export function spoilProblem(state: WarotState, seat: Seat, id: string): string | null {
  const { stage, lots, worth: now, turn } = state.auction!
  const { when, lots: more = 0, worth } = spoilText(id)
  if (!goodsOf(state.players[seat]).spoils.includes(id)) return 'You do not have that.'
  if (stage === 'viewing' ? when === 'in your own turn' : when === 'before the bell' || turn !== seat) return stage === 'viewing' ? 'Only in your own turn.' : when === 'before the bell' ? 'Only before the bell.' : 'It is not your turn.'
  if (lots.length + more > mostLots) return 'There is no room for more lots.'
  if (worth !== undefined && worth === now) return 'Every gem is worth that already.'
  return effectOf(id).aims?.(state, seat).length === 0 ? 'There is nothing to use it on.' : null
}
/** Everything a spoil can be played on. */
export const spoilAims = (state: WarotState, seat: Seat, id: string): SpoilAim[] => (spoilProblem(state, seat, id) ? [] : (effectOf(id).aims?.(state, seat) ?? [{}]))

function playSpoil(state: WarotState, seat: Seat, id: string, { lot, kind, gems }: SpoilAim): Outcome<WarotState> {
  const problem = spoilProblem(state, seat, id)
  if (problem) return refused(problem)
  const { aims, play } = effectOf(id)
  const held = goodsOf(state.players[seat])
  if (id === 'exchange') {
    const left = [...held.gems]
    const has = (gem: number) => left.includes(gem) && left.splice(left.indexOf(gem), 1).length > 0
    if (!gems?.length || !gems.every(has)) return refused('Pick some of your gems.')
  } else if (aims && !aims(state, seat).some((aim) => aim.lot === lot && aim.kind === kind)) return refused('It cannot be used on that.')
  const spent = withGoods(state, seat, { spoils: held.spoils.toSpliced(held.spoils.indexOf(id), 1) })
  const ware = state.auction!.lots.find(({ key }) => key === lot)?.ware
  return allowed(play(note(spent, { type: 'spoil', seat, spoil: id, ...(ware && { ware, lot }), ...(kind && { kind }) }), seat, { lot, kind, gems }))
}

// ---------- Who is asked, and what they can do ----------

/** Who the auction waits for. */
export function busyAt({ auction }: WarotState): Seat[] {
  if (!auction || auction.stage === 'over') return []
  return auction.stage === 'bidding' ? [auction.turn] : auction.bidders.flatMap(({ ready }, seat) => (ready ? [] : [seat]))
}
export function auctionActions(state: WarotState, seat: Seat): AuctionAction[] {
  const { stage, lots, bidders } = state.auction!
  const { gems, spoils } = goodsOf(state.players[seat])
  const played = [...new Set(spoils)].flatMap((spoil) => spoilAims(state, seat, spoil).map((aim): AuctionAction => ({ type: 'spoil', seat, spoil, ...aim })))
  if (stage === 'viewing') return [{ type: 'ready', seat }, ...played]
  const pouches = [...new Set(gems), ...(bidders[seat].fakes > 0 ? [0] : [])]
  return [
    { type: 'pass', seat },
    ...lots.filter((lot) => canBidOn(lot, seat)).flatMap(({ key }) => pouches.map((gem): AuctionAction => ({ type: 'bid', seat, lot: key, gem }))),
    ...played,
  ]
}
/** The steps of an auction day, between the free pick and putting perks on Tarots. */
export const AUCTION_STEPS: Step[] = [{ type: 'auction' }, { type: 'settled' }]
export const isAtAuction = ({ todo }: Pick<Player, 'todo'>) => todo[0]?.type === 'auction'
