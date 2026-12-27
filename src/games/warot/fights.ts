import { isJoker } from '../../engine/cards'
import { allowed, refused, type Outcome } from '../../engine/game'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { fight, isHidden, isOpen, leaveTable, mark, type Held } from './cards'
import { namedOf, type FightEntry, type ManaGain, type Shown, type Side } from './log'
import { gain } from './mana'
import { effectOf, numbers, perkOf, withRoll } from './numbers'
import { PERKS } from './perks'
import { eachInPlay, inPlay, note, other, withLane, withPlayer, type Color, type Fight, type Lane, type Perk, type WarotState } from './state'
import { TAROTS } from './tarots'

/** The attack of a Lash Out. */
export const LASH_OUT = 10
/** The Fool changes an attack by this much at most, up or down. */
const LUCK = 3

const hasEffect = (state: WarotState, seat: Seat, effect: 'luck' | 'deathMana' | 'shuffles') => state.players[seat].tarots.some(({ id }) => TAROTS[id][effect])

// ---- cards that die

interface Dying {
  seat: Seat
  lane: Lane
  /** The mana the Hanged Man gives for it: red while attacking, blue while defending, white any other way. */
  color: Color
  killer?: { seat: Seat; lane: Lane }
}

/** Cards die together. First everything that sets off, while they are all still in play. Then they leave. */
export function kill(state: WarotState, dying: Dying[]): { state: WarotState; lost: Shown[]; mana: ManaGain[] } {
  const mana: ManaGain[] = []
  let next = state
  for (const { seat, lane, color, killer } of dying) {
    const held = next.players[seat].lanes[lane]!
    next = eachInPlay(next, seat, (friend, at) => (at === lane ? friend : (effectOf(state.players[seat], friend.card)?.friendDied?.(friend) ?? friend)))
    if (hasEffect(state, seat, 'deathMana')) {
      next = gain(next, seat, color)
      mana.push({ seat, color, tarot: 'hanged-man' })
    }
    const perk = perkOf(state.players[seat], held.card)
    const origin = perk && { perk, ...(isHidden(held) && { unseenBy: other(seat) }) }
    if (perk && origin) next = PERKS[perk.id].died?.(next, { seat, lane, origin, ...(killer && { killer }) }) ?? next
  }
  const lost = dying.map(({ seat, lane }): Shown => {
    const held = next.players[seat].lanes[lane]!
    const [after, back] = bury(next, seat, lane)
    next = after
    return { seat, lane, ...namedOf(held), lost: true, ...(back && { back }) }
  })
  return { state: next, lost, mana }
}

/** A dead card goes on top of the discard pile. An Infinite one goes back to the hand while it has anything left. */
function bury(state: WarotState, seat: Seat, lane: Lane): [state: WarotState, back: boolean] {
  const held = state.players[seat].lanes[lane]!
  const without = withLane(state, seat, lane, null)
  const { hand, lost } = without.players[seat]
  if (effectOf(without.players[seat], held.card)?.comesBack) {
    const again = mark(leaveTable(held), { deaths: (held.marks?.deaths ?? 0) + 1 })
    const left = numbers(without.players, seat, again, null)
    if (left && left.attack > 0 && left.defense > 0) return [withPlayer(without, seat, { hand: [...hand, again] }), true]
  }
  return [withPlayer(without, seat, { lost: [...lost, leaveTable(held)] }), false]
}

// ---- attacks

/** The attacking card: one in play, or the top of the discard pile when Justice sends it. */
const attackerOf = (state: WarotState, { seat, lane }: Fight): Held | null | undefined =>
  lane === 'lost' ? state.players[seat].lost.at(-1) : state.players[seat].lanes[lane]
const defenderOf = (state: WarotState, { seat, target }: Fight) => state.players[other(seat)].lanes[target]
const isShielded = (state: WarotState, move: Fight) =>
  (defenderOf(state, move)!.marks?.shield ?? 0) > 0 && !effectOf(state.players[move.seat], attackerOf(state, move)!.card)?.pierces

