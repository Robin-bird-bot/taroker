import type { Rank } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { Held, Origin } from './cards'
import type { LogEntry, Shown } from './log'
import type { Numbers } from './numbers'
import type { Aim } from './uses'

export const DECK_SIZE = 30
export const HAND_SIZE = 7
/** How many lanes everyone has. A Tarot can add one on the right. */
export const LANES = 3
/** Once both decks and hands are empty, this many turns in a row without a card dying end the round. */
export const QUIET_TURNS = 10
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
  // For one, two or three ranks from 4 to 10.
  'strong', 'bloodthirsty', 'glass-cannon', 'armor-piercing', 'rallying-cry', 'mine', 'ranged', 'ambush', 'revolutionary',
  'sturdy', 'hefty', 'shield', 'guardian', 'bolster', 'tank', 'linked', 'bodyguard', 'trap', 'unyielding',
  'curse', 'transmute', 'lash-out', 'counter', 'backup', 'shapeshifter', 'trickster', 'theft', 'mage-hunter',
  'scout', 'infinite', 'overcharge', 'necromancer', 'leech', 'avenger', 'warm-up', 'manic', 'lamb', 'sore-loser',
  // For one rank: Ace, Jack, Queen, King, 2 and 3.
  'kamikaze', 'cautious', 'subterfuge', 'poisoner',
  'relentless', 'commander', 'devouring', 'sanguine',
  'inspiring', 'beloved', 'demoralizing', 'knight',
  'mighty', 'supportive', 'organize', 'tyrant',
  'surprise', 'prepared', 'intel', 'swift-shift',
  'time-bomb', 'taunt', 'slippery', 'shield-pack',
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
  /** Your first Tarot, before the first round. */
  | { type: 'pick'; options: Offer[] }
  /** Take one of the cards, put perks on Tarots and delete some, until you say you are ready. `options` is null once a card is taken. */
  | { type: 'arrange'; options: Offer[] | null; attaching: Attaching | null }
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
  /** This player lost the last round. One that nobody won does not count. */
  sore: boolean
  /** This player asks for a draw. The round ends when both do. */
  asksDraw: boolean
  /** What this player still has to do between rounds. */
  todo: Step[]
}

/** Where an attacker is: its lane, the top of the discard pile, the hand, or dead already. */
export type From = Lane | 'lost' | 'hand' | 'dead'
export interface Fight {
  seat: Seat
  lane: From
  target: Lane
  /** Which card attacks from the hand. */
  key?: string
  /** The card that strikes once more after it died, with the numbers it had. */
  ghost?: { held: Held; numbers: Numbers | null }
  /** One of the attacks of Organize. Nothing comes after those. */
  ordered?: true
}
/** What chance decided about a fight, before anything else. */
export interface Chance {
  /** The Fool's luck. */
  roll: number | null
  /** The card next to the one attacked whose numbers a Trickster or a Theft uses. */
  near: Lane | null
  /** A Slippery card got out of the way. */
  missed: boolean
}

/** A card that is about to die. */
export interface Doom {
  seat: Seat
  lane: Lane
  /** The mana the Hanged Man gives for it: red while attacking, blue while defending, white any other way. */
  color: Color
  /** The card that kills it, in play or in the hand. A bomb or a Tarot is not a card. */
  killer?: { seat: Seat; key: string }
  /** Its owner has said whether a Lamb dies for it. */
  asked?: true
  /** This is the Lamb, and that is the lane of the card it saves. */
  instead?: Lane
}
/** What makes cards die. It is finished once everyone has said whether a Lamb takes their place. */
export type Cause =
  | { by: 'fight'; move: Fight; chance: Chance; tie?: 'stay' | 'die' }
  | { by: 'lash-out'; seat: Seat; lane: Lane; target: Lane }
  | { by: 'death'; seat: Seat; lane: Lane }
  | { by: 'bomb'; seat: Seat; perk: Perk }

/**
 * What still has to happen, one thing after another. Some of them stop to ask something. What each one does is
 * in tasks.ts.
 */
export type Task =
  | { do: 'die'; dooms: Doom[]; cause: Cause }
  /** What a card may still do after it was killed. */
  | { do: 'counter'; seat: Seat; lane: Lane; perk: Perk; ghost: NonNullable<Fight['ghost']> }
  | { do: 'backup'; seat: Seat; lane: Lane; perk: Perk }
  | { do: 'knight'; seat: Seat; perk: Perk }
  /** What a card does when it is put in play. */
  | { do: 'bodyguard' | 'demoralizing'; seat: Seat; key: string; perk: Perk }
  /** What an attack may be followed by. `first` is the card it was aimed at. */
  | { do: 'relentless'; seat: Seat; key: string; perk: Perk }
  | { do: 'commander'; seat: Seat; jack: string; first: string; perk: Perk; sent?: Lane }
  /** What a card in play is used for. */
  | { do: 'shapeshifter' | 'devouring'; seat: Seat; lane: Lane; perk: Perk }
  | { do: 'organize'; seat: Seat; cards: { lane: Lane; key: string }[] }
  | { do: 'intel'; seat: Seat; perk: Perk }
  | { do: 'time-bomb'; seat: Seat; key: string }
  /** The Chariot, once at the end of a turn. */
  | { do: 'chariot'; seat: Seat }
  /** The first turn of a round begins, a turn ends, or only the round may be over. */
  | { do: 'firstTurn' | 'endTurn' | 'checkRound' }

