import { isJoker } from '../../engine/cards'
import { mark, type Held, type Origin } from './cards'
import type { Delta, Subject } from './numbers'
import { eachInPlay, withLane, withPlayer, type Lane, type PerkId, type WarotState } from './state'
import type { Seat } from '../../engine/turns'

/*
 * What each perk does. Adding one means: its words in src/data/warot-perks.json, its id in PERK_IDS and an entry
 * here. The turn code, the picks, the bots and the table find it from there.
 */

/** A card that just died. Everyone who died with it is still in play. */
export interface Death {
  seat: Seat
  lane: Lane
  /** The perk, and who may not know that it was on this card. */
  origin: Origin
  /** The card in play that killed it, if there was one. */
  killer?: { seat: Seat; lane: Lane }
}

export interface PerkEffect {
  /** What it adds to the card's own numbers, wherever the card is. */
  numbers?: (card: Subject) => Delta
  /** Added after everything else. */
  last?: (card: Subject) => Delta
  /** What it does, in play, to the card on that side of it. */
  nextToIt?: (side: 'left' | 'right') => Delta | null
  /** Attacks go straight past a shield. */
  pierces?: true
  /** The mana from its fights is white. */
  whiteMana?: true
  /** It never dies while attacking. Losing only marks it. */
  survivesAttacking?: true
  /** When killed it goes back to the hand, as long as it has any attack and defense left. */
  comesBack?: true
  /** Something to use it for while it is in play: an entry in `ABILITIES`. */
  ability?: string
  /** What happens to the card when it is put in play. */
  enters?: (held: Held) => Held
  /** What happens to it when its owner's turn begins, in play or in the hand. The hand skips the first turn of a round. */
  turnInPlay?: (held: Held) => Held
  turnInHand?: (held: Held) => Held
  /** Another card of the same player died while this one was in play. */
  friendDied?: (held: Held) => Held
  /** It died. */
  died?: (state: WarotState, death: Death) => WarotState
}

const always = (attack: number, defense: number) => (): Delta => [attack, defense]

/** A shield in front of a card. A lower one never replaces a higher one. */
const giveShield = (held: Held, shield: number, shieldFrom?: Origin) =>
  (held.marks?.shield ?? 0) >= shield ? held : mark(held, { shield, shieldFrom })

export const PERKS: Record<PerkId, PerkEffect> = {
  strong: { numbers: always(2, 0) },
  bloodthirsty: { numbers: always(4, -2) },
  'glass-cannon': { last: ({ defense }) => [defense, -defense] },
  'armor-piercing': { pierces: true },
  'rallying-cry': { died: (state, { seat, origin }) => withPlayer(state, seat, { rally: { ...origin, now: false } }) },
  mine: { ability: 'mine' },

  sturdy: { numbers: always(0, 2) },
  hefty: { numbers: always(-2, 4) },
  shield: { numbers: always(0, -5), enters: (held) => giveShield(held, 5) },
  guardian: {
    died: (state, { seat, lane, origin }) => eachInPlay(state, seat, (held, at) => (at === lane ? held : giveShield(held, 3, origin))),
  },
  bolster: { nextToIt: () => [0, 2] },

  curse: {
    died(state, { killer, origin }) {
      const held = killer && state.players[killer.seat].lanes[killer.lane]
      return held ? withLane(state, killer.seat, killer.lane, mark(held, { curses: [...(held.marks?.curses ?? []), origin] })) : state
    },
  },
  transmute: { whiteMana: true },
  'lash-out': { ability: 'lash-out' },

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
}
