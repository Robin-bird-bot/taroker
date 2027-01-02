import { isJoker } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { addEffect, backToDeck, backToHand, fight, isFrozen, isHidden, isOpen, leaveTable, mark, type Effect, type Held, type Why, type Winner } from './cards'
import { goodsOf, itemText } from './goods'
import { firstAttack } from './itemNumbers'
import { namedOf, openness, type FightEntry, type ManaGain, type Shown, type Side } from './log'
import { gain } from './mana'
import { changedBy, effectWith, isChanged, numbers, perksOf, perkWith, plus, type Numbers } from './numbers'
import { PERKS } from './perks'
import {
  eachInPlay, filled, first, inPlay, laneWith, note, other, withHeld, withLane, withPlayer,
  type Cause, type Chance, type Color, type Doom, type Fight, type Lane, type Perk, type Plan, type Player, type Task, type WarotState,
} from './state'
import { TAROTS } from './tarots'

/** The attack of a Lash Out, and of a Time Bomb. */
export const LASH_OUT = 10
/** The Fool changes an attack by this much at most, up or down. */
const LUCK = 3
/** What a card loses while it attacks from the hand. */
const FROM_HAND = -2

const hasEffect = (state: WarotState, seat: Seat, effect: 'luck' | 'deathMana' | 'shuffles') => state.players[seat].tarots.some(({ id }) => TAROTS[id][effect])

// ---- cards that die

/** Everything that kills goes through here. First a Lamb may take a card's place, then `finish` goes on. */
export const doom = (state: WarotState, dooms: Doom[], cause: Cause): WarotState => first(state, { do: 'die', dooms, cause })

/** Is this card one of those that die? A card that a Lamb saved is not. */
const dies = (dooms: Doom[], seat: Seat, lane: Fight['lane']) => dooms.some((one) => one.seat === seat && one.lane === lane)
/** Something killed it, even if a Lamb saved it. */
const isHit = (dooms: Doom[], seat: Seat, lane: Fight['lane']) => dies(dooms, seat, lane) || dooms.some((one) => one.seat === seat && one.instead === lane)

/**
 * Cards die together. First everything that sets off, while they are all still in play. Then they leave, and what
 * they may still do comes next.
 */
function kill(state: WarotState, dooms: Doom[]): { state: WarotState; lost: Shown[]; mana: ManaGain[]; wills: Task[] } {
  const mana: ManaGain[] = []
  const wills: Task[] = []
  let next = state
  for (const { seat, lane, color, killer } of dooms) {
    const owner = state.players[seat]
    const held = next.players[seat].lanes[lane]!
    next = eachInPlay(next, seat, (friend, at) => (at === lane ? friend : changedBy(owner, friend, 'friendDied')))
    for (const { id } of goodsOf(owner).banners.filter(({ id }) => id === 'bavenging')) {
      const { strength = 0 } = itemText(id)
      next = eachInPlay(next, seat, (friend, at) => (at === lane ? friend : grow(friend, { item: id, attack: strength, defense: strength })))
    }
    if (hasEffect(state, seat, 'deathMana')) {
      next = gain(next, seat, color)
      mana.push({ seat, color, tarot: 'hanged-man' })
    }
    const ghost = { held, numbers: numbers(state.players, seat, held, lane) }
    for (const perk of perksOf(owner, held)) {
      next = PERKS[perk.id].died?.(next, { seat, lane, origin: originOf(perk, held, seat), ...(killer && { killer }) }) ?? next
      const { will } = PERKS[perk.id]
      if (will === 'counter') wills.push({ do: 'counter', seat, lane, perk, ghost })
      if (will === 'backup') wills.push({ do: 'backup', seat, lane, perk })
      if (will === 'knight') wills.push({ do: 'knight', seat, perk })
    }
  }
  const lost = dooms.map(({ seat, lane, instead }): Shown => {
    const held = next.players[seat].lanes[lane]!
    const [after, to] = bury(next, seat, lane)
    next = after
    return { seat, lane, ...namedOf(held), lost: true, ...(to === 'hand' && { back: true }), ...(to === 'deck' && { under: true }), ...(instead !== undefined && { instead }) }
  })
  return { state: { ...next, quiet: dooms.length > 0 ? -1 : next.quiet }, lost, mana, wills }
}
/** A perk, and who may not know that this card has it. */
export const originOf = (perk: Perk, held: Held, seat: Seat) => ({ perk, ...(isHidden(held) && { unseenBy: other(seat) }) })