/** Something the game is waiting for during a turn. Bots answer the same way people do. */
/** Why nobody won a fight: the attack missed, a Cautious Ace cannot be killed by this card, or a tie. */
export type Spared = 'missed' | 'cautious' | 'tie'

export type Pending =
  /** Equal numbers and colour: the attacker picks whether both cards stay or both die. Both can see them meanwhile. */
  | { type: 'tie'; seat: Seat; fight: Fight; chance: Chance; shown: Shown[] }
  /** Cards are being shown. They turn back over once everyone in `seats` has seen them. */
  | { type: 'look'; seats: Seat[]; why: 'fight' | 'joker' | 'intel'; shown: Shown[]; spared?: Spared }
  /**
   * A perk asks its owner to pick a card, or none if it may be skipped. That can also be during the other
   * player's turn. `about` is the lane of their card that it is about: the one that would die, the one that
   * attacks, or the one that changes. `shown` are the cards that both can see meanwhile.
   */
  | { type: 'choice'; seat: Seat; what: PerkId; on: 'mine' | 'theirs' | 'hand'; about: Lane | null; options: Aim[]; canSkip: boolean; shown: Shown[]; task: Task }
  /** The Chariot: shuffle your cards in play, or not. */
  | { type: 'shuffle'; seat: Seat }
  /** Pick what a Tarot is used on. It has not been paid for yet and can still be cancelled. */
  | { type: 'aim'; seat: Seat; tarot: TarotId }

/**
 * Whoever only looks on, wherever a function asks for whose eyes something is. They have no seat, so everything hidden is
 * somebody else's to them, and they only ever see what lies open to both players.
 */
export const WATCHER: Seat = 2

/** What somebody is doing, for everyone to see. Never what they choose, or how much is left to choose. */
export type Doing = 'fighting' | 'choosing' | 'ready'

export interface WarotState {
  seed: Seed
  players: Player[]
  /** What each of them had before they began to choose. The other one sees only this until the next round begins, and it is gone then. */
  before?: Pick<Player, 'tarots' | 'spare'>[]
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
  /** What happens next, once nothing is pending. */
  tasks: Task[]
  /** Turns in a row without a card dying, since both decks and hands have been empty. -1 while a card died this turn. */
  quiet: number
  /** Who won the round that just ended. Null if both lost their last card together. */
  winner: Seat | null
  /** Who won the game. Null while it goes on, and if it was a draw. */
  champion: Seat | null
  /** How many cards each player had left when this round began, and how many rounds each has won. Only to look at: no rule asks for them. */
  had: number[]
  wins: number[]
  /** This is one round of a tournament. What comes after it is decided in tournament.ts. */
  inTournament?: true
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

/** Where a card is in play. Null when it is not. */
export function laneWith(state: WarotState, seat: Seat, key: string): Lane | null {
  const lane = state.players[seat].lanes.findIndex((held) => held?.key === key)
  return lane < 0 ? null : lane
}
/** Changes one card, in play or in the hand. */
export function withHeld(state: WarotState, seat: Seat, key: string, change: (held: Held) => Held): WarotState {
  const { lanes, hand } = state.players[seat]
  const changed = <T extends Held | null>(held: T) => (held?.key === key ? change(held) : held)
  return withPlayer(state, seat, { lanes: lanes.map(changed), hand: hand.map(changed) as Held[] })
}
/** Does these before anything else that still has to happen. */
export const first = (state: WarotState, ...tasks: Task[]): WarotState => ({ ...state, tasks: [...tasks, ...state.tasks] })
/** Lanes with a card in them. */
export const filled = ({ lanes }: Pick<Player, 'lanes'>): Lane[] => lanes.flatMap((held, lane) => (held ? [lane] : []))
/** The lanes of a player that can be attacked: only where a card taunts, if one does. */
export function openLanes(player: Pick<Player, 'lanes'>): Lane[] {
  const all = filled(player)
  const taunting = all.filter((lane) => player.lanes[lane]!.marks?.taunting)
  return taunting.length > 0 ? taunting : all
}
/** How many ends of this player's turns something has to last, to work for that many more turns of theirs. */
export const forTurns = (state: WarotState, seat: Seat, turns: number) => turns + (state.turn === seat && state.players[seat].begun ? 1 : 0)
