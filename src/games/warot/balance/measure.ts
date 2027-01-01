import { random } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { needsOf, packedValue } from '../bots/value'
import { goodsOf, itemText, packText, withGoods } from '../goods'
import { attach, fits, newPerk, newTarot, ranksKept, startAttaching } from '../picks'
import { warot } from '../rules'
import { STANDARD } from '../settings'
import { withPlayer, type ItemChoice, type Packed, type PerkId, type WarotState } from '../state'
import { openPack, unpack } from '../wares'
import { playOn, playRounds, type Force, type Outcome } from './play'
import { auctionDay, dealt, plainStart, situation, type Situation } from './situations'
import { nameOf, type Counter, type Pair, type Thing } from './things'

/** What one situation says about a thing: how much better it went with it, for both players one after the other. */
export interface Sample {
  name: string
  /** More rounds won, from -1 to 1. Null for what only matters for the whole game. */
  round: number | null
  /** More chance to win the game. */
  game: number
  /** How many of the two used it, and in how many of those the round was won. */
  used: number
  wonWith: number
  /** How many of the two it could be tried for. */
  of: number
  /** For a pair: how much more the two did together than each by itself added up. For a counter: how much more or less the strong thing did against it. */
  extra?: number
}

const TESTED = 'tested'
const withTome = (state: WarotState, seat: Seat, id: string, key: string) => withGoods(state, seat, { tomes: [...goodsOf(state.players[seat]).tomes, { key, id }] })
const withItem = (state: WarotState, seat: Seat, id: string) => withGoods(state, seat, { items: [...goodsOf(state.players[seat]).items, id] })

/** Takes perks and Tarots in hand before the round is dealt, as after a free pick. */
const arranging = (state: WarotState, seat: Seat): WarotState => withPlayer(state, seat, { todo: [{ type: 'arrange', options: null, attaching: null }] })

/** A slot of this player that takes this perk, emptied. Null if there is none. Which one it is does not depend on anything else, so that two tries can be compared. */
function emptySlot(state: WarotState, seat: Seat, id: PerkId): { state: WarotState; tarot: number; slot: number } | null {
  const { tarots } = state.players[seat]
  const able = tarots.flatMap((owned, tarot) => owned.perks.flatMap((_, slot) => (fits(id, owned.id, slot) ? [{ tarot, slot }] : [])))
  if (able.length === 0) return null
  const at = able[Math.floor(random(state.seed + 29)[0] * able.length)]
  const empty = tarots.map((owned, i) => (i === at.tarot ? { ...owned, perks: owned.perks.toSpliced(at.slot, 1, null) } : owned))
  return { state: withPlayer(state, seat, { tarots: empty }), ...at }
}
/** Puts a new perk in that slot. Ranks that already have one keep theirs, or it would also count what was lost. Null if there is no rank left for it. The cards are dealt as they would be without it. */
function slotted(state: WarotState, seat: Seat, id: PerkId): WarotState | null {
  const found = emptySlot(state, seat, id)
  if (!found) return null
  const [perk, next] = newPerk(found.state, [id], state.round)
  const ready = withPlayer({ ...next, seed: state.seed }, seat, { spare: [...next.players[seat].spare, perk] })
  const attaching = startAttaching(ready.players[seat], perk.key, ready.players[seat].tarots[found.tarot].id, found.slot)
  if (typeof attaching === 'string') return null
  const decided = { ...attaching, answers: attaching.asks.map(() => 'old' as const) }
  return ranksKept(perk, decided).length > 0 ? attach(ready, seat, decided) : null
}

/** Opens a pack and keeps what this player likes best. */
function opened(state: WarotState, seat: Seat, id: string): WarotState {
  const pack = packText(id)
  const some = ([least, most]: [number, number]) => least + Math.floor(random(state.seed + 11)[0] * (most - least + 1))
  const count = some(pack.howMany ?? pack.keep!)
  const see = pack.see && Math.max(count, pack.from === 'discard' ? Math.min(some(pack.see), state.players[seat].lost.length) : some(pack.see))
  const [options, next] = openPack(state, seat, { pack: id, count, ...(see && { see }) })
  const needs = needsOf(warot.viewFor(next, seat))
  const kept = options.map((one): { one: Packed; worth: number } => ({ one, worth: packedValue(needs, one) })).sort((a, b) => b.worth - a.worth).slice(0, count)
  const after = unpack(next, seat, kept.map(({ one }) => one))
  return pack.of === 'perk' || pack.of === 'tarot' ? arranging(after, seat) : after
}