/** Something that changes a card again and again counts as one change, with what it has come to. */
export function grow(held: Held, more: Effect): Held {
  const isSame = (effect: Effect) => effect.item === more.item && effect.spell === more.spell && effect.turns === more.turns && !effect.perk
  const old = held.marks?.effects?.find(isSame)
  if (!old) return addEffect(held, more)
  return mark(held, { effects: held.marks!.effects!.map((effect) => (effect === old ? { ...old, attack: old.attack + more.attack, defense: old.defense + more.defense } : effect)) })
}
/** A plan of this player that is at work. */
export const planOf = ({ plans }: Pick<Player, 'plans'>, id: string): Plan | undefined => plans?.find((plan) => plan.id === id)

/**
 * A dead card goes on top of the discard pile. An Infinite one goes back to the hand while it has anything left, and
 * with Necrosis the first few go under the deck.
 */
function bury(state: WarotState, seat: Seat, lane: Lane): [state: WarotState, to: 'hand' | 'deck' | 'lost'] {
  const held = state.players[seat].lanes[lane]!
  const without = withLane(state, seat, lane, null)
  const { hand, lost, deck, plans } = without.players[seat]
  if (effectWith(without.players[seat], held, 'comesBack')) {
    const again = mark(backToHand(held), { deaths: (held.marks?.deaths ?? 0) + 1 })
    const left = numbers(without.players, seat, again, null)
    if (left && left.attack > 0 && left.defense > 0) return [withPlayer(without, seat, { hand: [...hand, again] }), 'hand']
  }
  const necrosis = planOf(without.players[seat], 'necrosis')
  const saved = necrosis?.count ?? 0
  if (necrosis && saved < itemText('necrosis').cards!) {
    return [withPlayer(without, seat, { deck: [...deck, backToDeck(held)], plans: plans!.map((plan) => (plan === necrosis ? { ...plan, count: saved + 1 } : plan)) }), 'deck']
  }
  return [withPlayer(without, seat, { lost: [...lost, leaveTable(held)] }), 'lost']
}

// ---- attacks

/** The attacking card: one in play, the top of the discard pile when Justice sends it, one in the hand, or a dead one. */
const attackerOf = (state: WarotState, { seat, lane, key, ghost }: Fight): Held | null | undefined => {
  const { lost, hand, lanes } = state.players[seat]
  if (lane === 'dead') return ghost?.held
  return lane === 'lost' ? lost.at(-1) : lane === 'hand' ? hand.find((held) => held.key === key) : lanes[lane]
}
/** Whose card is attacked. With Mind Control somebody's own. */
const rivalOf = ({ seat, own }: Fight): Seat => (own ? seat : other(seat))
const defenderOf = (state: WarotState, move: Fight) => state.players[rivalOf(move)].lanes[move.target]
/** Something stands in front of the card and takes the attack: ice, which nothing goes past, or a shield. */
const isShielded = (state: WarotState, move: Fight) => {
  const theirs = defenderOf(state, move)!
  return isFrozen(theirs) || ((theirs.marks?.shield ?? 0) > 0 && !effectWith(state.players[move.seat], attackerOf(state, move)!, 'pierces'))
}
/** The ice is gone, and with it whatever froze the card. */
export const thaw = (held: Held): Held => mark(held, { frozen: undefined })

/** What the attacker has before it meets the other card. */
function ownNumbers(state: WarotState, move: Fight, mine: Held): Numbers | null {
  if (move.lane === 'dead') return move.ghost!.numbers
  const isInLane = typeof move.lane === 'number'
  let now = numbers(state.players, move.seat, mine, isInLane ? (move.lane as Lane) : null)
  if (!now || isInLane) return now
  const ranged = move.lane === 'hand' && perkWith(state.players[move.seat], mine, 'handUse')
  if (ranged) now = plus(now, { from: { by: 'perk', perk: ranged }, attack: FROM_HAND, defense: 0 })
  for (const [id, [attack, defense]] of firstAttack(state.players[move.seat])) now = plus(now, { from: { by: 'item', id }, attack, defense })
  return now
}

