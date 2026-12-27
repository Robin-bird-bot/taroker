import type { Rank } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { Held, Origin } from './cards'
import type { LogEntry, Shown } from './log'

export const DECK_SIZE = 30
export const HAND_SIZE = 7
/** How many lanes everyone has. A Tarot can add one on the right. */
export const LANES = 3
/** How many cards each player puts down before the first turn, however many lanes they have. */
export const OPENING_CARDS = 3
/** How many Tarots a player can have. With one more, one has to be deleted before the game goes on. */
export const MAX_TAROTS = 3
/** Which of a player's lanes: 0 is the one on the left. */
export type Lane = number

/** The Tarots in the game. Wheel of Fortune and the Hierophant need coins and items, which come later. */
export const TAROT_IDS = [
  'fool', 'magician', 'high-priestess', 'empress', 'emperor', 'lovers', 'chariot', 'strength', 'hermit', 'justice',
  'hanged-man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world',
] as const
export type TarotId = (typeof TAROT_IDS)[number]

/** The perks in the game. Their words are in src/data/warot-perks.json, what they do is in perks.ts. */
export const PERK_IDS = [
  'strong', 'bloodthirsty', 'glass-cannon', 'armor-piercing', 'rallying-cry', 'mine',
  'sturdy', 'hefty', 'shield', 'guardian', 'bolster',
  'curse', 'transmute', 'lash-out',
  'scout', 'infinite', 'overcharge', 'necromancer', 'leech', 'avenger', 'warm-up', 'manic',
] as const
export type PerkId = (typeof PERK_IDS)[number]

/** One perk card. It changes every card of its owner with one of these ranks, once it is on a Tarot. */
export interface Perk {
  key: string
  id: PerkId
  ranks: Rank[]
}
/** A Tarot a player has, and what is in each of its slots. */
export interface OwnedTarot {
  id: TarotId
  perks: (Perk | null)[]
}

export const COLORS = ['red', 'blue', 'white'] as const
export type Color = (typeof COLORS)[number]
export type Mana = Record<Color, number>

/** A card to pick between rounds. */
export type Offer = { tarot: TarotId } | { perk: Perk }

/** Something a player has to do between rounds. Everyone does theirs in the order of `STEPS`. */
export type Step =
  /** Temperance: take a card back from your discard pile. */
  | { type: 'takeBack' }
  /** Judgement: look at the top of the other deck, and discard one card or none. */
  | { type: 'judge' }
  | { type: 'pick'; options: Offer[] }
  /** Put perks on Tarots and delete some, until you say you are ready. */
  | { type: 'arrange'; attaching: Attaching | null }
  /** The loser of a round picks who goes first in the next. */
  | { type: 'first' }
export const STEPS = ['takeBack', 'judge', 'pick', 'arrange', 'first'] as const

/** A perk on its way to a slot, while its owner still has something to decide about it. */
export interface Attaching {
  perk: string
  tarot: TarotId
  slot: number
  /** Ranks that another perk already has, one at a time. Whichever perk is not picked loses that rank. */
  asks: { rank: Rank; old: string }[]
  /** What was picked for the first of them. */
  answers: ('old' | 'new')[]
}

export interface Player {
  name: string
  /** The draw pile, top first. */
  deck: Held[]
  hand: Held[]
  lanes: (Held | null)[]
  /** Cards lost for good, newest last. Everyone can see them, apart from one that was Hidden this round. */
  lost: Held[]
  tarots: OwnedTarot[]
  /** Perks that are not on a Tarot. */
  spare: Perk[]
  mana: Mana
  /** The lane the Tower picked for this round. */
  tower: Lane | null
  /** Perks and Tarots that work once per turn, and did. */
  used: string[]
  /** Has this player had a turn this round? */
  begun: boolean
  /** A Rallying Cry: waiting for this player's next turn, or working during this one. */
  rally: (Origin & { now: boolean }) | null
  /** What this player still has to do between rounds. */
  todo: Step[]
}

export interface Fight {
  seat: Seat
  /** The attacker's lane, or the top of the discard pile. */
  lane: Lane | 'lost'
  target: Lane
}

/** Something the game is waiting for during a turn. Bots answer the same way people do. */
export type Pending =
  /** Equal numbers and colour: the attacker picks whether both cards stay or both die. Both can see them meanwhile. */
  | { type: 'tie'; seat: Seat; fight: Fight; roll: number | null; shown: Shown[] }
  /**
   * Cards are being shown. They turn back over once everyone in `seats` has seen them. Then the turn is over,
   * unless the card says otherwise. `fight` is there when they fought.
   */
  | { type: 'look'; seats: Seat[]; fight?: Fight; joker?: true; shown: Shown[]; next: 'endTurn' | 'goOn' | 'shuffle' }
  /** The Chariot: shuffle your cards in play, or not. */
  | { type: 'shuffle'; seat: Seat }
  /** Pick what a Tarot is used on. It has not been paid for yet and can still be cancelled. */
  | { type: 'aim'; seat: Seat; tarot: TarotId }

export interface WarotState {
  seed: Seed
  players: Player[]
  /** 0 before the first round. */
  round: number
  /** between: picking and attaching, before the first round and after each one. placing: both put down their opening cards. */
  phase: 'between' | 'placing' | 'playing' | 'roundEnd' | 'gameOver'
  /** How many opening cards each player puts down: 3, or all they have if that is fewer. */
  opening: number[]
  turn: Seat
  /** Turns taken in the whole game. */
  turns: number
  /** Perks made so far, so that each gets its own key. */
  made: number
  pending: Pending | null
  /** Who won the round that just ended. Null if both lost their last card together. */
  winner: Seat | null
  /** Who won the game. Null while it goes on, and if it was a draw. */
  champion: Seat | null
  log: LogEntry[]
}

export const other = (seat: Seat): Seat => 1 - seat
export const inPlay = (player: Pick<Player, 'lanes'>) => player.lanes.filter((held) => held !== null)
export const hasTarot = (player: Pick<Player, 'tarots'>, id: TarotId) => player.tarots.some((tarot) => tarot.id === id)

/** A copy of the state with one player changed. */
export const withPlayer = (state: WarotState, seat: Seat, change: Partial<Player>): WarotState => ({
  ...state,
  players: state.players.map((player, i) => (i === seat ? { ...player, ...change } : player)),
})

/** Puts a card in a lane, or empties it. */
export const withLane = (state: WarotState, seat: Seat, lane: Lane, held: Held | null): WarotState =>
  withPlayer(state, seat, { lanes: state.players[seat].lanes.map((old, i) => (i === lane ? held : old)) })

/** Changes every card a player has in play. */
export const eachInPlay = (state: WarotState, seat: Seat, change: (held: Held, lane: Lane) => Held): WarotState =>
  withPlayer(state, seat, { lanes: state.players[seat].lanes.map((held, lane) => held && change(held, lane)) })

export const note = (state: WarotState, ...entries: LogEntry[]): WarotState => ({ ...state, log: [...state.log, ...entries] })
