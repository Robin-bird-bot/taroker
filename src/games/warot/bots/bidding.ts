import { WAROT_ECONOMY } from '../../../data'
import { random, randomBelow, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { drawGems } from '../goods'
import { warot, type WarotAction } from '../rules'
import type { OwnKind, Player, WarotState } from '../state'
import type { SeenAuction, SeenLot, WarotView } from '../view'
import { kindOf } from '../wares'
import type { Memory } from './memory'
import type { Mind } from './mind'
import { leaning, softened, traitsOf, type Traits } from './style'
import { needsOf, packedValue, wareValue, type Needs } from './value'

/*
 * At an auction. Whatever is laid is gone, whoever wins, so a bot asks of every lot: what is it worth to me, how likely is it
 * mine with so much on it, and is that more than the gems would bring me later? It sees as much as anybody: how many pouches
 * lie there and how many are left, but not what is in them.
 */

const { gems: GEMS } = WAROT_ECONOMY
/** What is in a pouch on average, and how far it is usually from that. */
const MEAN = GEMS.reduce((sum, { worth, chance }) => sum + worth * chance, 0)
const SPREAD = Math.sqrt(GEMS.reduce((sum, { worth, chance }) => sum + chance * (worth - MEAN) ** 2, 0))
const squash = (value: number) => 1 / (1 + Math.exp(-value))

interface Hall {
  auction: SeenAuction
  you: Seat
  gems: number[]
  /** By seat: how many pouches each of them can still lay. */
  pouches: number[]
  /** What a gem kept for the next auction is worth, next to its number. */
  later: number
}
function hallOf(view: WarotView, traits: Traits, { keeps }: Mind): Hall {
  const left = view.players.map(({ cardsInDeck, cardsInHand }) => cardsInDeck + cardsInHand)
  // Gems are no use when the game ends before the next auction.
  const isLate = Math.min(...left) <= view.settings.hand + 2
  return { auction: view.auction!, you: view.you, gems: view.goods.gems, pouches: view.players.map(({ pouches }) => pouches), later: isLate ? 0.12 : keeps * (1 - 0.7 * leaning(traits, 'spendGems')) }
}

const worthIn = ({ worth }: SeenAuction, gem: number) => (gem === 0 ? 0 : (worth ?? gem))
const laidBy = (lot: SeenLot, seat: Seat) => lot.bids.reduce((sum, { by, worth }) => sum + (by === seat ? (worth ?? 0) : 0), 0)

/** How likely this lot goes to somebody with so much on it. */
function chanceWith({ auction, you, pouches }: Hall, lot: SeenLot, total: number): number {
  if (total <= 0 || total < lot.least) return 0
  if (lot.sealed === you) return 1
  const usual = auction.worth ?? MEAN
  let all = 1
  auction.bidders.forEach(({ out }, seat) => {
    if (seat === you || (lot.sealed !== null && lot.sealed !== seat)) return
    const bids = lot.bids.filter(({ by }) => by === seat)
    const covered = bids.filter(({ worth }) => worth === null).length
    const more = out ? 0 : Math.min(pouches[seat] ?? 0, auction.most)
    if (bids.length === 0) {
      // Somebody who can still bid on anything may come for this one.
      const comes = Math.min(0.55, (1.1 * more) / Math.max(2, auction.lots.length))
      all *= 1 - comes * (1 - squash((total - Math.max(lot.minimum, 1.3 * usual)) / 22))
      return
    }
    // One pouch in six is empty.
    const mean = laidBy(lot, seat) + covered * usual * 0.84 + (more > 0 ? 0.4 * usual : 0)
    const spread = Math.sqrt(covered * (auction.worth ? 0.14 * usual ** 2 : SPREAD ** 2 * 1.5) + (more > 0 ? (0.6 * usual) ** 2 : 0))
    all *= spread < 1 ? (total > mean ? 1 : total === mean ? 0.1 : 0) : squash((1.7 * (total - mean - 1)) / spread)
  })
  return all
}

/** Every sum that some of these gems come to, each with the gems that are worth the least by themselves. */
function sums(auction: SeenAuction, gems: number[]): { total: number; cost: number; gems: number[] }[] {
  let list = new Map([[0, { total: 0, cost: 0, gems: [] as number[] }]])
  for (const gem of [...gems].sort((a, b) => a - b)) {
    const next = new Map(list)
    for (const one of list.values()) {
      const more = { total: one.total + worthIn(auction, gem), cost: one.cost + gem, gems: [...one.gems, gem] }
      if ((next.get(more.total)?.cost ?? Infinity) > more.cost) next.set(more.total, more)
    }
    list = next
  }
  return [...list.values()].filter(({ total }) => total > 0)
}

interface Bid {
  lot: string
  gems: number[]
  gain: number
}
/** What it would lay where, the best first, and what it expects to get out of it altogether. */
function planFor(hall: Hall, values: Map<string, number>): { bids: Bid[]; gain: number } {
  const { auction, you, later } = hall
  const left = [...hall.gems]
  const laid = new Map(auction.lots.map((lot) => [lot.key, laidBy(lot, you)]))
  const bids: Bid[] = []
  while (left.length > 0) {
    const some = sums(auction, left)
    let best: Bid & { total: number } | null = null
    for (const lot of auction.lots) {
      if (lot.sealed !== null && lot.sealed !== you) continue
      const value = values.get(lot.key) ?? 0
      const already = laid.get(lot.key)!
      const now = value * chanceWith(hall, lot, already)
      for (const { total, cost, gems } of some) {
        const gain = value * chanceWith(hall, lot, already + total) - now - later * cost
        if (gain > (best?.gain ?? 1)) best = { lot: lot.key, gems, gain, total }
      }
    }
    if (!best) break
    bids.push(best)
    laid.set(best.lot, laid.get(best.lot)! + best.total)
    for (const gem of best.gems) left.splice(left.indexOf(gem), 1)
  }
  // What lies there already is part of what can be hoped for.
  const hoped = auction.lots.reduce((sum, lot) => sum + (values.get(lot.key) ?? 0) * chanceWith(hall, lot, laidBy(lot, you)), 0)
  return { bids, gain: hoped + bids.reduce((sum, { gain }) => sum + gain, 0) + later * hall.gems.reduce((sum, gem) => sum + gem, 0) }
}

/** Everybody thinks a little differently about every lot, and sticks to it. */
function taste(key: string, seed: Seed, much: number): number {
  const [luck] = random([...key].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, seed))
  return 1 - much + 2 * much * luck
}
const valuesOf = (auction: SeenAuction, needs: Needs, seed: Seed, mind: Mind) =>
  new Map(auction.lots.map((lot) => [lot.key, wareValue(needs, lot.ware) * taste(lot.key, seed, mind.taste) + (mind.denies > 0 ? mind.denies * denied(auction, lot, needs) : 0)]))