/**
 * Both cards with the numbers they have against each other. What only counts in this fight comes last: a borrowed
 * number, then perks against certain cards, then the Fool's luck. The card behind a shield stays face down.
 */
function sidesOf(state: WarotState, move: Fight, { roll, near }: Chance): [Side, Side] {
  const them = rivalOf(move)
  const [me, rival] = [state.players[move.seat], state.players[them]]
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const isCovered = isShielded(state, move)
  let attack = ownNumbers(state, move, mine)
  let defense = numbers(state.players, them, theirs, move.target)
  const against = (before: Numbers, perk: Perk, attack: number, defense: number) =>
    attack === 0 && defense === 0 ? before : plus(before, { from: { by: 'perk', perk }, attack, defense, against: true })

  const borrower = perkWith(me, mine, 'borrows')
  const lender = near !== null && rival.lanes[near] ? numbers(state.players, them, rival.lanes[near], near) : null
  if (borrower && lender) {
    if (PERKS[borrower.id].borrows === 'attack' && attack) attack = against(attack, borrower, lender.attack - attack.attack, 0)
    if (PERKS[borrower.id].borrows === 'defense' && defense && !isCovered) defense = against(defense, borrower, 0, lender.defense - defense.defense)
  }
  if (!isJoker(mine.card) && !isJoker(theirs.card) && attack && defense && !isCovered) {
    const strongest = (now: Numbers) => filled(rival).every((lane) => (numbers(state.players, them, rival.lanes[lane]!, lane)?.attack ?? 0) <= now.attack)
    const plain = numbers(state.players, them, theirs, move.target)!
    const target = { rank: theirs.card.rank, isChanged: isChanged(rival, theirs, plain), isStrongest: !move.own && strongest(plain) }
    for (const perk of perksOf(me, mine)) attack = against(attack, perk, PERKS[perk.id].attacking?.(target) ?? 0, 0)
    for (const perk of perksOf(rival, theirs)) defense = against(defense, perk, 0, PERKS[perk.id].defending?.(mine.card.rank) ?? 0)
  }
  if (attack && roll !== null) attack = plus(attack, { from: { by: 'tarot', id: 'fool' }, attack: roll, defense: 0 })

  // Everyone knows the top of a discard pile, and a card that just died.
  const isKnown = typeof move.lane !== 'number' && move.lane !== 'hand'
  const covered = isHidden(theirs) || (isCovered && !isOpen(theirs))
  return [
    { seat: move.seat, lane: move.lane, key: mine.key, card: mine.card, perks: perksOf(me, mine), numbers: attack, ...(isHidden(mine) && { unseen: true }), ...(isKnown ? { open: true } : openness(mine)) },
    { seat: them, lane: move.target, key: theirs.key, card: theirs.card, perks: perksOf(rival, theirs), numbers: defense, ...(covered && { unseen: true }), ...openness(theirs) },
  ]
}

/** Who wins, unless the card that is attacked cannot be killed by this one. */
function verdict(state: WarotState, move: Fight, [attacker, defender]: [Side, Side]): { winner: Winner | null; why: Why | 'cautious' } {
  const [a, d] = [attacker.card!, defender.card!]
  const result = fight(a, attacker.numbers?.attack ?? 0, d, defender.numbers?.defense ?? 0)
  const isSafe = !isJoker(a) && effectWith(state.players[rivalOf(move)], defenderOf(state, move)!, 'safeFrom')?.includes(a.rank)
  return isSafe && result.winner !== 'defender' ? { winner: null, why: 'cautious' } : result
}
/** The two cards as both players see them while they fight. */
const faces = (state: WarotState, move: Fight, [mine, theirs]: [Side, Side]): Shown[] => [
  { seat: move.seat, lane: move.lane, ...namedOf(attackerOf(state, move)!), lost: false, numbers: mine.numbers },
  { seat: rivalOf(move), lane: move.target, ...namedOf(defenderOf(state, move)!), lost: false, numbers: theirs.numbers },
]
/** The two cards of a fight that is waiting for someone to answer. */
export const facesOf = (state: WarotState, move: Fight, chance: Chance) => faces(state, move, sidesOf(state, move, chance))

