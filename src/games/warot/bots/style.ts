import { BOT_KINDS, PERKS as PERK_TEXTS } from '../../../data'
import { isJoker } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { strength } from '../cards'
import { manaHeld } from '../mana'
import type { WarotAction } from '../rules'
import { inPlay, type WarotState } from '../state'
import type { Guess } from './imagine'
import type { Memory } from './memory'

/*
 * What a computer player likes to do. An archetype is a list of traits, each a number from 0 to 1, in
 * src/data/bot-archetypes.json. 0.5 is somebody who does not care either way. A trait makes some kinds of moves look a little
 * better than they are, or a little worse. How much that counts depends on the level: see `bends` in mind.ts.
 */

/** In a round. */
const IN_A_ROUND = ['attack', 'draw', 'build', 'holdBack', 'protect', 'hunt', 'risk', 'saveMana'] as const
/** Between rounds: how freely gems are spent, how often a pouch is empty, how much it wants what others must not get, and what it collects. */
const BETWEEN = ['spendGems', 'bluff', 'goForLeader', 'swords', 'cups', 'wands', 'pentagrams', 'spells', 'items', 'cards'] as const
export const TRAITS = [...IN_A_ROUND, ...BETWEEN] as const
export type Trait = (typeof TRAITS)[number]
export type Traits = Partial<Record<Trait, number>>

/** What the archetype of a computer player is like. Anything that is not said is in the middle. */
export function traitsOf({ brain, traits }: Pick<Memory, 'brain' | 'traits'>): Traits {
  if (traits) return traits
  const kind = BOT_KINDS.warot.archetypes.find(({ id }) => id === brain?.archetype)
  return (kind as { traits?: Traits } | undefined)?.traits ?? {}
}
/** The same traits with everything closer to the middle. */
export const softened = (traits: Traits, much: number): Traits => (much === 1 ? traits : Object.fromEntries(Object.entries(traits).map(([trait, value]) => [trait, 0.5 + (value - 0.5) * much])))
/** From -1, would rather not, to 1, would love to. */
export const leaning = (traits: Traits, trait: Trait) => 2 * (traits[trait] ?? 0.5) - 1

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const mean = (values: number[]) => sum(values) / values.length
/** How much of what somebody has in play the other one can tell, strong cards more than weak ones. */
const shown = (state: WarotState, seat: Seat, known: Guess['known']) =>
  sum(inPlay(state.players[seat]).filter(({ key, marks }) => marks?.glowing || marks?.revealed || known[1 - seat].includes(key)).map(({ card }) => (isJoker(card) ? 0.3 : card.rank === 'A' ? 1 : strength(card.rank) / 13)))
export const alive = ({ players }: WarotState, seat: Seat) => players[seat].deck.length + players[seat].hand.length + inPlay(players[seat]).length
const isHit = ({ type }: WarotAction) => type === 'attack' || type === 'crack'

/**
 * How much somebody likes a move, next to what it is worth: about -1 to 1. It only looks at what came of it, in every guess,
 * and not at what was used.
 */
export function charm(traits: Traits, seat: Seat, action: WarotAction, before: Guess[], afters: Guess[], worths: number[]): number {
  const like = (trait: Trait) => leaning(traits, trait)
  let total = isHit(action) ? like('attack') : action.type === 'draw' ? like('draw') : action.type === 'play' ? like('build') : 0
  const counts = (trait: Trait, change: (before: Guess, after: Guess) => number) => {
    const much = like(trait)
    if (much) total += much * mean(afters.map((after, i) => change(before[i] ?? before[0], after)))
  }
  const isOver = ({ state }: Guess) => state.phase !== 'playing'
  counts('holdBack', (was, now) => (isOver(now) ? 0 : shown(was.state, seat, was.known) - shown(now.state, seat, now.known)))
  counts('protect', (was, now) => Math.max(-3, alive(now.state, seat) - alive(was.state, seat)))
  counts('hunt', (was, now) => Math.min(3, alive(was.state, 1 - seat) - alive(now.state, 1 - seat)))
  counts('saveMana', (was, now) => (isOver(now) ? 0 : (manaHeld(now.state.players[seat].mana) - manaHeld(was.state.players[seat].mana)) / 2))
  if (like('risk')) {
    const usual = mean(worths)
    total += like('risk') * Math.min(1, 12 * Math.sqrt(mean(worths.map((worth) => (worth - usual) ** 2))))
  }
  return total
}

const SUITS = new Map(PERK_TEXTS.map(({ id, suit }) => [id as string, suit as Trait]))
/** How much more something is worth to somebody who collects it: nothing more, or up to so much. */
const COLLECTS = 0.6
export const collects = (traits: Traits, what: Trait) => 1 + COLLECTS * leaning(traits, what)
export const collectsPerk = (traits: Traits, perk: string) => collects(traits, SUITS.get(perk) ?? 'cards')
