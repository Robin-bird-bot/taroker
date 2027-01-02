import { isJoker, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { addEffect, giveShield, isFace, mark, reveal, type Held, type Origin } from './cards'
import type { Cost } from './mana'
import type { Delta, Subject } from './numbers'
import { eachInPlay, withHeld, withPlayer, type Lane, type PerkId, type WarotState } from './state'

/*
 * What each perk does. Adding one means: its words in src/data/warot-perks.json, its id in PERK_IDS and an entry
 * here. If it is something to use, that is an entry in abilities.ts or hand.ts, and if it has to ask something,
 * one in tasks.ts. The turn code, the picks, the bots and the table find it from there.
 */

/** A card that just died. Everyone who died with it is still in play. */
export interface Death {
  seat: Seat
  lane: Lane
  /** The perk, and who may not know that it was on this card. */
  origin: Origin
  /** The card that killed it, in play or in the hand, if a card did. */
  killer?: { seat: Seat; key: string }
}

export interface PerkEffect {
  /** What it adds to the card's own numbers, wherever the card is. */
  numbers?: (card: Subject) => Delta
  /** Added after everything else. */
  last?: (card: Subject) => Delta
  /** What it does, in play, to the card on that side of it. */
  nextToIt?: (side: 'left' | 'right') => Delta | null
  /** What it does, in play, to every other card in play. */
  toOthers?: (card: { isMine: boolean; isSameSuit: boolean }) => Delta | null
  /** What it does to its owner's cards in play while it is in the hand. */
  inHand?: (isSameSuit: boolean) => Delta
  /** Its defense is that of the card next to it, or the lower one of two. */
  linked?: true

  // In a fight.
  /** Attacks go straight past a shield. */
  pierces?: true
  /** Attack it gains against the card it attacks. A shield is not a card. */
  attacking?: (target: { rank: Rank; isChanged: boolean; isStrongest: boolean }) => number
  /** Defense it gains against the card that attacks it. */
  defending?: (attacker: Rank) => number
  /** It uses a card next to the one it attacks: that card's attack as its own, or its defense as the other card's. */
  borrows?: 'attack' | 'defense'
  /** Attacks miss it half the time. */
  dodges?: true
  /** It cannot be killed by an attack from one of these. */
  safeFrom?: Rank[]
  /** The mana from its fights is white. */
  whiteMana?: true
  /** What happens to it after it attacked, or was attacked, if it lives. */
  attacked?: (held: Held) => Held
  wasAttacked?: (held: Held) => Held
  /** What happens to it when it kills a card in a fight, if it lives. */
  killed?: (held: Held) => Held

  /** No spell does anything to it. */
  immune?: true
  /** In play it shows its owner the rival card with the lowest defense, or every one with at least so much attack. */
  watches?: 'weakest' | number

  // Dying.
  /** It never dies while attacking. Losing only marks it. */
  survivesAttacking?: true
  /** If it dies attacking, the card it attacked dies too. */
  takesAlong?: true
  /** When killed it goes back to the hand, as long as it has any attack and defense left. */
  comesBack?: true
  /** Another card of the same player died while this one was in play. */
  friendDied?: (held: Held) => Held
  /** It died. */
  died?: (state: WarotState, death: Death) => WarotState
  /** What it may still do after it was killed: an entry in tasks.ts. */
  will?: 'counter' | 'backup' | 'knight'

  // Other moments.
  /** What happens to the card when it is put in play. */
  enters?: (held: Held) => Held
  /** What it does to other cards when it is put in play: an entry in tasks.ts. */
  arrives?: 'bodyguard' | 'demoralizing'
  /** What happens to it when its owner's turn begins, in play or in the hand. The hand skips the first turn of a round. */
  turnInPlay?: (held: Held) => Held
  turnInHand?: (held: Held) => Held
  /** What may follow its attack: another one of its own if it killed, or one by a number card. */
  follows?: 'relentless' | 'commander'
  /** What a 2 gives to the card it becomes. */
  changes?: (state: WarotState, two: { seat: Seat; key: string; origin: Origin }) => WarotState
  /** Two cards come up, and its owner picks the one the 2 becomes. */
  choosesChange?: true
  /** Changing the 2 does not take the turn. */
  changesFree?: true
  /** Something to use it for while it is in play: an entry in `ABILITIES`. */
  ability?: string
  /** Something to use it for from the hand: an entry in `HAND_USES`. */
  handUse?: 'ranged' | 'subterfuge' | 'shield-pack'
}

const always = (attack: number, defense: number) => (): Delta => [attack, defense]
/** The bonus is over, and it stays face up. */
const spring = (held: Held) => reveal(mark(held, { sprung: true }))
/** How much a Queen in the hand adds, and how much more for her own suit. */
const royal = (isSameSuit: boolean) => (isSameSuit ? 2 : 1)

export const PERKS: Record<PerkId, PerkEffect> = {
  strong: { numbers: always(2, 0) },
  bloodthirsty: { numbers: always(4, -2) },
  'glass-cannon': { last: ({ defense }) => [defense, -defense] },
  'armor-piercing': { pierces: true },
  'rallying-cry': { died: (state, { seat, origin }) => withPlayer(state, seat, { rally: { ...origin, now: false } }) },
  mine: { ability: 'mine' },
  ranged: { handUse: 'ranged' },
  ambush: { numbers: ({ held }) => [held.marks?.sprung ? 0 : 3, 0], attacked: spring },
  revolutionary: { attacking: ({ rank }) => (isFace(rank) ? 6 : 0) },
  hunter: { watches: 'weakest' },

  sturdy: { numbers: always(0, 2) },
  hefty: { numbers: always(-2, 4) },
  shield: { numbers: always(0, -5), enters: (held) => giveShield(held, 5) },
  guardian: {
    died: (state, { seat, lane, origin }) => eachInPlay(state, seat, (held, at) => (at === lane ? held : giveShield(held, 3, origin))),
  },
  bolster: { nextToIt: () => [0, 2] },
  tank: { numbers: ({ held }) => [held.marks?.shield ?? 0, 0] },
  linked: { linked: true },
  bodyguard: { arrives: 'bodyguard' },
  trap: { numbers: ({ held }) => [0, held.marks?.sprung ? -5 : 5], wasAttacked: spring },
  unyielding: { defending: (rank) => (isFace(rank) ? 6 : 0) },
  doomsayer: { watches: 13 },

  curse: { died: (state, { killer, origin }) => (killer ? withHeld(state, killer.seat, killer.key, (held) => addEffect(held, { ...origin, attack: -4, defense: 0 })) : state) },
  transmute: { whiteMana: true },
  'lash-out': { ability: 'lash-out' },
  counter: { will: 'counter' },
  backup: { will: 'backup' },
  shapeshifter: { ability: 'shapeshifter' },
  trickster: { borrows: 'defense' },
  theft: { borrows: 'attack' },
  'shrug-off': { immune: true },
  'mage-hunter': { attacking: ({ isChanged }) => (isChanged ? 6 : 0) },
  spellsword: { numbers: ({ owner }) => [owner.sparks ? 4 : 0, 0] },

  scout: { survivesAttacking: true, numbers: ({ held: { marks } }) => [-(marks?.losses ?? 0), -2 * (marks?.losses ?? 0)] },
  infinite: { comesBack: true, numbers: ({ held: { marks } }) => [-2 * (marks?.deaths ?? 0), -2 * (marks?.deaths ?? 0)] },
  overcharge: {
    numbers: ({ held }) => [held.marks?.charge === -1 ? -3 : 3, 0],
    turnInPlay: (held) => mark(held, { charge: held.marks?.charge === 1 ? -1 : 1 }),
  },
  necromancer: { ability: 'necromancer' },
  leech: {
    numbers({ owner, lane }) {
      const right = lane === null ? null : owner.lanes[lane + 1]
      return right && !isJoker(right.card) ? [3, 0] : [0, 0]
    },
    nextToIt: (side) => (side === 'right' ? [0, -2] : null),
  },
  avenger: {
    numbers: ({ held }) => [held.marks?.avenged ?? 0, 0],
    friendDied: (held) => mark(held, { avenged: (held.marks?.avenged ?? 0) + 1 }),
  },
  'warm-up': {
    numbers: ({ held }) => [held.marks?.warmth ?? 0, -(held.marks?.warmth ?? 0)],
    turnInHand: (held) => mark(held, { warmth: (held.marks?.warmth ?? 0) + 1 }),
  },
  manic: { numbers: ({ owner }) => [owner.mana.white, 0] },
  lamb: { ability: 'lamb' },
  'sore-loser': { numbers: ({ owner }) => [owner.sore ? 5 : 0, 0] },
  parry: { attacking: ({ isStrongest }) => (isStrongest ? 3 : 0) },

  kamikaze: { takesAlong: true },
  cautious: { safeFrom: ['8', '9', '10'] },
  subterfuge: { handUse: 'subterfuge' },
  poisoner: { died: (state, { killer, origin }) => (killer ? withHeld(state, killer.seat, killer.key, (held) => addEffect(held, { ...origin, attack: 0, defense: -6 })) : state) },

  relentless: { follows: 'relentless' },
  commander: { follows: 'commander' },
  devouring: { ability: 'devouring' },
  sanguine: {
    numbers: ({ held }) => [held.marks?.kills ?? 0, -(held.marks?.kills ?? 0)],
    killed: (held) => mark(held, { kills: (held.marks?.kills ?? 0) + 1 }),
  },

  inspiring: { inHand: (isSameSuit) => [royal(isSameSuit), 0] },
  beloved: { inHand: (isSameSuit) => [0, royal(isSameSuit)] },
  demoralizing: { arrives: 'demoralizing' },
  knight: { will: 'knight' },

  mighty: { ability: 'mighty' },
  supportive: { numbers: always(-3, 0), toOthers: ({ isMine }) => (isMine ? [0, 2] : null) },
  organize: { ability: 'organize' },
  tyrant: { numbers: always(1, 0), toOthers: ({ isSameSuit }) => (isSameSuit ? [-1, 0] : null) },

  surprise: { changes: (state, { seat, key, origin }) => withHeld(state, seat, key, (held) => addEffect(held, { ...origin, attack: 2, defense: 0, turns: 2 })) },
  prepared: { changes: (state, { seat, key, origin }) => withHeld(state, seat, key, (held) => giveShield(held, 5, origin)) },
  intel: { choosesChange: true },
  'swift-shift': { changesFree: true },

  'time-bomb': { ability: 'time-bomb' },
  taunt: { ability: 'taunt' },
  slippery: { dodges: true },
  'shield-pack': { handUse: 'shield-pack' },
}

/** What the Commander pays for each number card, and the Knight for a Queen. */
export const COMMAND_COST: Cost = { blue: 1 }
export const KNIGHT_COST: Cost = { blue: 2 }