/** What it is worth that somebody else does not get it: as much as it is to them, shared by everybody who plays against them. */
function denied(auction: SeenAuction, lot: SeenLot, { view, traits, knows }: Needs): number {
  const { players, you } = view
  const left = players.map(({ cardsInDeck, cardsInHand }) => cardsInDeck + cardsInHand)
  const wants = auction.bidders.flatMap(({ out }, seat) => (seat !== you && left[seat] > 0 && (!out || lot.bids.some(({ by }) => by === seat)) ? [seat] : []))
  if (wants.length === 0) return 0
  const bidding = wants.filter((seat) => lot.bids.some(({ by }) => by === seat))
  const usual = wareValue({ ...needsOf(view, {}, knows), left: null }, lot.isOwn ? { each: kindOf(lot.ware) as OwnKind } : lot.ware)
  // Whoever is ahead counts more.
  const average = left.reduce((sum, count) => sum + count, 0) / left.length
  const ahead = bidding.length > 0 ? Math.max(...bidding.map((seat) => left[seat])) / average : 0.5
  return ((1 + leaning(traits, 'goForLeader')) * usual * Math.min(1.5, ahead)) / wants.length
}

/** An auction like this one, as far as it can be seen, to try a spoil in. What is in the pouches of others is made up. */
function guessHall(view: WarotView, from: Seed): WarotState {
  const { auction, you, settings } = view
  let seed = from
  const gems = (count: number) => {
    let list: number[]
    ;[list, seed] = drawGems(Math.max(0, count), seed)
    return list
  }
  const blank = { joker: 1 } as const
  const players = view.players.map((seen, seat): Player => ({
    name: '', tarots: seen.tarots, spare: seen.spare, mana: seen.mana, tower: null, used: [], begun: false, rally: null, sore: false, asksDraw: false, todo: [{ type: 'auction' }],
    deck: Array.from({ length: seen.cardsInDeck }, (_, i) => ({ key: `c${seat}-${i}`, card: blank })), hand: [], lanes: seen.lanes.map(() => null),
    lost: seen.lost.map((card, i) => ({ key: `l${seat}-${i}`, card: card ?? blank })),
    goods: { ...(seat === you ? view.goods : { gems: gems(seen.pouches - Math.min(1, settings.fake)), tomes: [], items: [], spoils: [] }), draws: 0, owed: [], banners: seen.banners },
    ...(seat === you && view.own && { own: view.own }),
  }))
  const seen = auction!
  return {
    settings, round: view.round, phase: 'between', opening: view.opening, turn: view.turn, turns: view.turns, made: 1_000_000, pending: null, tasks: [], quiet: 0,
    winner: view.winner, champion: null, had: view.had, wins: view.wins, log: [], players,
    auction: {
      stage: seen.stage, order: seen.order, turn: seen.turn, laid: seen.laid, worth: seen.worth, settled: [], minimum: 0,
      lots: seen.lots.map(({ key, ware, minimum, bids, sealed, tied, isOwn }) => ({
        key, ware: isOwn ? { each: kindOf(ware) as OwnKind } : ware, ...(isOwn && { theirs: players.map((_, seat) => (seat === you ? ware : null)) }), minimum, ...(sealed !== null && { sealed }), ...(tied && { tied }),
        bids: bids.map(({ by, gem, worth }) => {
          const [made] = gem === null ? gems(1) : [gem]
          return { by, gem: made, worth: worth ?? worthIn(seen, made), ...(by !== you && gem !== null && { open: true as const }) }
        }),
      })),
      bidders: seen.bidders.map(({ ready, out }, seat) => ({ ready, out, fakes: seat === you ? seen.fakes : Math.min(1, settings.fake), minimum: seen.lots[0] && seat === you ? seen.lots[0].least - seen.lots[0].minimum : 0, sees: [] })),
    },
    seed,
  }
}
/** What keeping a spoil for another time is worth, in gems. */
const KEPT = 7

