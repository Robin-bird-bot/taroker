import { isJoker, type PlayingCard } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { fight, isFrozen, isOpen, isWinded, type Held } from '../cards'
import { manaHeld } from '../mana'
import { numbers, perksOf, reachesAll } from '../numbers'
import { PERKS, type PerkEffect } from '../perks'
import { inPlay, openLanes, other, type Lane, type Player, type WarotState } from '../state'
import { WEIGHTS } from './weights'

/*
 * How good a position is. A computer player tries a move in the rules and then only looks at what came out of it: how many
 * cards are in play, how strong they are, who can beat whom, what is frozen or behind a shield. Nothing here knows the name
 * of a spell, a War item or a perk, so a new one is judged like all the others.
 *
 * How much each of these things counts was learned from thousands of rounds between computer players: `npm run train`.
 */

/** The keys of the other one's cards in play that somebody can tell, by seat. Cards that lie open do not have to be in it. */
export type Known = readonly [readonly string[], readonly string[]]

interface Fighter {
  lane: Lane
  card: PlayingCard
  attack: number
  defense: number
  effects: PerkEffect[]
  isFrozen: boolean
  shield: number
  /** No other card on its side has more attack. */
  isStrongest: boolean
  isKnown: boolean
}

/** Everything that is looked at, for one side. What counts is how much more of it one side has than the other. */
export const LOOKS = [
  'one card', 'two cards', 'three cards', 'four cards', 'attack', 'defense', 'best attack', 'weakest defense', 'jokers', 'aces', 'twos', 'reach', 'known',
  'hand', 'best of the hand', 'jokers in the hand', 'twos in the hand', 'empty hand', 'can play', 'winded', 'deck', 'empty deck', 'frozen', 'shields', 'burning', 'has to attack',
  'mana', 'white mana', 'spells', 'armed', 'all frozen',
  'turn', 'turn and a target', 'turn and the last card', 'threat', 'threat on the last card', 'turn with one card', 'turn and a free lane',
] as const

const MOST = 16
const clip = (value: number) => Math.min(MOST, value) / 10

/** The cards of somebody, worked out once. Most moves only change one of the two, and a player never changes: there is a new one instead. */
interface Worked {
  /** What the numbers of their cards depend on besides themselves. */
  plans: Player['plans']
  lanes: Player['lanes'] | null
  fighters: (Omit<Fighter, 'isKnown' | 'isStrongest'> & { key: string; isOpen: boolean })[]
  /** How strong the cards in the hand are, the strongest first. */
  strengths: number[]
}
const WORKED = new WeakMap<Player, Worked>()
function worked(state: WarotState, seat: Seat): Worked {
  const [player, rival] = [state.players[seat], state.players[other(seat)]]
  const lanes = reachesAll(rival) ? rival.lanes : null
  const before = WORKED.get(player)
  if (before && before.plans === rival.plans && before.lanes === lanes) return before
  const now: Worked = {
    plans: rival.plans, lanes,
    fighters: player.lanes.flatMap((held, lane) => {
      if (!held) return []
      const now = numbers(state.players, seat, held, lane)
      return [{
        lane, card: held.card, attack: now?.attack ?? 0, defense: now?.defense ?? 0, effects: perksOf(player, held).map(({ id }) => PERKS[id]),
        isFrozen: isFrozen(held), shield: held.marks?.shield ?? 0, key: held.key, isOpen: isOpen(held),
      }]
    }),
    strengths: player.hand.map((held) => {
      const now = numbers(state.players, seat, held, null)
      return now ? (Math.min(MOST, now.attack) + Math.min(MOST, now.defense)) / 2 : 0
    }).sort((a, b) => b - a),
  }
  WORKED.set(player, now)
  return now
}
const fightersOf = (state: WarotState, seat: Seat, known: readonly string[]): Fighter[] => {
  const { fighters } = worked(state, seat)
  const highest = most(fighters.map(({ attack }) => attack))
  return fighters.map(({ lane, card, attack, defense, effects, isFrozen, shield, key, isOpen }) => ({ lane, card, attack, defense, effects, isFrozen, shield, isStrongest: attack >= highest, isKnown: isOpen || known.includes(key) }))
}
/** How likely one card is to beat another. A tie is worth a little, because the attacker decides what becomes of it. */
function chance(mine: Fighter, theirs: Fighter): number {
  if (mine.isFrozen || theirs.isFrozen) return 0
  if (theirs.shield > 0 && !mine.effects.some(({ pierces }) => pierces)) return 0
  let [attack, defense, hits] = [mine.attack, theirs.defense, 1]
  if (!isJoker(mine.card) && !isJoker(theirs.card)) {
    for (const { attacking } of mine.effects) attack += attacking?.({ rank: theirs.card.rank, isChanged: theirs.effects.length > 0, isStrongest: theirs.isStrongest }) ?? 0
    for (const { defending, dodges, safeFrom } of theirs.effects) {
      defense += defending?.(mine.card.rank) ?? 0
      if (dodges) hits = 0.5
      if (safeFrom?.includes(mine.card.rank)) hits = 0
    }
  }
  const { winner } = fight(mine.card, attack, theirs.card, defense)
  return winner === 'attacker' ? hits : winner === 'tie' ? 0.35 * hits : 0
}
const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0)
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/** The best attack there is, as far as its player can tell: on a card they know, or on any of the others by chance. */
function threatOf(mine: Fighter[], theirs: Fighter[]): number {
  if (theirs.length === 0) return 0
  const unknown = theirs.filter(({ isKnown }) => !isKnown)
  return most(mine.map((one) => Math.max(most(theirs.filter(({ isKnown }) => isKnown).map((two) => chance(one, two))), unknown.length > 0 ? sum(unknown.map((two) => chance(one, two))) / unknown.length : 0)))
}