/** Both cards with their numbers. The one behind a shield stays face down. */
function sidesOf(state: WarotState, move: Fight, roll: number | null): [Side, Side] {
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const attack = numbers(state.players, move.seat, mine, move.lane === 'lost' ? null : move.lane)
  const covered = isHidden(theirs) || (isShielded(state, move) && !isOpen(theirs))
  return [
    { seat: move.seat, lane: move.lane, card: mine.card, perk: perkOf(state.players[move.seat], mine.card), numbers: attack && roll !== null ? withRoll(attack, roll) : attack, ...(isHidden(mine) && { unseen: true }) },
    { seat: other(move.seat), lane: move.target, card: theirs.card, perk: perkOf(state.players[other(move.seat)], theirs.card), numbers: numbers(state.players, other(move.seat), theirs, move.target), ...(covered && { unseen: true }) },
  ]
}
const outcome = ([attacker, defender]: [Side, Side]) => fight(attacker.card!, attacker.numbers?.attack ?? 0, defender.card!, defender.numbers?.defense ?? 0)
const faces = (state: WarotState, move: Fight, [mine, theirs]: [Side, Side]): Shown[] => [
  { seat: move.seat, lane: move.lane, ...namedOf(attackerOf(state, move)!), lost: false, numbers: mine.numbers },
  { seat: other(move.seat), lane: move.target, ...namedOf(defenderOf(state, move)!), lost: false, numbers: theirs.numbers },
]

export function attack(state: WarotState, move: Fight): Outcome<WarotState> {
  const mine = attackerOf(state, move)
  if (!mine) return refused('You have no card in that lane.')
  if (!defenderOf(state, move)) return refused('There is no card in that lane to attack.')
  let next = state
  let roll: number | null = null
  if (!isJoker(mine.card) && hasEffect(state, move.seat, 'luck')) {
    const [pick, seed] = randomBelow(2 * LUCK + 1, state.seed)
    roll = pick - LUCK
    next = { ...state, seed }
  }
  if (isShielded(next, move)) return allowed(hitShield(next, move, roll))
  const sides = sidesOf(next, move, roll)
  if (outcome(sides).winner === 'tie') return allowed({ ...next, pending: { type: 'tie', seat: move.seat, fight: move, roll, shown: faces(next, move, sides) } })
  return allowed(settle(next, move, roll))
}

const howOf = (move: Fight): FightEntry['how'] => (move.lane === 'lost' ? 'justice' : 'attack')

/** A shield takes the whole attack. One at least as strong as the shield breaks it. */
function hitShield(state: WarotState, move: Fight, roll: number | null): WarotState {
  const sides = sidesOf(state, move, roll)
  const them = other(move.seat)
  const theirs = defenderOf(state, move)!
  const value = theirs.marks!.shield!
  const broke = (sides[0].numbers?.attack ?? 0) >= value
  // The mana says nothing about the card behind the shield, so it is always blue.
  const mana: ManaGain[] = [{ seat: move.seat, color: fightMana(state, move.seat, attackerOf(state, move)!, 'red') }, { seat: them, color: 'blue' }]
  let next = mana.reduce((now, { seat, color }) => gain(now, seat, color), state)
  if (broke) next = withLane(next, them, move.target, mark(theirs, { shield: undefined, shieldFrom: undefined }))
  next = note(next, { type: 'fight', how: howOf(move), sides, shield: { value, broke }, winner: null, why: 'shield', lost: [], mana })
  return { ...next, pending: { type: 'look', seats: [0, 1], fight: move, shown: faces(state, move, sides).slice(0, 1), next: 'endTurn' } }
}

const fightMana = (state: WarotState, seat: Seat, held: Held, color: Color): Color => (effectOf(state.players[seat], held.card)?.whiteMana ? 'white' : color)

