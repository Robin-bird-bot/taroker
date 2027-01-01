import type { Brain } from '../../../engine/brains'
import { BOT_KINDS } from '../../../data'
import type { HandId } from '../hands'

/*
 * How well a computer player thinks, and what it likes. All the numbers are in `src/data/bot-archetypes.json`, so that
 * training can change them, and a story can give anybody its own.
 */

/** How well it thinks. */
export interface Skill {
  /** How many hands after the next one it thinks about. */
  ahead: number
  /** How often it imagines the cards that will come. */
  guesses: number
  /** How much it remembers of the cards that have gone by, from 0 to 1. */
  remembers: number
  /** How far off it is when it compares moves, in points. */
  slips: number
  /** How much it plays for the round and not for points, from 0 to 1. For that it has to watch the others. */
  rivals: number
  /** How much its archetype gets in the way of the best move. */
  lean: number
  /** Whether it waits with Tarots until they decide something, and what one is worth to it for later, in points. */
  waits: boolean
  thrift: number
  /** On how many guesses of the table it tries a Tarot before it plays it. With 0 it goes by rules of thumb. */
  tries: number
  /** Whether it imagines at the altar what each Ritual would do for its hand. */
  altar: boolean
  /** So many plays, and as many ways to throw away, get a closer look. */
  looks: number
  /** A Ritual that is usually worth less than this, in points, is not kept for later, so that new ones come. */
  picky: number
}
/** What it likes, each from 0 to 1. One half is neither for nor against. */
export interface Traits {
  risk: number
  discard: number
  attackOthers: number
  ownHand: number
  rituals: number
  protect: number
  groups: number
}
export interface Mind extends Skill {
  name: string
  traits: Traits
  /** What one point is worth, in chances to win a round that is open. */
  point: number
}
const POINT = 0.012

const EVEN: Traits = { risk: 0.5, discard: 0.5, attackOthers: 0.5, ownHand: 0.5, rituals: 0.5, protect: 0.5, groups: 0.5 }
const SHARP: Skill = { ahead: 9, guesses: 40, remembers: 1, slips: 0, rivals: 1, lean: 0.3, waits: true, thrift: 8, tries: 8, altar: true, looks: 6, picky: 7 }

const KINDS = BOT_KINDS.taroker as unknown as { levels: ({ id: string; skill?: Partial<Skill> })[]; archetypes: { id: string; traits?: Partial<Traits> }[] }
/** The numbers behind a name. What is missing is as with the best, and without any leaning. */
export function mindOf({ level, archetype }: Brain): Mind {
  const skill = KINDS.levels.find(({ id }) => id === level)?.skill
  const traits = KINDS.archetypes.find(({ id }) => id === archetype)?.traits
  return { name: `${level} ${archetype}`, ...SHARP, ...skill, point: POINT, traits: { ...EVEN, ...traits } }
}
/** The hands that take some luck, and how big they are next to each other. */
const BIG: Partial<Record<HandId, number>> = { 'royal-flush': 1.5, 'straight-flush': 1.5, 'four-of-a-kind': 1.5, flush: 1, straight: 1, 'full-house': 0.5, 'two-pair': -0.5, pair: -1, 'high-card': -1 }
/** And those that are built up from cards of one rank. */
const GROUPS: Partial<Record<HandId, number>> = { 'four-of-a-kind': 1.5, 'full-house': 1, 'three-of-a-kind': 0.7, flush: -0.5, straight: -0.5 }
/** How much more this player likes a kind of hand than it is worth, in points. Who loves risk goes for flushes and straights. */
export const fondOf = (mind: Mind, hand: HandId) => ((BIG[hand] ?? 0) * bent(mind, 'risk') + (GROUPS[hand] ?? 0) * bent(mind, 'groups')) * 14
export const isFond = (mind: Mind) => bent(mind, 'risk') !== 0 || bent(mind, 'groups') !== 0
/** What a Tarot is worth to keep, next to the usual: those who like attacking, or helping their own hands, spend them more freely on that. */
export const keeps = (mind: Mind, isAttack: boolean) => Math.max(0.2, 1 + bent(mind, 'protect') - 1.4 * bent(mind, isAttack ? 'attackOthers' : 'ownHand'))

/** How a trait bends things, from -1 to 1. */
export const bent = ({ lean, traits }: Mind, trait: keyof Traits) => (traits[trait] - 0.5) * 2 * lean