/** That attack itself: with which card, on which one, and how likely it is to win. Null if nothing can attack. */
export function threats(state: WarotState, seat: Seat, known: Known): { lane: Lane; target: Lane; chance: number } | null {
  const them = other(seat)
  const able = openLanes(state.players[them])
  const theirs = fightersOf(state, them, known[seat]).filter(({ lane }) => able.includes(lane))
  const unknown = theirs.filter(({ isKnown }) => !isKnown)
  let best: { lane: Lane; target: Lane; chance: number } | null = null
  for (const one of fightersOf(state, seat, known[them])) {
    if (one.isFrozen) continue
    for (const two of theirs) {
      const now = two.isKnown ? chance(one, two) : sum(unknown.map((each) => chance(one, each))) / unknown.length
      if (!best || now > best.chance) best = { lane: one.lane, target: two.lane, chance: now }
    }
  }
  return best
}

function side(state: WarotState, seat: Seat, mine: Fighter[], theirs: Fighter[]): number[] {
  const player = state.players[seat]
  const { hand, deck, mana, lanes, slots = [] } = player
  const count = mine.length
  const able = openLanes(state.players[other(seat)])
  const targets = theirs.filter(({ lane }) => able.includes(lane))
  const threat = threatOf(mine, targets)
  const isLast = theirs.length === 1
  const isTurn = state.turn === seat
  const isCard = (test: (card: PlayingCard) => boolean) => (held: Held) => test(held.card)
  const isTwo = (card: PlayingCard) => !isJoker(card) && card.rank === '2'
  const { strengths } = worked(state, seat)
  const isFree = hand.some((held) => !isWinded(held)) && count < lanes.length
  const inLanes = inPlay(player)
  return [
    +(count === 1), +(count === 2), +(count === 3), +(count > 3),
    sum(mine.map(({ attack }) => clip(attack))), sum(mine.map(({ defense }) => clip(defense))), clip(most(mine.map(({ attack }) => attack))), clip(count > 0 ? Math.min(...mine.map(({ defense }) => defense)) : 0),
    inLanes.filter(isCard(isJoker)).length, inLanes.filter(isCard((card) => !isJoker(card) && card.rank === 'A')).length, inLanes.filter(isCard(isTwo)).length,
    targets.length > 0 ? sum(targets.map((two) => most(mine.map((one) => chance(one, two))))) / targets.length : 0,
    count > 0 ? mine.filter(({ isKnown }) => isKnown).length / count : 0,
    Math.min(8, hand.length) / 4, sum(strengths.slice(0, 3)) / 30, hand.filter(isCard(isJoker)).length, hand.filter(isCard(isTwo)).length, +(hand.length === 0), +isFree, hand.filter(isWinded).length,
    Math.min(10, deck.length) / 10, +(deck.length === 0),
    mine.filter((one) => one.isFrozen).length, sum(mine.map(({ shield }) => Math.min(10, shield) / 5)), inLanes.filter(({ marks }) => marks?.burning).length,
    inLanes.filter(({ marks }) => marks?.effects?.some(({ forces }) => forces)).length,
    manaHeld(mana) / 4, mana.white / 4, slots.filter((key) => key !== null).length, inLanes.filter(({ marks }) => marks?.armed || marks?.lamb).length, +(count > 0 && mine.every((one) => one.isFrozen)),
    +isTurn, isTurn ? threat : 0, isTurn && isLast ? threat : 0, isTurn ? 0 : threat, !isTurn && isLast ? threat : 0, +(isTurn && count === 1), +(isTurn && isFree),
  ]
}