/** Everything about a fight that is up to chance. */
function chanceOf(state: WarotState, move: Fight, mine: Held): [Chance, WarotState] {
  const them = state.players[rivalOf(move)]
  const chance: Chance = { roll: null, near: null, missed: false }
  let { seed } = state
  let pick: number
  if (!isJoker(mine.card) && hasEffect(state, move.seat, 'luck')) {
    ;[pick, seed] = randomBelow(2 * LUCK + 1, seed)
    chance.roll = pick - LUCK
  }
  if (effectWith(state.players[move.seat], mine, 'borrows')) {
    const beside = [move.target - 1, move.target + 1].filter((lane) => them.lanes[lane] && !isJoker(them.lanes[lane].card))
    if (beside.length > 0) {
      ;[pick, seed] = randomBelow(beside.length, seed)
      chance.near = beside[pick]
    }
  }
  if (!isShielded(state, move) && effectWith(them, defenderOf(state, move)!, 'dodges')) {
    ;[pick, seed] = randomBelow(2, seed)
    chance.missed = pick === 0
  }
  return [chance, { ...state, seed }]
}

export function attack(before: WarotState, move: Fight): Outcome<WarotState> {
  const mine = attackerOf(before, move)
  if (!mine) return refused('You have no card in that lane.')
  if (!defenderOf(before, move)) return refused('There is no card in that lane to attack.')
  if (typeof move.lane === 'number' && isFrozen(mine)) return refused('It is frozen.')
  const [chance, state] = chanceOf(before, move, mine)
  if (isShielded(state, move)) return allowed(hitShield(state, move, chance))
  const sides = sidesOf(state, move, chance)
  if (chance.missed) return allowed(finishFight(state, move, chance, []))
  if (verdict(state, move, sides).winner !== 'tie') return allowed(settle(state, move, chance))
  // Nobody can be asked about two cards of the same player. The same colour kills both.
  if (move.own) return allowed(settle(state, move, chance, 'die'))
  // A card that attacks from the hand cannot die, and a tie does nothing.
  if (move.lane === 'hand') return allowed(settle(state, move, chance, 'stay'))
  return allowed({ ...state, pending: { type: 'tie', seat: move.seat, fight: move, chance, shown: faces(state, move, sides) } })
}

const HOW: Record<string, FightEntry['how']> = { lost: 'justice', hand: 'ranged', dead: 'counter' }
const howOf = (move: Fight): Pick<FightEntry, 'how'> => ({ how: move.own ? 'controlled' : (HOW[move.lane] ?? 'attack') })
/** Red for attacking and blue for being attacked, win or lose. Nothing for a Counter, and no red for a Ranged attack. */
function fightMana(state: WarotState, move: Fight, theirs: Held | null): ManaGain[] {
  const colorOf = (seat: Seat, held: Held, color: Color): Color => (effectWith(state.players[seat], held, 'whiteMana') ? 'white' : color)
  if (move.lane === 'dead' || move.own) return []
  const them = other(move.seat)
  return [
    ...(move.lane === 'hand' ? [] : [{ seat: move.seat, color: colorOf(move.seat, attackerOf(state, move)!, 'red') }]),
    { seat: them, color: theirs ? colorOf(them, theirs, 'blue') : 'blue' },
  ]
}
const gainAll = (state: WarotState, mana: ManaGain[]) => mana.reduce((now, { seat, color }) => gain(now, seat, color), state)

/** A banner may be waiting for this player's first attack. */
export const struck = (state: WarotState, seat: Seat) =>
  !state.players[seat].struck && firstAttack(state.players[seat]).length > 0 ? withPlayer(state, seat, { struck: true }) : state

/** What a card in play does to itself by attacking or being attacked, if it is still there. */
const touched = (state: WarotState, seat: Seat, held: Held, moment: 'attacked' | 'wasAttacked') => {
  const change = effectWith(state.players[seat], held, moment)
  return change && laneWith(state, seat, held.key) !== null ? withHeld(state, seat, held.key, change) : state
}