/** Ends a fight: mana for both, whoever lost dies, and both cards are shown before a survivor turns back over. */
export function settle(state: WarotState, move: Fight, roll: number | null, tie?: 'stay' | 'die'): WarotState {
  const { seat, lane, target } = move
  const them = other(seat)
  const [mine, theirs] = [attackerOf(state, move)!, defenderOf(state, move)!]
  const sides = sidesOf(state, move, roll)
  const { winner, why } = outcome(sides)
  const loses = winner === 'defender' || tie === 'die'
  const kills = winner === 'attacker' || tie === 'die'
  const survives = effectOf(state.players[seat], mine.card)?.survivesAttacking === true

  const mana: ManaGain[] = [
    { seat, color: fightMana(state, seat, mine, 'red') },
    { seat: them, color: fightMana(state, them, theirs, 'blue') },
  ]
  let next = mana.reduce((now, gained) => gain(now, gained.seat, gained.color), state)
  const dying: Dying[] = []
  let exploded = false
  // The card Justice sends is dead already. Whatever happens, it stays where it is.
  if (lane !== 'lost') {
    if (loses && survives) next = withLane(next, seat, lane, mark(mine, { losses: (mine.marks?.losses ?? 0) + 1 }))
    exploded = kills && !loses && !survives && theirs.marks?.armed === true
    if (loses && !survives) dying.push({ seat, lane, color: 'red', killer: { seat: them, lane: target } })
  }
  if (kills) dying.push({ seat: them, lane: target, color: 'blue', ...(lane !== 'lost' && { killer: { seat, lane } }) })
  if (exploded && lane !== 'lost') dying.push({ seat, lane, color: 'red' })

  const killed = kill(next, dying)
  const entry: FightEntry = {
    type: 'fight', how: howOf(move), sides, winner, why, lost: killed.lost, mana: [...mana, ...killed.mana],
    ...(tie && { tie }), ...(exploded && { mine: true }), ...(loses && survives && lane !== 'lost' && { scout: true }),
  }
  next = note(killed.state, entry)
  const mayShuffle = winner === 'attacker' && hasEffect(state, seat, 'shuffles') && inPlay(next.players[seat]).length > 1 && inPlay(next.players[them]).length > 0
  const shown = faces(state, move, sides).map((face) => ({ ...face, ...killed.lost.find((dead) => dead.seat === face.seat && dead.lane === face.lane) }))
  return { ...next, pending: { type: 'look', seats: [0, 1], fight: move, shown, next: mayShuffle ? 'shuffle' : 'endTurn' } }
}

/** A bolt at a random card of the other player. The card that throws it is not in danger, and nobody earns mana. */
export function lashOut(state: WarotState, seat: Seat, lane: Lane, perk: Perk): WarotState {
  const them = other(seat)
  const targets = state.players[them].lanes.flatMap((held, at) => (held ? [at] : []))
  const [pick, seed] = randomBelow(targets.length, state.seed)
  const target = targets[pick]
  const theirs = state.players[them].lanes[target]!
  const value = theirs.marks?.shield ?? 0
  const covered = isHidden(theirs) || (value > 0 && !isOpen(theirs))
  const defense = numbers(state.players, them, theirs, target)
  const sides: FightEntry['sides'] = [
    { seat, lane, card: state.players[seat].lanes[lane]!.card, perk, numbers: null, ...(!isOpen(state.players[seat].lanes[lane]!) && { unseen: true }) },
    { seat: them, lane: target, card: theirs.card, perk: perkOf(state.players[them], theirs.card), numbers: defense, ...(covered && { unseen: true }) },
  ]
  const before = { ...state, seed }
  if (value > 0) {
    const broke = LASH_OUT >= value
    const next = broke ? withLane(before, them, target, mark(theirs, { shield: undefined, shieldFrom: undefined })) : before
    const hit = note(next, { type: 'fight', how: 'lash-out', perk, sides, shield: { value, broke }, winner: null, why: 'shield', lost: [], mana: [] })
    return { ...hit, pending: { type: 'look', seats: [0, 1], shown: [], next: 'endTurn' } }
  }
  const dies = !defense || LASH_OUT > defense.defense
  const { state: after, lost, mana } = kill(before, dies ? [{ seat: them, lane: target, color: 'blue' }] : [])
  const next = note(after, {
    type: 'fight', how: 'lash-out', perk, sides, winner: dies ? 'attacker' : 'defender', why: defense ? 'numbers' : 'joker', lost, mana,
  })
  const shown: Shown[] = [{ ...(lost[0] ?? { seat: them, lane: target, ...namedOf(theirs), lost: false }), numbers: defense }]
  return { ...next, pending: { type: 'look', seats: [0, 1], shown, next: 'endTurn' } }
}

/** Death takes a card of yours and the one across from it, straight through any shield. */
export function reap(state: WarotState, seat: Seat, lane: Lane): WarotState {
  const { state: after, lost, mana } = kill(state, [
    { seat, lane, color: 'white' },
    { seat: other(seat), lane, color: 'white' },
  ])
  const next = note(after, { type: 'reaped', seat, lane, lost, mana })
  return { ...next, pending: { type: 'look', seats: [0, 1], shown: lost, next: 'endTurn' } }
}