const partsOf = (thing: Thing | Pair | Counter): Thing[] => (thing.kind === 'pair' ? thing.parts : thing.kind === 'counter' ? [thing.strong] : [thing])
const isItem = (thing: Thing) => thing.kind === 'item'
/** How a thing has to be measured. */
interface Way {
  /** It is there for an auction. */
  atAuction: boolean
  /** There are auctions later, because it gives gems. */
  hasAuctions: boolean
  /** How many rounds are played. */
  rounds: number
  /** A perk for one round is compared to the same slot without anything in it. */
  slotFor?: PerkId
}
const ALL = 99
function wayOf(thing: Thing | Pair | Counter, isShort: boolean): Way {
  const parts = partsOf(thing)
  const atAuction = parts.some(({ kind }) => kind === 'spoil' || kind === 'gem')
  const items = parts.flatMap((one) => (one.kind === 'item' ? [itemText(one.id)] : []))
  const hasAuctions = atAuction || items.some(({ times }) => times)
  // Tarots and perks last for the whole game. One round says more about them in the same time, but not what comes of them later.
  const lasts = hasAuctions || (isShort ? parts.some(({ kind }) => kind === 'pack') : parts.some(({ kind }) => kind === 'pack' || kind === 'tarot' || kind === 'perk'))
  if (thing.kind === 'pair' || thing.kind === 'counter') return { atAuction: false, hasAuctions: false, rounds: 1 }
  const slotFor = isShort && thing.kind === 'perk' ? { slotFor: thing.id } : {}
  return { atAuction, hasAuctions, ...slotFor, rounds: lasts ? ALL : Math.max(1, ...items.map(({ kind, rounds = 1 }) => (kind === 'banner' ? rounds : 1))) }
}

/** Plays from a situation, with these things for one player, and others for the other one. With none of them it is what everything is compared to. */
function playWith({ seed, state: from }: Situation, seat: Seat, things: Thing[], { atAuction, hasAuctions, rounds, slotFor }: Way, care: number, theirs: Thing[] = []): Outcome {
  if (atAuction) {
    const spoils = things.flatMap((thing) => (thing.kind === 'spoil' ? [thing.id] : []))
    const gems = things.flatMap((thing) => (thing.kind === 'gem' ? [thing.worth] : []))
    return playRounds(withGoods(from, seat, { spoils, gems: [...goodsOf(from.players[seat]).gems, ...gems] }), seat, seed, care, rounds)
  }
  let state = plainStart({ seed, state: from })
  if (hasAuctions) state = { ...state, settings: { ...state.settings!, auc: STANDARD.auc } }
  if (slotFor) state = (things.length > 0 ? slotted(state, seat, slotFor) : emptySlot(state, seat, slotFor)?.state) ?? state
  const both: [Seat, Thing[]][] = [[seat, things], [1 - seat, theirs]]
  for (const [who, list] of both) for (const thing of list) {
    if (thing.kind === 'item') state = withItem(state, who, thing.id)
    if (thing.kind === 'pack') state = opened(state, who, thing.id)
    if (thing.kind === 'tarot') state = arranging(withPlayer(state, who, { tarots: [...state.players[who].tarots, newTarot(thing.id)] }), who)
    if (thing.kind === 'perk' && !slotFor) {
      const [perk, next] = newPerk(state, [thing.id], state.round)
      state = arranging(withPlayer(next, who, { spare: [...next.players[who].spare, perk] }), who)
    }
  }
  // Perks and Tarots are put in their places first.
  const isDealt = ({ phase }: WarotState) => phase === 'arming' || phase === 'placing'
  let next = state.players.some(({ todo }) => todo.length > 0) ? playOn(state, seed, 1, isDealt) : dealt(state)
  // One slot is empty to begin with, or is made empty. The spells to try go in there, and into the next ones.
  for (const [who, list] of both) {
    if (who !== seat && list.length === 0) continue
    const slots = [...(next.players[who].slots ?? [null, null, null])]
    const first = Math.max(0, slots.indexOf(null))
    slots[first] = null
    list.filter((thing) => thing.kind === 'spell').forEach(({ id }, i) => {
      const key = `${TESTED}-${who}-${i}`
      next = withTome(next, who, id, key)
      slots[(first + i) % slots.length] = key
    })
    next = withPlayer(next, who, { slots })
  }
  // Which side a Battlefield lies on is part of what is tried. Everything else there is to pick, the bot picks.
  const force: Force = []
  for (const [who, list] of both) {
    if (!list.some(isItem)) continue
    const sides = new Map(list.flatMap((thing) => (thing.kind === 'item' && thing.side ? [[thing.id, thing.side === 'own' ? who : 1 - who] as const] : [])))
    force[who] = ({ item, side }: ItemChoice) => !sides.has(item) || side === sides.get(item)
  }
  return playRounds(next, seat, seed, care, rounds, force)
}