/** A shield takes the whole attack. One at least as strong as the shield breaks it. Ice breaks from any attack, and leaves a shield behind it as it is. */
function hitShield(state: WarotState, move: Fight, chance: Chance): WarotState {
  const sides = sidesOf(state, move, chance)
  const them = rivalOf(move)
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const isIce = isFrozen(theirs)
  const value = isIce ? 0 : theirs.marks!.shield!
  const broke = isIce || (sides[0].numbers?.attack ?? 0) >= value
  // The mana says nothing about the card behind the shield, so it is always blue.
  const mana = fightMana(state, move, null)
  let next = gainAll(state, mana)
  if (broke) next = withLane(next, them, move.target, isIce ? thaw(theirs) : mark(theirs, { shield: undefined, shieldFrom: undefined }))
  next = touched(struck(next, move.seat), move.seat, mine, 'attacked')
  next = note(next, { type: 'fight', ...howOf(move), sides, shield: { value, broke, ...(isIce && { ice: true as const }) }, winner: null, why: 'shield', lost: [], mana })
  next = { ...next, pending: { type: 'look', seats: [0, 1], why: 'fight', shown: faces(state, move, sides).slice(0, 1) } }
  return followed(next, move, mine, theirs, false)
}

/** The numbers have decided. Whoever lost is about to die. */
export function settle(state: WarotState, move: Fight, chance: Chance, tie?: 'stay' | 'die'): WarotState {
  const { seat, lane, target, own } = move
  const them = rivalOf(move)
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const { winner } = verdict(state, move, sidesOf(state, move, chance))
  const inLane = typeof lane === 'number'
  const dooms: Doom[] = []
  // Cards from the discard pile and dead ones cannot die again, and a card in the hand is safe.
  if ((winner === 'defender' || tie === 'die') && inLane && !effectWith(state.players[seat], mine, 'survivesAttacking')) {
    dooms.push({ seat, lane, color: own ? 'white' : 'red', killer: { seat: them, key: theirs.key } })
  }
  if (winner === 'attacker' || tie === 'die') {
    dooms.push({ seat: them, lane: target, color: own ? 'white' : 'blue', ...((inLane || lane === 'hand') && { killer: { seat, key: mine.key } }) })
  }
  return dooms.length > 0 ? doom(state, dooms, { by: 'fight', move, chance, ...(tie && { tie }) }) : finishFight(state, move, chance, [], tie)
}

/** Once it is certain who dies in a fight: whoever that takes along, or null. A Lamb may still die for them too. */
export function chainOf(state: WarotState, dooms: Doom[], cause: Cause): Doom | null {
  if (cause.by !== 'fight' || typeof cause.move.lane !== 'number') return null
  const { seat, lane, target } = cause.move
  const them = rivalOf(cause.move)
  const [mine, theirs] = [attackerOf(state, cause.move)!, defenderOf(state, cause.move)!]
  // An armed card that is killed blows up its killer, unless that cannot die attacking.
  if (theirs.marks?.armed && dies(dooms, them, target) && !isHit(dooms, seat, lane) && !effectWith(state.players[seat], mine, 'survivesAttacking')) return { seat, lane, color: 'red' }
  if (effectWith(state.players[seat], mine, 'takesAlong') && dies(dooms, seat, lane) && !isHit(dooms, them, target)) return { seat: them, lane: target, color: 'blue' }
  return null
}

/** Everyone has said what they wanted. Now the cards die, and what comes of that is next. */
export function finish(state: WarotState, dooms: Doom[], cause: Cause): WarotState {
  switch (cause.by) {
    case 'fight':
      return finishFight(state, cause.move, cause.chance, dooms, cause.tie)
    case 'lash-out':
      return finishLashOut(state, cause.seat, cause.lane, cause.target, dooms)
    case 'death': {
      const { state: next, lost, mana, wills } = kill(state, dooms)
      return first({ ...note(next, { type: 'reaped', seat: cause.seat, lane: cause.lane, lost, mana }), pending: { type: 'look', seats: [0, 1], why: 'fight', shown: lost } }, ...wills)
    }
    case 'bomb': {
      const { state: next, lost, mana, wills } = kill(state, dooms)
      return first({ ...note(next, { type: 'blast', seat: cause.seat, perk: cause.perk, lost, mana }), pending: { type: 'look', seats: [0, 1], why: 'fight', shown: lost } }, ...wills)
    }
    case 'spell':
    case 'weather': {
      const { state: next, lost, mana, wills } = kill(state, dooms)
      const from = cause.by === 'spell' ? { spell: cause.spell } : { item: cause.item }
      return first({ ...note(next, { type: 'felled', ...from, lost, mana }), pending: { type: 'look', seats: [0, 1], why: 'fight', shown: lost } }, ...wills)
    }
  }
}

