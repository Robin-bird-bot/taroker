import type { WarItemText } from '../../data'
import { isJoker, type Rank } from '../../engine/cards'
import { random, randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { isFrozen, isHidden, isOpen, isWinded, mark, reveal, type Effect, type Held } from './cards'
import { canBurn, doom, grow, ignite } from './fights'
import { itemText, pickOne } from './goods'
import type { Changed } from './log'
import { numbers } from './numbers'
import { freeze, mixInSmoke, movable, swapIn, type Target } from './spells'
import { eachInPlay, filled, note, withLane, withPlayer, type WarotState } from './state'

/*
 * What a Battlefield does to the cards on it. Most of them do something at the start of every turn but the first. The
 * ones that only change numbers are in itemNumbers.ts. How often and how much is read from src/data/warot-war-items.json.
 */

/** A card the weather did something to, and by how much its numbers went up or down. */
export interface Struck extends Target {
  attack: number
  defense: number
}
interface Weathered {
  state: WarotState
  struck?: Struck[]
  changed?: Changed[]
}
interface Weather {
  /** It also happens before the first turn. */
  beforeTheFirst?: true
  turn: (state: WarotState, seats: Seat[], field: WarItemText) => Weathered
}

const heldAt = (state: WarotState, { seat, lane }: Target) => state.players[seat].lanes[lane]!
const defenseOf = (state: WarotState, target: Target) => numbers(state.players, target.seat, heldAt(state, target), target.lane)?.defense ?? 0
const roll = (state: WarotState): [number, WarotState] => {
  const [luck, seed] = random(state.seed)
  return [luck, { ...state, seed }]
}

/**
 * Changes cards one after another. Weather never kills the last card a side has: that one keeps a defense of 1, and what
 * it would have lost beyond that is left out.
 */
function weather(state: WarotState, targets: Target[], item: string, how: (held: Held, target: Target) => { from: Held; attack: number; defense: number } | null): { state: WarotState; struck: Struck[] } {
  const struck: Struck[] = []
  let next = state
  for (const target of targets) {
    const { seat, lane } = target
    const asked = how(heldAt(next, target), target)
    if (!asked) continue
    next = withLane(next, seat, lane, asked.from)
    const now = defenseOf(next, target)
    const isLast = filled(next.players[seat]).every((at) => at === lane || (struck.some((hit) => hit.seat === seat && hit.lane === at) && defenseOf(next, { seat, lane: at }) <= 0))
    const defense = isLast ? Math.max(asked.defense, Math.min(0, 1 - now)) : asked.defense
    const effect: Effect = { item, attack: asked.attack, defense }
    next = withLane(next, seat, lane, grow(asked.from, effect))
    struck.push({ seat, lane, attack: asked.attack, defense })
  }
  return { state: next, struck }
}
const all = (state: WarotState, seats: Seat[], able: (held: Held) => boolean) =>
  seats.flatMap((seat) => filled(state.players[seat]).map((lane): Target => ({ seat, lane }))).filter((target) => able(heldAt(state, target)))
const isPlain = ({ card }: Held) => !isJoker(card) && card.rank !== 'A'

const WEATHER: Record<string, Weather> = {
  holy: {
    // A card that is open already gets nothing, so each of them gets it once. Nothing opens a Hidden one.
    turn(state, seats, { id, chance = 0, defense = 0 }) {
      const struck: Struck[] = []
      let next = state
      for (const target of all(next, seats, (held) => !isOpen(held) && !isHidden(held))) {
        let luck: number
        ;[luck, next] = roll(next)
        if (luck >= chance) continue
        const held = reveal(heldAt(next, target))
        // Smoke can close it again. What it got it keeps, and there is no more.
        const gets = !isJoker(held.card) && !held.marks?.effects?.some(({ item }) => item === id)
        next = withLane(next, target.seat, target.lane, gets ? grow(held, { item: id, attack: 0, defense }) : held)
        struck.push({ ...target, attack: 0, defense: gets ? defense : 0 })
      }
      return { state: next, struck }
    },
  },
  storm: {
    turn(state, seats, { id, chance = 0, attack = 0, defense = 0 }) {
      let [luck, next] = roll(state)
      if (luck >= chance) return { state: next }
      const hit: Target[] = []
      for (const seat of seats) {
        const able = all(next, [seat], isPlain)
        if (able.length === 0) continue
        const [target, seed] = pickOne(able, next.seed)
        next = { ...next, seed }
        hit.push(target)
      }
      return weather(next, hit, id, (from) => ({ from, attack, defense }))
    },
  },
  fiery: {
    // First the cards that burn already, on either side. Then others catch fire, but only where the field is.
    turn(state, seats, { id, chance = 0, attack = 0, defense = 0 }) {
      const burnt = weather(state, all(state, [0, 1], ({ marks }) => marks?.burning === true), id, (from) => ({ from, attack, defense }))
      let next = burnt.state
      const lit: Struck[] = []
      for (const target of all(next, seats, canBurn)) {
        let luck: number
        ;[luck, next] = roll(next)
        if (luck >= chance) continue
        next = withLane(next, target.seat, target.lane, ignite(heldAt(next, target)))
        lit.push({ ...target, attack: 0, defense: 0 })
      }
      return { state: next, struck: [...burnt.struck, ...lit] }
    },
  },
  icy: {
    turn(state, seats, { chance = 0, turns = 0 }) {
      const struck: Struck[] = []
      let next = state
      for (const seat of seats) {
        const free = all(next, [seat], (held) => !isFrozen(held))
        let cold: Target[] = []
        for (const target of free) {
          let luck: number
          ;[luck, next] = roll(next)
          if (luck < chance) cold.push(target)
        }
        // Never all of a side: one of them gets away.
        if (cold.length > 0 && cold.length === free.length) {
          const [lucky, seed] = randomBelow(cold.length, next.seed)
          next = { ...next, seed }
          cold = cold.toSpliced(lucky, 1)
        }
        for (const target of cold) {
          next = withLane(next, seat, target.lane, freeze(heldAt(next, target), turns))
          struck.push({ ...target, attack: 0, defense: 0 })
        }
      }
      return { state: next, struck }
    },
  },
  void: {
    beforeTheFirst: true,
    turn(state, seats, { id, most = 0 }) {
      const targets = all(state, seats, ({ card }) => !isJoker(card))
      let next = state
      const bonus = targets.map(() => {
        const [amount, seed] = randomBelow(2 * most + 1, next.seed)
        next = { ...next, seed }
        return amount - most
      })
      // A new one takes the place of the old one.
      const without = (held: Held) => mark(held, { effects: held.marks?.effects?.filter(({ item }) => item !== id) })
      const count = (target: Target) => bonus[targets.findIndex(({ seat, lane }) => seat === target.seat && lane === target.lane)]
      return weather(next, targets, id, (held, target) => ({ from: without(held), attack: count(target), defense: count(target) }))
    },
  },
  windy: {
    turn(state, seats, { chance = 0 }) {
      const struck: Struck[] = []
      const changed: Changed[] = []
      let next = state
      for (const seat of seats) {
        let luck: number
        ;[luck, next] = roll(next)
        const cards = next.players[seat].hand.filter((held) => !isWinded(held))
        const lanes = filled(next.players[seat])
        if (luck >= chance || cards.length === 0 || lanes.length === 0) continue
        const [lane, one] = pickOne(lanes, next.seed)
        const [{ key }, seed] = pickOne(cards, one)
        const swapped = swapIn({ ...next, seed }, { seat, lane }, key)
        next = swapped.state
        changed.push(swapped.changed)
        struck.push({ seat, lane, attack: 0, defense: 0 })
      }
      return { state: next, struck, changed }
    },
  },
}

/** The Battlefield of this round, if somebody played one, and the sides it lies over. */
export function groundOf({ players }: Pick<WarotState, 'players'>): { id: string; seats: Seat[] } | null {
  const seats = players.flatMap(({ ground }, seat) => (ground ? [seat] : []))
  return seats.length > 0 ? { id: players[seats[0]].ground!, seats } : null
}

/** The start of a turn: the Battlefield does what it does, and whoever it left without defense dies. */
export function weatherTurn(state: WarotState, isFirst: boolean): WarotState {
  const ground = groundOf(state)
  const effect = ground && WEATHER[ground.id]
  if (!effect || (isFirst && !effect.beforeTheFirst)) return state
  const { state: next, struck = [], changed = [] } = effect.turn(state, ground.seats, itemText(ground.id))
  if (struck.length === 0 && changed.length === 0) return next
  const told = note(next, { type: 'weather', item: ground.id, struck, ...(changed.length > 0 && { changed }) })
  const dead = struck.filter((target) => target.defense < 0 && defenseOf(told, target) <= 0)
  return dead.length > 0 ? doom(told, dead.map(({ seat, lane }) => ({ seat, lane, color: 'white' })), { by: 'weather', item: ground.id }) : told
}

/** The end of a turn: smoke mixes the cards it hangs over, on a Smoky field after every turn. */
export function smokeTurn(state: WarotState, seat: Seat): WarotState {
  let next = state
  if (next.players[seat].smoke) next = withPlayer(mixInSmoke(next, seat, 'smokescreen', movable(next, seat)), seat, { smoke: undefined })
  const ground = groundOf(next)
  if (ground?.id !== 'smoky') return next
  return ground.seats.reduce((now, whose) => mixInSmoke(now, whose, 'smoky', filled(now.players[whose])), next)
}

/** The ranks an orb shows everywhere, in the hands too. */
export const litRanks = ({ players }: WarotState): Rank[] => players.flatMap(({ plans = [] }) => plans.flatMap(({ id, rank }) => (id === 'revelation' && rank ? [rank] : [])))
/** What keeps cards open for both: an orb for one rank, which also opens them in the hand. */
export function lit(state: WarotState): WarotState {
  const ranks = litRanks(state)
  if (ranks.length === 0) return state
  const isLit = (held: Held) => held.marks?.revealed !== true && !isJoker(held.card) && ranks.includes(held.card.rank)
  let next = state
  for (const seat of [0, 1]) {
    const { hand } = next.players[seat]
    if (hand.some(isLit)) next = withPlayer(next, seat, { hand: hand.map((held) => (isLit(held) ? reveal(held) : held)) })
    if (next.players[seat].lanes.some((held) => held && isLit(held))) next = eachInPlay(next, seat, (held) => (isLit(held) ? reveal(held) : held))
  }
  return next
}
