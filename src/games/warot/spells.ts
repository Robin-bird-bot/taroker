import type { SpellText } from '../../data'
import { isJoker, RANKS, type PlayingCard, type Rank } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { random, shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { addEffect, backToHand, giveShield, isFrozen, isOpen, isWinded, itself, mark, type Effect, type Held } from './cards'
import { arrive } from './entering'
import { doom, thaw } from './fights'
import { goodsOf, pickOne, spellText, withGoods } from './goods'
import type { Changed } from './log'
import { manaHeld, NO_MANA } from './mana'
import { numbers, perkWith } from './numbers'
import { settingsOf } from './settings'
import { filled, first, forTurns, hasTarot, note, other, withHeld, withLane, withPlayer, type Lane, type Mana, type Player, type Tome, type WarotState } from './state'
import { drawsOf } from './tarots'

/*
 * Spells. What a spell does to one card, such as damage, a shield or less attack, is read from its numbers in
 * src/data/warot-spells.json, and a new one of that kind needs nothing else. The others have an entry in SPELLS.
 *
 * Nobody learns from a spell they may not aim what a face-down card is. So what somebody cannot know does not stop them
 * from trying, and a spell at a card it can do nothing to is used up.
 */

/** A card in play, or an empty lane. */
export interface Target {
  seat: Seat
  lane: Lane
}
/** What a spell is used on: cards in play, cards of its caster's own, and for some how much mana. */
export interface CastAt {
  at?: Target[]
  cards?: string[]
  mana?: Mana
}
interface Casting {
  seat: Seat
  spell: SpellText
  at: Target[]
  cards: string[]
  mana: Mana
}
/** What came of it, next to the new state. */
interface Result {
  state: WarotState
  /** The cards it hit, in order. The same one can be there more than once. */
  hits?: Target[]
  shrugged?: Target[]
  changed?: Changed[]
}
interface SpellEffect {
  /** Everything it can be aimed at. One empty list means that it needs no aim, and none at all that it cannot be used now. */
  aims: (state: WarotState, seat: Seat, spell: SpellText) => Target[][]
  /** Cards of the caster that go with an aim: one of these. */
  cards?: (state: WarotState, seat: Seat, at: Target[]) => string[]
  /** Any number of those cards, and not only one. */
  anyNumber?: true
  cast: (state: WarotState, casting: Casting) => Result
}

const heldAt = (state: WarotState, { seat, lane }: Target): Held | null => state.players[seat].lanes[lane] ?? null
const isSame = (a: Target, b: Target) => a.seat === b.seat && a.lane === b.lane
const isImmune = (state: WarotState, target: Target) => {
  const held = heldAt(state, target)
  return held !== null && perkWith(state.players[target.seat], held, 'immune') !== null
}
/** Whether somebody can tell what a card is. */
const knows = (state: WarotState, seat: Seat, target: Target) => target.seat === seat || isOpen(heldAt(state, target)!)
const jokerIn = (held: Held) => isJoker(held.card)
/** The cards in the hand that can be played. */
const freeCards = ({ hand }: Player) => hand.filter((held) => !isWinded(held))

/** The cards of a side that somebody can aim a spell at. `not` are those it does nothing to, as far as they can know. */
function cardsOf(state: WarotState, seat: Seat, whose: 'rival' | 'own' | 'any', not: (held: Held) => boolean = () => false): Target[] {
  const seats = whose === 'rival' ? [other(seat)] : whose === 'own' ? [seat] : [other(seat), seat]
  return seats
    .flatMap((each) => filled(state.players[each]).map((lane): Target => ({ seat: each, lane })))
    .filter((target) => !knows(state, seat, target) || (!isImmune(state, target) && !not(heldAt(state, target)!)))
}
const single = (targets: Target[]) => targets.map((target) => [target])
/** Two different cards, in this order. Only one if there is no other. */
const pairs = (targets: Target[]) => (targets.length === 1 ? single(targets) : targets.flatMap((one) => targets.filter((two) => two !== one).map((two) => [one, two])))
/** It needs no aim, but has to do something. */
const ifAny = (isAny: boolean): Target[][] => (isAny ? [[]] : [])

const change = (state: WarotState, { seat, lane }: Target, how: (held: Held) => Held) => withLane(state, seat, lane, how(heldAt(state, { seat, lane })!))
/** Does something to each of these cards. Those with Shrug Off only shake. */
function each(state: WarotState, targets: Target[], how: (state: WarotState, target: Target) => WarotState): Result {
  let next = state
  for (const target of targets) if (!isImmune(state, target)) next = how(next, target)
  return { state: next, hits: targets.filter((target) => !isImmune(state, target)), shrugged: targets.filter((target) => isImmune(state, target)) }
}

/** Damage. Ice takes all of it, a shield as much as it stops, and the rest stays on the card for the round. */
export function hurt(state: WarotState, target: Target, amount: number): WarotState {
  const held = heldAt(state, target)
  if (!held || amount <= 0) return state
  if (isFrozen(held)) return change(state, target, thaw)
  const shield = held.marks?.shield ?? 0
  const left = Math.max(0, amount - shield)
  return change(state, target, () => {
    const now = shield === 0 ? held : mark(held, shield > amount ? { shield: shield - amount } : { shield: undefined, shieldFrom: undefined })
    return left === 0 ? now : mark(now, { wounds: (now.marks?.wounds ?? 0) + left })
  })
}
/** Damage has left it with no defense. A Joker dies of any. */
export function isDying(state: WarotState, target: Target): boolean {
  const held = heldAt(state, target)
  if (!held?.marks?.wounds) return false
  return isJoker(held.card) || numbers(state.players, target.seat, held, target.lane)!.defense <= 0
}

/** What a spell changes about the numbers of a card, for some turns of its owner or for the round. */
const effectOf = (state: WarotState, owner: Seat, { id, attack, strength = 0, turns }: SpellText): Effect => ({
  spell: id, attack: attack ?? strength, defense: strength, ...(turns !== undefined && { turns: forTurns(state, owner, turns) }),
})

/** Any rank, or any but the one it has. */
function otherRank(state: WarotState, card: Exclude<PlayingCard, { joker: 1 | 2 }>): [PlayingCard, WarotState] {
  const [rank, seed] = pickOne<Rank>(RANKS.filter((one) => one !== card.rank), state.seed)
  return [{ suit: card.suit, rank }, { ...state, seed }]
}
/** It is another card for the round. */
const into = (held: Held, card: PlayingCard): Held => ({ ...mark(held, { was: held.marks?.was ?? held.card, copyFor: undefined }), card })
const opened = (held: Held): Held => mark(held, { hidden: undefined, grass: undefined, revealed: true })
const told = ({ seat, lane }: Target, from: Held | null, to: Held): Changed => ({
  seat, lane, from: from?.card ?? null, to: to.card, ...(from && isOpen(from) && { fromOpen: true }), ...(isOpen(to) && { toOpen: true }),
})

/** Takes a card out of its lane and puts one from the hand of the same player there. The wind leaves it unable to be played for a while. */
export function swapIn(state: WarotState, target: Target, key: string, winded?: number): { state: WarotState; changed: Changed } {
  const { seat, lane } = target
  const { hand } = state.players[seat]
  const out = heldAt(state, target)!
  const coming = hand.find((held) => held.key === key)!
  const back = winded ? mark(backToHand(out), { winded: forTurns(state, seat, winded) }) : backToHand(out)
  const next = withLane(withPlayer(state, seat, { hand: [...hand.filter((held) => held !== coming), back] }), seat, lane, coming)
  return { state: arrive(next, seat, lane), changed: told(target, out, coming) }
}
/** The same with a card by chance. */
function swapRandom(state: WarotState, target: Target, winded?: number) {
  const [{ key }, seed] = pickOne(freeCards(state.players[target.seat]), state.seed)
  return swapIn({ ...state, seed }, target, key, winded)
}
const hasFree = (state: WarotState, seat: Seat) => freeCards(state.players[seat]).length > 0

/** Spells that only do what their numbers say: to a card, to two, or to all of the other side. */
const plainSpell: SpellEffect = {
  aims(state, seat, { aim, damage }) {
    const whose = aim.startsWith('own') ? 'own' : aim.startsWith('any') ? 'any' : 'rival'
    // Only damage does something to a Joker.
    const targets = cardsOf(state, seat, whose, damage ? undefined : jokerIn)
    if (aim.startsWith('none')) return ifAny(filled(state.players[other(seat)]).length > 0)
    return aim.includes('second') ? pairs(targets) : single(targets)
  },
  cast(state, { seat, spell, at }) {
    const targets = at.length > 0 ? at : filled(state.players[other(seat)]).map((lane) => ({ seat: other(seat), lane }))
    return each(state, targets, (now, target) => {
      let next = now
      if (spell.attack || spell.strength) next = change(next, target, (held) => addEffect(held, effectOf(next, target.seat, spell)))
      if (spell.shield) next = change(next, target, (held) => giveShield(held, spell.shield!))
      return spell.damage ? hurt(next, target, spell.damage) : next
    })
  },
}

export const SPELLS: Record<string, SpellEffect> = {
  summon: {
    aims: (state, seat) => ifAny(state.players[seat].deck.length > 0),
    cast(state, { seat }) {
      const player = state.players[seat]
      const drawn = player.deck.slice(0, drawsOf(player))
      const next = withPlayer(state, seat, { hand: [...player.hand, ...drawn], deck: player.deck.slice(drawn.length) })
      return { state: next, changed: drawn.map(({ card }) => ({ seat, lane: null, from: null, to: card })) }
    },
  },
  teleport: {
    aims: (state, seat) => single(cardsOf(state, seat, 'any').filter((target) => hasFree(state, target.seat))),
    cards: (state, seat, [target]) => (target?.seat === seat ? freeCards(state.players[seat]).map(({ key }) => key) : []),
    cast(state, { at: [target], cards: [key] }) {
      if (isImmune(state, target)) return { state, shrugged: [target] }
      const { state: next, changed } = key ? swapIn(state, target, key) : swapRandom(state, target)
      return { state: next, hits: [target], changed: [changed] }
    },
  },
  ambush: {
    aims: (state, seat) => (hasFree(state, seat) ? state.players[seat].lanes.flatMap((held, lane) => (held ? [] : [[{ seat, lane }]])) : []),
    cards: (state, seat) => freeCards(state.players[seat]).map(({ key }) => key),
    cast(state, { seat, at: [{ lane }], cards: [key] }) {
      const { hand } = state.players[seat]
      const held = hand.find((one) => one.key === key)!
      const next = withLane(withPlayer(state, seat, { hand: hand.filter((one) => one !== held) }), seat, lane, held)
      return { state: arrive(next, seat, lane), hits: [{ seat, lane }], changed: [told({ seat, lane }, null, held)] }
    },
  },
  enrage: {
    aims: (state, seat) => single(cardsOf(state, seat, 'any', jokerIn)),
    cast: (state, { spell, at }) => each(state, at, (now, target) => change(now, target, (held) => addEffect(held, { ...effectOf(now, target.seat, spell), forces: true }))),
  },
  smokescreen: {
    aims: (state, seat) => ifAny(!state.players[seat].smoke && movable(state, seat).length > 1),
    cast: (state, { seat }) => ({ state: withPlayer(state, seat, { smoke: true }) }),
  },
  iceblock: {
    aims: (state, seat) => single(cardsOf(state, seat, 'rival').filter((target) => !isFrozen(heldAt(state, target)!))),
    cast: (state, { spell, at }) => each(state, at, (now, target) => change(now, target, (held) => freeze(held, spell.turns!))),
  },
  icetrap: {
    aims: (state, seat) => single(cardsOf(state, seat, 'rival', jokerIn)),
    // Both cards in the lane. A card of one's own that is immune is passed by.
    cast(state, { seat, spell, at: [target] }) {
      const mine = { seat, lane: target.lane }
      const both = heldAt(state, mine) && !isImmune(state, mine) ? [target, mine] : [target]
      return each(state, both, (now, one) => change(now, one, (held) => addEffect(held, effectOf(now, one.seat, spell))))
    },
  },
  charge: {
    aims: (state, seat) => ifAny(chargeable(state, seat).length > 0),
    cast(state, { seat, spell }) {
      const able = chargeable(state, seat)
      return { state: withPlayer(state, seat, { hand: state.players[seat].hand.map((held) => (able.includes(held) ? addEffect(held, { ...effectOf(state, seat, spell), turns: spell.turns }) : held)) }) }
    },
  },
  thunderstorm: {
    aims: (state, seat) => ifAny(filled(state.players[other(seat)]).length > 0),
    cast(state, { seat, spell }) {
      const all = filled(state.players[other(seat)]).map((lane): Target => ({ seat: other(seat), lane }))
      const hits: Target[] = []
      let next = state
      // Whoever was hit can be hit again, until nobody is.
      for (let now = all.filter((target) => !isImmune(state, target)); now.length > 0; ) {
        const struck: Target[] = []
        for (const target of now) {
          const [luck, seed] = random(next.seed)
          next = { ...next, seed }
          if (luck >= spell.chance! || hits.length >= spell.mostHits!) continue
          hits.push(target)
          struck.push(target)
          next = hurt(next, target, spell.damage!)
        }
        now = struck
      }
      return { state: next, hits, shrugged: all.filter((target) => isImmune(state, target)) }
    },
  },
  gale: {
    aims: (state, seat) => single(hasFree(state, other(seat)) ? cardsOf(state, seat, 'rival') : []),
    cast(state, { spell, at: [target] }) {
      if (isImmune(state, target)) return { state, shrugged: [target] }
      const { state: next, changed } = swapRandom(state, target, spell.turns)
      return { state: next, hits: [target], changed: [changed] }
    },
  },
  windbolt: {
    aims: (state, seat) => single(cardsOf(state, seat, 'rival')),
    cast(state, { spell, at: [target] }) {
      if (isImmune(state, target)) return { state, shrugged: [target] }
      const { seat, lane } = target
      const back = mark(backToHand(heldAt(state, target)!), { winded: forTurns(state, seat, spell.turns!) })
      const next = withPlayer(withLane(state, seat, lane, null), seat, { hand: [...state.players[seat].hand, back] })
      return { state: filled(next.players[seat]).length > 0 ? next : first(next, { do: 'refill', seat, lane }), hits: [target] }
    },
  },
  windstorm: {
    aims: (state, seat) => ifAny(hasFree(state, other(seat)) && filled(state.players[other(seat)]).length > 0),
    cast(state, { seat, spell }) {
      const all = filled(state.players[other(seat)]).map((lane): Target => ({ seat: other(seat), lane }))
      const [able, seed] = shuffle(all.filter((target) => !isImmune(state, target)), state.seed)
      // With fewer cards in the hand than in play, some stay where they are.
      const moved = able.slice(0, freeCards(state.players[other(seat)]).length).sort((a, b) => a.lane - b.lane)
      const changed: Changed[] = []
      let next: WarotState = { ...state, seed }
      for (const target of moved) {
        const swapped = swapRandom(next, target, spell.turns)
        next = swapped.state
        changed.push(swapped.changed)
      }
      return { state: next, hits: moved, changed, shrugged: all.filter((target) => isImmune(state, target)) }
    },
  },
  polymorph: {
    // It finds a card by itself, or for its other cost hits the one that is picked.
    aims: (state, seat, { pickFor }) => {
      const targets = cardsOf(state, seat, 'rival', isTwoOrJoker)
      return targets.length === 0 ? [] : [[], ...(canPayFor(state.players[seat].mana, pickFor!) ? single(targets) : [])]
    },
    cast(state, { seat, at: [aimed] }) {
      let next = state
      let target = aimed
      if (!target) {
        const targets = cardsOf(state, seat, 'rival', isTwoOrJoker)
        const fitting = targets.filter((one) => !isTwoOrJoker(heldAt(state, one)!))
        const [pick, seed] = pickOne(fitting.length > 0 ? fitting : targets, state.seed)
        ;[target, next] = [pick, { ...state, seed }]
      }
      const held = heldAt(next, target)!
      if (isImmune(next, target)) return { state: next, shrugged: [target] }
      if (isJoker(held.card)) return { state: next, hits: [target] }
      const two = opened(mark(into(held, { suit: held.card.suit, rank: '2' }), { wounds: undefined }))
      return { state: change(next, target, () => two), hits: [target], changed: [told(target, held, two)] }
    },
  },
  manabolt: {
    aims: (state, seat) => single(manaHeld(state.players[seat].mana) > 0 ? cardsOf(state, seat, 'rival') : []),
    cast: (state, { spell, at, mana }) => each(state, at, (now, target) => hurt(now, target, powerOf(spell, mana))),
  },
  manaburn: {
    aims: (state, seat) => single(manaHeld(state.players[other(seat)].mana) > 0 ? cardsOf(state, seat, 'rival') : []),
    cast: (state, { seat, spell, at }) => each(state, at, (now, target) => hurt(now, target, spell.damage! * manaHeld(state.players[other(seat)].mana))),
  },
  holylight: {
    aims: (state, seat) => single(cardsOf(state, seat, 'any', jokerIn)),
    cast: (state, { at }) => each(state, at, (now, target) => change(now, target, cleansed)),
  },
  holybolt: {
    aims: (state, seat) => single(cardsOf(state, seat, 'rival').filter((target) => !isOpen(heldAt(state, target)!))),
    cast(state, { at: [target] }) {
      if (isImmune(state, target)) return { state, shrugged: [target] }
      const held = heldAt(state, target)!
      // A card the Moon has hidden stays hidden.
      const now = held.marks?.hidden ? held : mark(held, { revealed: true })
      return { state: change(state, target, () => now), hits: [target], ...(now !== held && { changed: [told(target, null, now)] }) }
    },
  },
  chaosbolt: {
    aims: (state, seat) => single(cardsOf(state, seat, 'rival', jokerIn)),
    cast(state, { at: [target] }) {
      if (isImmune(state, target)) return { state, shrugged: [target] }
      const held = heldAt(state, target)!
      if (isJoker(held.card)) return { state, hits: [target] }
      const [card, next] = otherRank(state, held.card)
      const now = opened(into(held, card))
      return { state: change(next, target, () => now), hits: [target], changed: [told(target, held, now)] }
    },
  },
  mindcontrol: {
    aims(state, seat) {
      const able = cardsOf(state, seat, 'rival').filter((target) => !isFrozen(heldAt(state, target)!))
      const all = filled(state.players[other(seat)]).map((lane): Target => ({ seat: other(seat), lane }))
      // A card that cannot be made to attack can still be attacked.
      return able.flatMap((one) => all.filter((two) => !isSame(one, two)).map((two) => [one, two]))
    },
    cast(state, { at: [one, two] }) {
      if (isImmune(state, one)) return { state, shrugged: [one] }
      return { state: first(state, { do: 'controlled', seat: one.seat, lane: one.lane, target: two.lane }), hits: [one, two] }
    },
  },
  warp: {
    aims: (state, seat) => ifAny(warpable(state, seat).length > 0),
    cards: (state, seat) => warpable(state, seat).map(({ key }) => key),
    anyNumber: true,
    cast(state, { seat, cards }) {
      const changed: Changed[] = []
      let next = state
      for (const key of cards) {
        const { lanes, hand } = next.players[seat]
        const held = [...lanes, ...hand].find((one) => one?.key === key)!
        if (isJoker(held.card)) continue
        let card: PlayingCard
        ;[card, next] = otherRank(next, held.card)
        const now = into(held, card)
        const lane = lanes.indexOf(held)
        next = withHeld(next, seat, key, () => now)
        changed.push({ ...told({ seat, lane }, held, now), lane: lane < 0 ? null : lane })
      }
      return { state: next, changed }
    },
  },
}
const effectFor = (id: string) => SPELLS[id] ?? plainSpell

const isTwoOrJoker = ({ card }: Held) => isJoker(card) || card.rank === '2'
const isShrugging = (player: Player, held: Held) => perkWith(player, held, 'immune') !== null
const chargeable = (state: WarotState, seat: Seat) => state.players[seat].hand.filter((held) => !jokerIn(held) && !isShrugging(state.players[seat], held))
const warpable = (state: WarotState, seat: Seat) => {
  const { lanes, hand } = state.players[seat]
  return [...lanes.filter((held) => held !== null), ...hand].filter((held) => !jokerIn(held) && !isShrugging(state.players[seat], held))
}
/** The lanes whose cards smoke can move. It goes around a card with Shrug Off. */
export const movable = (state: WarotState, seat: Seat) => filled(state.players[seat]).filter((lane) => !isImmune(state, { seat, lane }))
/** Ice puts out a fire. */
export const freeze = (held: Held, turns: number): Held => mark(held, { frozen: turns, burning: undefined })
/** Nothing that was added to it is left, good or bad, and its perks do nothing. */
const cleansed = (held: Held): Held => {
  const { glowing, hidden, grass, deaths } = held.marks ?? {}
  return mark(itself(held), { glowing, hidden, grass, deaths, noPerks: true })
}
/** What a Manabolt does for so much mana. */
export const powerOf = ({ damage = 0, whiteCounts = 1 }: SpellText, { red, blue, white }: Mana) => damage * (red + blue + white * whiteCounts)

// ---------- Mana ----------

const count = (cost: string, letter: string) => cost.split(letter).length - 1
/**
 * What is left after paying, or null if it cannot be paid. `r` and `b` can be paid with white when the colour runs out,
 * `w` only with white, and `a` with anything, coloured ones first.
 */
export function payFor(mana: Mana, cost: string): Mana | null {
  const left = { ...mana, white: mana.white - count(cost, 'w') }
  for (const [color, letter] of [['red', 'r'], ['blue', 'b']] as const) {
    const needed = count(cost, letter)
    const colored = Math.min(left[color], needed)
    left[color] -= colored
    left.white -= needed - colored
  }
  for (let i = count(cost, 'a'); i > 0; i--) {
    const color = left.red >= left.blue && left.red > 0 ? 'red' : left.blue > 0 ? 'blue' : 'white'
    left[color]--
  }
  return left.white < 0 ? null : left
}
const canPayFor = (mana: Mana, cost: string) => payFor(mana, cost) !== null
const isAnyAmount = ({ cost }: SpellText) => cost === 'x'
const minus = (mana: Mana, paid: Mana): Mana => ({ red: mana.red - paid.red, blue: mana.blue - paid.blue, white: mana.white - paid.white })
/** Every amount somebody can spend when it is up to them. Of the two colours the one they have more of goes first. */
function amounts(mana: Mana): Mana[] {
  const list: Mana[] = []
  for (let colored = 0; colored <= mana.red + mana.blue; colored++) {
    const left = payFor({ ...mana, white: 0 }, 'a'.repeat(colored))!
    for (let white = 0; white <= mana.white; white++) if (colored + white > 0) list.push({ ...minus({ ...mana, white: 0 }, left), white })
  }
  return list
}

// ---------- Tomes ----------

/** How many times a tome can still be used. */
export const chargesOf = (player: Player, { spent }: Tome) => (!spent && hasTarot(player, 'hierophant') ? 2 : 1)
/** The tome in one of the slots that were dealt. */
const tomeIn = (player: Player, key: string) => (player.slots?.includes(key) ? goodsOf(player).tomes.find((tome) => tome.key === key) : undefined)
/** With the Hierophant it stays in its slot the first time. Otherwise it is gone for good, and its empty slot with it. */
function useUp(state: WarotState, seat: Seat, tome: Tome): WarotState {
  const player = state.players[seat]
  const { tomes } = goodsOf(player)
  if (chargesOf(player, tome) > 1) return withGoods(state, seat, { tomes: tomes.map((one) => (one === tome ? { ...tome, spent: true } : one)) })
  return withGoods(withPlayer(state, seat, { slots: player.slots!.map((key) => (key === tome.key ? null : key)) }), seat, { tomes: tomes.filter((one) => one !== tome) })
}

/** Why a tome cannot be used right now, or null when it can. */
export function castProblem(state: WarotState, seat: Seat, key: string): string | null {
  const player = state.players[seat]
  const tome = tomeIn(player, key)
  if (!tome || !settingsOf(state).spell) return 'You do not have that spell now.'
  if (player.used.includes('spell')) return 'You can use one spell a turn.'
  const spell = spellText(tome.id)
  if (!isAnyAmount(spell) && !canPayFor(player.mana, spell.cost)) {
    if (!spell.pickFor || !canPayFor(player.mana, spell.pickFor)) return 'You need more mana.'
  }
  return effectFor(spell.id).aims(state, seat, spell).length === 0 ? (isAnyAmount(spell) && manaHeld(player.mana) === 0 ? 'You need more mana.' : 'There is nothing to use it on.') : null
}
const costFor = (spell: SpellText, at: Target[]) => (spell.pickFor && at.length > 0 ? spell.pickFor : spell.cost)

/**
 * Every way to use a tome now, for the table and the computer players. When any number of cards can be picked there is only
 * each one alone and all of them: with `cast` any others can be picked as well.
 */
export function castsOf(state: WarotState, seat: Seat, key: string): CastAt[] {
  if (castProblem(state, seat, key)) return []
  const player = state.players[seat]
  const spell = spellText(tomeIn(player, key)!.id)
  const { aims, cards, anyNumber } = effectFor(spell.id)
  return aims(state, seat, spell)
    .filter((at) => isAnyAmount(spell) || canPayFor(player.mana, costFor(spell, at)))
    .flatMap((at): CastAt[] => {
      const aimed: CastAt = at.length > 0 ? { at } : {}
      if (isAnyAmount(spell)) return amounts(player.mana).map((mana) => ({ ...aimed, mana }))
      const able = cards?.(state, seat, at) ?? []
      if (able.length === 0) return [aimed]
      return [...(anyNumber && able.length > 1 ? [{ ...aimed, cards: able }] : []), ...able.map((one) => ({ ...aimed, cards: [one] }))]
    })
}

/** Any number of cards can be picked for it, not just one. */
export const takesMany = (id: string) => effectFor(id).anyNumber === true

/** Uses a spell. It takes no turn. */
export function cast(state: WarotState, seat: Seat, key: string, { at = [], cards = [], mana }: CastAt): Outcome<WarotState> {
  const problem = castProblem(state, seat, key)
  if (problem) return refused(problem)
  const player = state.players[seat]
  const tome = tomeIn(player, key)!
  const spell = spellText(tome.id)
  const effect = effectFor(spell.id)
  if (!effect.aims(state, seat, spell).some((aim) => aim.length === at.length && aim.every((target, i) => isSame(target, at[i])))) return refused('It cannot be used on that.')
  const able = effect.cards?.(state, seat, at) ?? []
  const fits = able.length === 0 ? cards.length === 0 : effect.anyNumber ? cards.length > 0 : cards.length === 1
  if (!fits || new Set(cards).size !== cards.length || !cards.every((card) => able.includes(card))) return refused('Pick one of your cards for it.')

  const spent = isAnyAmount(spell) ? (mana ?? NO_MANA) : null
  if (spent && !(manaHeld(spent) > 0 && Object.entries(spent).every(([color, amount]) => Number.isInteger(amount) && amount >= 0 && amount <= player.mana[color as keyof Mana]))) return refused('You do not have that much mana.')
  const left = spent ? minus(player.mana, spent) : payFor(player.mana, costFor(spell, at))
  if (!left) return refused('You need more mana.')

  // It is felt by every Spellsword, on both sides.
  const used = withPlayer(useUp(state, seat, tome), seat, { mana: left, used: [...player.used, 'spell'] })
  const paid = { ...used, players: used.players.map((one) => ({ ...one, sparks: true as const })) }
  const { state: done, hits = [], shrugged = [], changed = [] } = effect.cast(paid, { seat, spell, at, cards, mana: spent ?? NO_MANA })
  const next = note(done, {
    type: 'cast', seat, spell: spell.id, mana: minus(player.mana, left), at, hits,
    ...(shrugged.length > 0 && { shrugged }), ...(changed.length > 0 && { changed }), ...(goodsOf(done.players[seat]).tomes.some((one) => one.key === key) && { stays: true }),
  })
  // Whoever was hit and has nothing left dies now, all of them together.
  const dead = filledTargets(next).filter((target) => hits.some((hit) => isSame(hit, target)) && isDying(next, target))
  const after = dead.length > 0 ? doom(next, dead.map((target) => ({ ...target, color: 'white' })), { by: 'spell', seat, spell: spell.id }) : next
  return allowed({ ...after, tasks: [...after.tasks, { do: 'checkRound' }] })
}
const filledTargets = ({ players }: WarotState): Target[] => players.flatMap((player, seat) => filled(player).map((lane) => ({ seat, lane })))

/** The slots for a round: every tome brings some empty ones along, and a few are dealt out of all of them. */
export function dealSlots(state: WarotState, seat: Seat): WarotState {
  const { spell, sblank, slots } = settingsOf(state)
  const player = state.players[seat]
  const { tomes } = goodsOf(player)
  if (!spell || tomes.length === 0) return state
  const [all, seed] = shuffle([...tomes.map(({ key }) => key), ...Array<null>(tomes.length * sblank).fill(null)], state.seed)
  return withPlayer({ ...state, seed }, seat, { slots: all.slice(0, slots + (hasTarot(player, 'hierophant') ? 1 : 0)) })
}
/** Takes back a slot that is no longer there: an empty one, or else the last. */
export function fewerSlots(state: WarotState, seat: Seat): WarotState {
  const { slots } = state.players[seat]
  if (!slots || slots.length <= settingsOf(state).slots) return state
  const empty = slots.lastIndexOf(null)
  return withPlayer(state, seat, { slots: slots.toSpliced(empty < 0 ? slots.length - 1 : empty, 1) })
}

/** Smoke lifts: the cards change places, and never lie as they did. What the others knew about them is worth nothing any more. */
export function mixInSmoke(state: WarotState, seat: Seat, by: 'smokescreen' | 'smoky', lanes: Lane[]): WarotState {
  if (lanes.length < 2) return state
  const row = state.players[seat].lanes
  let order = lanes
  let { seed } = state
  while (order.every((lane, i) => lane === lanes[i])) [order, seed] = shuffle(lanes, seed)
  const moved = row.map((held, lane) => (lanes.includes(lane) ? mark(row[order[lanes.indexOf(lane)]]!, { revealed: undefined }) : held))
  const next = withPlayer({ ...state, seed }, seat, { lanes: moved })
  const keys = lanes.map((lane) => row[lane]!.key)
  const rival = next.players[other(seat)]
  return note(rival.scent && keys.includes(rival.scent) ? withPlayer(next, other(seat), { scent: undefined }) : next, { type: 'shuffled', seat, by })
}