/** Ends a fight: mana for both, whoever lost dies, and both cards are shown before a survivor turns back over. */
function finishFight(state: WarotState, move: Fight, chance: Chance, dooms: Doom[], tie?: 'stay' | 'die'): WarotState {
  const { seat, lane, target } = move
  const them = rivalOf(move)
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const sides = sidesOf(state, move, chance)
  const { winner, why } = chance.missed ? { winner: null, why: 'missed' as const } : verdict(state, move, sides)
  const [diesA, diesD] = [dies(dooms, seat, lane), dies(dooms, them, target)]
  const gotAway = winner === 'defender' || tie === 'die' ? typeof lane === 'number' && effectWith(state.players[seat], mine, 'survivesAttacking') === true : false

  const mana = fightMana(state, move, theirs)
  let next = gainAll(state, mana)
  if (gotAway) next = withHeld(next, seat, mine.key, (held) => mark(held, { losses: (held.marks?.losses ?? 0) + 1 }))
  const killed = kill(next, dooms)
  next = killed.state
  if (diesD && !diesA) next = withHeld(next, seat, mine.key, (held) => changedBy(state.players[seat], held, 'killed'))
  if (diesA && !diesD) next = withHeld(next, them, theirs.key, (held) => changedBy(state.players[them], held, 'killed'))
  next = touched(touched(struck(next, seat), seat, mine, 'attacked'), them, theirs, 'wasAttacked')
  // A burning card sets fire to what it attacks.
  if (typeof lane === 'number' && mine.marks?.burning && !chance.missed && laneWith(next, them, theirs.key) !== null) next = withHeld(next, them, theirs.key, ignite)
  const by = perksOf(state.players[seat], mine)[0]
  const entry: FightEntry = {
    type: 'fight', ...howOf(move), sides, winner, why, lost: killed.lost, mana: [...mana, ...killed.mana],
    ...((lane === 'hand' || lane === 'dead') && by && { perk: by }),
    ...(tie && { tie }), ...(gotAway && { scout: true }),
    ...(winner === 'attacker' && isHit(dooms, seat, lane) && { mine: true }), ...(winner === 'defender' && isHit(dooms, them, target) && { kamikaze: true }),
  }
  next = note(next, entry)
  const shown = faces(state, move, sides).map((face) => ({ ...face, ...killed.lost.find((dead) => dead.seat === face.seat && dead.lane === face.lane) }))
  // A Lamb that nobody saw before is shown as it dies.
  shown.push(...killed.lost.filter(({ instead }) => instead !== undefined))
  const spared = why === 'missed' || why === 'cautious' ? why : tie === 'stay' ? 'tie' : undefined
  next = { ...next, pending: { type: 'look', seats: [0, 1], why: 'fight', shown, ...(spared && { spared }) } }
  if (winner === 'attacker' && diesD && !move.ordered && hasEffect(state, seat, 'shuffles')) next = atTheEnd(next, { do: 'chariot', seat })
  return first(followed(next, move, mine, theirs, diesD && !diesA), ...killed.wills)
}

/** The Jacks: one that killed may attack again, and another sends a number card. Not while everyone attacks together. */
function followed(state: WarotState, move: Fight, mine: Held, theirs: Held, hasKilled: boolean): WarotState {
  const { seat, lane, ordered } = move
  if (typeof lane !== 'number' || ordered) return state
  const tasks = perksOf(state.players[seat], mine).flatMap((perk): Task[] => {
    const { follows } = PERKS[perk.id]
    if (follows === 'relentless') return hasKilled ? [{ do: 'relentless', seat, key: mine.key, perk }] : []
    return follows ? [{ do: 'commander', seat, jack: mine.key, first: theirs.key, perk }] : []
  })
  return first(state, ...tasks)
}
/** Does this once, right before the turn ends. */
function atTheEnd(state: WarotState, task: Extract<Task, { do: 'chariot' }>): WarotState {
  if (state.tasks.some((old) => old.do === task.do && old.seat === task.seat)) return state
  const end = state.tasks.findIndex((old) => old.do === 'endTurn' || old.do === 'checkRound')
  return { ...state, tasks: end < 0 ? [...state.tasks, task] : [...state.tasks.slice(0, end), task, ...state.tasks.slice(end)] }
}

// ---- hits that are not attacks