/** Tries all of these things in the i-th situation. */
export function samplesFrom(i: number, things: (Thing | Pair | Counter)[], care: number, isShort = false): Sample[] {
  const ways = things.map((thing) => wayOf(thing, isShort))
  const plain = ways.some(({ atAuction }) => !atAuction) ? situation(i) : null
  const auction = ways.some(({ atAuction }) => atAuction) ? auctionDay(i) : null
  // What everything is compared to is only played once.
  const without = new Map<string, Outcome>()
  return things.flatMap((thing, at): Sample[] => {
    const way = ways[at]
    const start = way.atAuction ? auction : plain
    if (!start) return []
    // Whole games take long, and there what happens later matters more than the best move.
    const careful = way.rounds === ALL ? Math.min(2, care) : care
    const sample: Sample = { name: nameOf(thing), round: way.rounds === ALL ? null : 0, game: 0, used: 0, wonWith: 0, of: 0 }
    for (const seat of [0, 1]) {
      const { tarots } = start.state.players[seat]
      if (partsOf(thing).some((one) => one.kind === 'tarot' && tarots.some(({ id }) => id === one.id))) return []
      const place = way.slotFor && emptySlot(plainStart(start), seat, way.slotFor)
      if (place === null || (way.slotFor && !slotted(plainStart(start), seat, way.slotFor))) continue
      const key = JSON.stringify([seat, { ...way, slotFor: place && [place.tarot, place.slot] }])
      if (!without.has(key)) without.set(key, playWith(start, seat, [], way, careful))
      const before = without.get(key)!
      if (thing.kind === 'counter') {
        // The strong thing against somebody who has the other one, next to nothing against somebody who has it.
        const { against } = thing
        const theirTarots = start.state.players[1 - seat].tarots
        if (against.kind === 'tarot' && theirTarots.some(({ id }) => id === against.id)) return []
        const [alone, only, met] = [playWith(start, seat, [thing.strong], way, careful), playWith(start, seat, [], way, careful, [against]), playWith(start, seat, [thing.strong], way, careful, [against])]
        sample.round! += (met.rounds - only.rounds) / 2
        sample.game += (met.game - only.game) / 2
        sample.extra = (sample.extra ?? 0) + (met.rounds - only.rounds - alone.rounds + before.rounds) / 2
        sample.of += 1
        continue
      }
      const after = playWith(start, seat, partsOf(thing), way, careful)
      if (sample.round !== null) sample.round += (after.rounds - before.rounds) / 2
      sample.game += (after.game - before.game) / 2
      if (thing.kind === 'pair') {
        const [one, two] = thing.parts.map((part) => playWith(start, seat, [part], way, careful))
        sample.extra = (sample.extra ?? 0) + (after.rounds - one.rounds - two.rounds + before.rounds) / 2
      }
      if (partsOf(thing).every((one) => wasUsed(after, seat, one))) {
        sample.used += 1
        sample.wonWith += after.rounds
      }
      sample.of += 1
    }
    if (sample.of === 0) return []
    // Every number is the middle of both players. With only one of them it is that one's.
    return [sample.of === 1 ? { ...sample, round: sample.round === null ? null : 2 * sample.round, game: 2 * sample.game } : sample]
  })
}
function wasUsed({ log }: Outcome, seat: Seat, thing: Thing): boolean {
  if (thing.kind === 'spell') return log.some((entry) => entry.type === 'cast' && entry.seat === seat && entry.spell === thing.id)
  if (thing.kind === 'spoil') return log.some((entry) => entry.type === 'spoil' && entry.seat === seat && entry.spoil === thing.id)
  if (thing.kind === 'item') return log.some((entry) => entry.type === 'item' && entry.seat === seat && entry.item === thing.id)
  return true
}