/** One auction move: a spoil if it helps now, a bid, or nothing more. */
export function auctionMove(view: WarotView, memory: Memory, mind: Mind): { action: WarotAction; memory: Memory } {
  const { you: seat, actions } = view
  const auction = view.auction!
  const traits = softened(traitsOf(memory), mind.leans)
  const needs = needsOf(view, traits, mind.knows)
  // The same for the whole auction, and different for everybody.
  const mood = view.round * 7919 + seat * 104729 + view.settings.deck
  let { seed } = memory
  let luck: number
  ;[luck, seed] = random(seed)
  const done = (action: WarotAction) => ({ action, memory: { ...memory, seed } })
  const hall = hallOf(view, traits, mind)
  const values = valuesOf(auction, needs, mood, mind)
  const plan = planFor(hall, values)

  const spoils = actions.filter((action) => action.type === 'spoil')
  if (spoils.length > 0 && auction.laid === 0) {
    const state = guessHall(view, seed)
    const before = { ...view, auction: warot.viewFor(state, seat).auction }
    const now = planFor(hallOf(before, traits, mind), values).gain
    const keeps = KEPT * (view.goods.spoils.length > 3 || hall.later < 0.3 ? 0.3 : 1)
    const judged = spoils.flatMap((action) => {
      const result = warot.applyAction(state, action)
      if (!result.ok) return []
      const after = warot.viewFor(result.state, seat)
      const then = { ...view, auction: after.auction, goods: { ...view.goods, gems: after.goods.gems }, players: after.players }
      return [{ action, gain: planFor({ ...hallOf(then, traits, mind), later: hall.later }, valuesOf(after.auction!, needs, mood, mind)).gain - now }]
    })
    const best = judged.reduce<(typeof judged)[number] | null>((a, b) => (!a || b.gain > a.gain ? b : a), null)
    if (best && best.gain > keeps) return done(best.action)
  }
  const ready = actions.find(({ type }) => type === 'ready')
  if (ready) return done(ready)

  const bid = (lot: string, gem: number) => actions.find((action) => action.type === 'bid' && action.lot === lot && action.gem === gem)
  const pass = actions.find(({ type }) => type === 'pass')!
  const [first] = plan.bids
  // Now and then an empty pouch, to frighten others away or to lead them astray. It also keeps somebody in the auction.
  const isOpen = auction.lots.filter(({ sealed }) => sealed === null || sealed === seat)
  const rivals = auction.bidders.some(({ out }, other) => other !== seat && !out)
  if (auction.fakes > 0 && rivals && isOpen.length > 0 && luck < (first ? 0.16 : 0.3) * (1 + leaning(traits, 'bluff'))) {
    let at: number
    ;[at, seed] = randomBelow(isOpen.length, seed)
    const fake = bid(luck < 0.08 * (1 + leaning(traits, 'bluff')) && first ? first.lot : isOpen[at].key, 0)
    if (fake) return done(fake)
  }
  if (!first) return done(pass)
  // The biggest first. While all are worth the same, the smallest.
  return done(bid(first.lot, first.gems.at(auction.worth === null ? -1 : 0)!) ?? pass)
}

/** Which things out of a pack to keep. */
export function packMove(view: WarotView, memory: Memory, mind: Mind): { action: WarotAction; memory: Memory } {
  const needs = needsOf(view, softened(traitsOf(memory), mind.leans), mind.knows)
  const options = (view.step?.type === 'pack' && view.step.options) || []
  const values = options.map((one) => packedValue(needs, one))
  const worth = (action: WarotAction) => (action.type === 'unpack' ? action.keep.reduce((sum, at) => sum + values[at], 0) : -1)
  return { action: view.actions.reduce((a, b) => (worth(b) > worth(a) ? b : a)), memory: { ...memory, seed: memory.seed + 1 } }
}