/** Aces and Jokers do not burn, and neither does a card in ice. */
export const canBurn = (held: Held) => !isJoker(held.card) && held.card.rank !== 'A' && !isFrozen(held) && !held.marks?.burning
export const ignite = (held: Held): Held => (canBurn(held) ? mark(held, { burning: true }) : held)

/** 10 attack against a card, from a Lash Out or a Time Bomb. Ice or a shield in front of it takes it instead. */
export function strikeTen(state: WarotState, seat: Seat, lane: Lane): { state: WarotState; shield?: FightEntry['shield']; defense: Numbers | null; dies: boolean } {
  const held = state.players[seat].lanes[lane]!
  const defense = numbers(state.players, seat, held, lane)
  if (isFrozen(held)) return { state: withLane(state, seat, lane, thaw(held)), shield: { value: 0, broke: true, ice: true }, defense, dies: false }
  const value = held.marks?.shield ?? 0
  if (value === 0) return { state, defense, dies: !defense || LASH_OUT > defense.defense }
  const broke = LASH_OUT >= value
  return { state: broke ? withLane(state, seat, lane, mark(held, { shield: undefined, shieldFrom: undefined })) : state, shield: { value, broke }, defense, dies: false }
}

/** A bolt at a random card of the other player. The card that throws it is not in danger, and nobody earns mana. */
export function lashOut(state: WarotState, seat: Seat, lane: Lane): WarotState {
  const targets = filled(state.players[other(seat)])
  const [pick, seed] = randomBelow(targets.length, state.seed)
  const target = targets[pick]
  const { dies: isDead } = strikeTen(state, other(seat), target)
  const next = { ...state, seed }
  return isDead ? doom(next, [{ seat: other(seat), lane: target, color: 'blue' }], { by: 'lash-out', seat, lane, target }) : finishLashOut(next, seat, lane, target, [])
}
const isPerkOf = (state: WarotState, seat: Seat, held: Held, id: string) => perksOf(state.players[seat], held).find((perk) => perk.id === id)
export function lashOutFaces(state: WarotState, seat: Seat, target: Lane): Shown[] {
  const theirs = state.players[other(seat)].lanes[target]!
  return [{ seat: other(seat), lane: target, ...namedOf(theirs), lost: false, numbers: numbers(state.players, other(seat), theirs, target) }]
}
function finishLashOut(state: WarotState, seat: Seat, lane: Lane, target: Lane, dooms: Doom[]): WarotState {
  const them = other(seat)
  const [thrower, theirs] = [state.players[seat].lanes[lane]!, state.players[them].lanes[target]!]
  const { state: hit, shield, defense, dies: isBeaten } = strikeTen(state, them, target)
  const covered = isHidden(theirs) || (shield !== undefined && !isOpen(theirs))
  const { state: after, lost, mana, wills } = kill(hit, dooms)
  const next = note(after, {
    type: 'fight', how: 'lash-out', perk: isPerkOf(state, seat, thrower, 'lash-out')!,
    sides: [
      { seat, lane, key: thrower.key, card: thrower.card, perks: perksOf(state.players[seat], thrower), numbers: null, ...(!isOpen(thrower) && { unseen: true }), ...openness(thrower) },
      { seat: them, lane: target, key: theirs.key, card: theirs.card, perks: perksOf(state.players[them], theirs), numbers: defense, ...(covered && { unseen: true }), ...openness(theirs) },
    ],
    ...(shield ? { shield, winner: null, why: 'shield' } : { winner: isBeaten ? 'attacker' : 'defender', why: defense ? 'numbers' : 'joker' }),
    lost, mana,
  })
  const shown = shield ? [] : lashOutFaces(state, seat, target).map((face) => ({ ...face, ...lost.find((dead) => dead.lane === face.lane) }))
  shown.push(...lost.filter(({ instead }) => instead !== undefined))
  return first({ ...next, pending: { type: 'look', seats: [0, 1], why: 'fight', shown } }, ...wills)
}

/** Death takes a card of yours and the one across from it, straight through any shield. */
export const reap = (state: WarotState, seat: Seat, lane: Lane): WarotState =>
  doom(state, [{ seat, lane, color: 'white' }, { seat: other(seat), lane, color: 'white' }], { by: 'death', seat, lane })

export const mayShuffle = (state: WarotState, seat: Seat) => inPlay(state.players[seat]).length > 1 && inPlay(state.players[other(seat)]).length > 0