/** Everything in `LOOKS`, for this player and for the other one. */
export function looksOf(state: WarotState, seat: Seat, known: Known): [mine: number[], theirs: number[]] {
  const them = other(seat)
  const [mine, theirs] = [fightersOf(state, seat, known[them]), fightersOf(state, them, known[seat])]
  return [side(state, seat, mine, theirs), side(state, them, theirs, mine)]
}
const squash = (value: number) => 1 / (1 + Math.exp(-value))
/** The chance that this player wins the round, from 0 to 1. */
export function roundChance(state: WarotState, seat: Seat, known: Known): number {
  const [mine, theirs] = looksOf(state, seat, known)
  return squash(opinion(WEIGHTS, mine, theirs) - opinion(WEIGHTS, theirs, mine))
}
/** A very small neural network: a few sums of everything that is looked at, each squeezed, and added up again. */
function opinion({ hidden, out }: { hidden: number[][]; out: number[] }, mine: number[], theirs: number[]): number {
  const count = mine.length
  let total = 0
  for (let h = 0; h < hidden.length; h++) {
    const weights = hidden[h]
    let value = weights[2 * count]
    // Much of it is usually not there at all.
    for (let i = 0; i < count; i++) {
      if (mine[i] !== 0) value += mine[i] * weights[i]
      if (theirs[i] !== 0) value += theirs[i] * weights[count + i]
    }
    total += Math.tanh(value) * out[h]
  }
  return total
}

/** The chance to win the game with so many cards left when a round is over, against somebody with so many. */
export function gameChance(mine: number, theirs: number): number {
  if (mine === 0 || theirs === 0) return mine === theirs ? 0.5 : mine === 0 ? 0 : 1
  return squash(WEIGHTS.game[0] * Math.log(mine / theirs) + (WEIGHTS.game[1] * (mine - theirs)) / 10)
}

/** How much the judgement of the whole game counts next to that of the round. Both together play better than each by itself. */
const BLEND = 0.5
/** So many cards somebody has in the middle of a game. */
const MIDDLE = 20
/** A card out of the game counts for nothing until the next one. */
const cards = ({ deck, hand, lanes }: Player) => deck.length + hand.length + inPlay({ lanes }).length

/**
 * What a position is worth to this player, from 0 to 1: the chance to win the game. Whoever loses a round loses the cards in
 * their hand and in play with it, so it counts how many cards there are and how many of them are still in the deck.
 */
export function worthOf(state: WarotState, seat: Seat, known: Known): number {
  const [me, them] = [state.players[seat], state.players[other(seat)]]
  if (state.phase === 'gameOver') return state.champion === null ? 0.5 : +(state.champion === seat)
  if (state.phase === 'roundEnd') return gameChance(cards(me), cards(them))
  const [mine, theirs] = looksOf(state, seat, known)
  const all = [me, them].map((player) => [cards(player), player.deck.length].flatMap((count) => [count / MIDDLE, Math.log(count + 1)]))
  const [own, rival] = [[...mine, ...all[0]], [...theirs, ...all[1]]]
  const whole = squash(opinion(WEIGHTS.worth, own, rival) - opinion(WEIGHTS.worth, rival, own))
  // The other way to look at it: who wins this round, and what is left of both then.
  const win = squash(opinion(WEIGHTS, mine, theirs) - opinion(WEIGHTS, theirs, mine))
  const split = win * gameChance(cards(me), them.deck.length) + (1 - win) * gameChance(me.deck.length, cards(them))
  return BLEND * whole + (1 - BLEND) * split
}

