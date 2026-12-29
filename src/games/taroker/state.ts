import type { Rank, Suit } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { TableCard } from './cards'
import type { ConstellationId } from './constellations'
import type { Arrangement, HandId } from './hands'
import type { HandScore } from './scoring'
import type { Task } from './tasks'
import type { Theme, ThemedId } from './themes'

/** The ordinary 22, in number order. What each Tarot does is in `tarots/`. */
export const TAROT_IDS = [
  'fool', 'magician', 'high-priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel-of-fortune',
  'justice', 'hanged-man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world',
] as const
export type MajorId = (typeof TAROT_IDS)[number]
/** Which Tarot it is, wherever it is and whoever has it. */
export type TarotId = MajorId | ThemedId
/**
 * One Tarot card. A deck has two of each of the ordinary ones, and a player can hold both, so the second is called
 * "sun#2". Tome of Secrets makes copies, which are called "sun~41" and belong to no deck.
 */
export type HeldTarot = TarotId | `${TarotId}#${number}` | `${TarotId}~${number}`
export const tarotOf = (held: HeldTarot) => held.split(/[#~]/)[0] as TarotId
export const isCopy = (held: HeldTarot) => held.includes('~')

/** A Ritual's number in `taroker-rituals.json`. What each does is in `rituals/`. */
export type RitualId = number

export const HAND_SIZE = 7
export const HANDS_PER_ROUND = 3
export const DISCARDS_PER_ROUND = 2
export const WINS_NEEDED = 3
export const FIRST_TAROTS = 3
export const TAROTS_PER_ROUND = 1
/** The most Rituals in play at once, counting Sigils from earlier rounds. */
export const ALTAR_PLACES = 3
/** How many may be in play in this round: 1 in the first round of a game, then 2, then 3. */
export const placesIn = ({ round }: Pick<TarokerState, 'round'>) => Math.min(round, ALTAR_PLACES)
/** At the start of a round everyone draws Rituals until they hold this many: fewer after a win, which includes the first round. */
export const RITUALS_AFTER_WIN = 3
export const RITUALS_OTHERWISE = 5

/** A Tarot lying on a hand. */
export interface Attached {
  tarot: TarotId
  /** Which card it is, so that this very one goes back to its deck. */
  held: HeldTarot
  /** Who played it. */
  by: Seat
  /** The Devil's burning face cards. They are not part of the poker hand. */
  cards: TableCard[]
  /** When it was played. Later is higher, for the whole game. */
  at: number
  /** Sigil of War: what it would add is taken away instead. */
  war?: true
}
/** A hand on the table. Its score is always worked out fresh, because later cards can change it. */
export interface PlayedHand extends Arrangement {
  tarots: Attached[]
  /** How many cards it was played with. Card powers can add one or take one out. */
  size: number
  /** Played right after another hand of the same player, with no discard in between. */
  follows?: true
  /** Relic of Shadows. Only its player knows what it is, until the round ends. */
  faceDown?: true
}

/** A Ritual at work, with what was picked for it. */
export interface Work {
  id: RitualId
  ranks?: Rank[]
  suits?: Suit[]
}
/** A Ritual in play. */
export interface Active extends Work {
  /** Tome of Morphing: the Potion it copies. */
  copies?: RitualId
  /** The Tome or Potion attached to a Sigil. */
  with?: Active
  /** Linen Wraps are around this Relic, so it stays for one more round. */
  wrapped?: true
  /** What it does once a round has been done. */
  isSpent?: true
  /** It has been shown to everyone, but does nothing yet: Rituals start player by player. */
  waits?: true
}
/** A Ritual on the altar. It can still be taken back. */
export interface Placed {
  id: RitualId
  /** The Tome or Potion attached to a Sigil. */
  with?: RitualId
  wrapped?: true
  /** The Specialty that found it. */
  via?: RitualId
}

/** A player who is choosing Rituals. Nobody else sees any of it until everyone is ready. */
export interface Choosing {
  /** What lies on their altar. */
  altar: Placed[]
  /** They have begun, and wait for the others. */
  isReady: boolean
  /** How things were when they started to choose, which is all that the others are told. */
  before: { active: Active[]; rituals: number }
}

/** A Burden that a player has. It goes by the name of its theme. */
export interface Burden {
  id: Theme
  /** It loses one after every round, and is gone without any. */
  stacks: number
  /** Sanguine: the suit it wants. */
  suit?: Suit
}

export interface Player {
  name: string
  /** Rounds won. */
  wins: number
  /** The Constellations of those rounds, oldest first. */
  constellations: ConstellationId[]
  /** In the order they keep it in. For some Burdens it matters which cards are beside each other. */
  hand: TableCard[]
  draw: TableCard[]
  /** Cards discarded this round, newest last. Cards played this round are in `played`. */
  discards: TableCard[]
  played: PlayedHand[]
  handsLeft: number
  /** Discard turns left. One turn discards any number of cards. */
  discardsLeft: number
  /** Cards to draw on top of a normal hand when their next turn starts. */
  extraDraws: number
  /** The Tarots they hold. */
  tarots: HeldTarot[]
  /** The themes in their Tarot deck. Null until they have chosen, at the start of the game. */
  themes: Theme[] | null
  tarotDeck: HeldTarot[]
  /** Tarots used this round. They go back in the deck when it ends. */
  usedTarots: HeldTarot[]

  /** From the start of a round until everyone is ready. Null for someone who is not in the round. */
  choosing: Choosing | null
  /** The Rituals they hold. */
  rituals: RitualId[]
  ritualDeck: RitualId[]
  /** Rituals that have been used or thrown away, newest last. Shuffled into a new deck when that runs out. */
  usedRituals: RitualId[]
  /** Rituals in play, in the order they were played. */
  active: Active[]
  burdens: Burden[]
  /** Burdens on their way, from the Tarots they played this round. */
  owed: Pick<Burden, 'id' | 'stacks'>[]
  /** Points that belong to the player and not to a hand, by the Ritual that gave them. */
  gains: { ritual: RitualId; points: number }[]
  /** Suits and ranks that are out of their deck for the whole game. */
  gone: { suits: Suit[]; ranks: Rank[] }
  /** Cards nobody can draw this round: those that are gone, and those that were eaten. */
  away: TableCard[]
  /** Cards from their hand, by name, that stay with them for the next round. */
  kept: string[]
  /** Turns they have started this round. */
  turns: number
  /** What they used their last turn for. */
  lastTurn: 'hand' | 'discard' | null
}

/** What a pending choice picks from. The options are the names or numbers of those things. */
export type PickOf =
  | 'ranks' | 'suits' | 'players' | 'tarots' | 'rituals' | 'constellations'
  /** Cards in your hand. */
  | 'hand'
  /** Cards from your draw pile. */
  | 'deck'
  /** Where the next card comes from: "discards" or "draw". */
  | 'pile'

/** A choice the game is waiting for. It stops until `seat` answers. */
export type Pending =
  /** Some cards from the top of `from`'s draw pile. Keep exactly one of them, or discard any number. */
  | { type: 'cards'; tarot: TarotId; seat: Seat; from: Seat; count: number; pick: 'keep-one' | 'discard-any' }
  /** A rank the player holds. */
  | { type: 'rank'; tarot: TarotId; seat: Seat }
  /** What a Ritual asks. `min` to `max` of the options, each once. For some, the order counts. */
  | { type: 'pick'; ritual: RitualId; seat: Seat; of: PickOf; options: string[]; min: number; max: number; from?: Seat }

/** A hand on the table, with its score as it is now. */
export type TableHand = HandScore & Omit<PlayedHand, keyof Arrangement>

/** Something a Ritual did, or something done with one. */
export interface RitualNote {
  type: 'ritual'
  round: number
  seat: Seat
  ritual: RitualId
  /**
   * - `placed`: it came into play
   * - `away`: a Sigil was thrown away
   * - `back`: it went back to its player's hand, because it had nothing to do
   * - `opened`: Relic of Chance was used up. What it plays comes after this
   * - `chose`: something was picked for it, by its player or by chance
   * - `gave`: it drew cards or Tarots, or gave points
   * - `power`: its player used it
   */
  did: 'placed' | 'away' | 'back' | 'opened' | 'chose' | 'gave' | 'power'
  with?: RitualId
  wrapped?: true
  via?: RitualId
  ranks?: Rank[]
  suits?: Suit[]
  constellation?: ConstellationId
  /** The other player it was about. */
  at?: Seat
  points?: number
  tarots?: number
  /** How many playing cards moved because of it. */
  cards?: number
  /** Card powers: the card or Tarot on the table it was used on, by its place in that hand. */
  on?: Spot
  /** Tome of Attraction: which of your own hands the card went to. */
  to?: number
  /** The card that came off the table, and the one that took its place. */
  took?: TableCard
  put?: TableCard
  /** The Tarot that was taken off a hand. */
  tarot?: TarotId
  /** What only its player may know. */
  own?: { cards?: TableCard[]; tarot?: TarotId }
}
/** What became of a Burden. `got` says how many stacks were added. After `faded` it has one less than before. */
export interface BurdenNote {
  type: 'burden'
  round: number
  seat: Seat
  burden: Theme
  did: 'got' | 'faded' | 'ended' | 'cured'
  stacks?: number
  suit?: Suit
}
/** One card or one Tarot of a hand on the table. */
export interface Spot {
  seat: Seat
  hand: number
  card?: number
  tarot?: number
}

/** Cards that were played or thrown away unseen: what each one turned out to be, and the name it went by. For its player only. */
export type Unseen = Record<string, string>

export type LogEntry =
  | { type: 'round'; round: number; constellation: ConstellationId }
  /** `spare` is how many more cards there were, played unseen, that were not part of the hand. They were discarded. */
  | { type: 'play'; round: number; seat: Seat; hand: TableHand; spare?: number; unseen?: Unseen }
  | { type: 'discard'; round: number; seat: Seat; cards: TableCard[]; unseen?: Unseen }
  /** `on` is the hand it landed on, and how much that hand gained or lost. `at` is the player it was aimed at. */
  | { type: 'tarot'; round: number; seat: Seat; tarot: TarotId; on?: { seat: Seat; hand: HandId; change: number }; at?: Seat }
  /** What someone picked. `cards` is how many cards moved because of it. */
  | { type: 'chose'; round: number; seat: Seat; tarot: TarotId; rank?: Rank; cards: number; at?: Seat }
  | RitualNote
  | BurdenNote
  | { type: 'roundEnd'; round: number; winners: Seat[] }

export interface TarokerState {
  seed: Seed
  players: Player[]
  dealer: Seat
  round: number
  /** 0 in a normal round. Counts up through the extra hands that settle a tied game. */
  tiebreak: number
  /** Who is in this round: everyone, or just the tied players in a tiebreak. */
  inRound: Seat[]
  /**
   * A game starts with everyone choosing the themes for their Tarot deck. Each round starts with everyone choosing
   * Rituals at their own altar, at the same time. Then those take effect.
   */
  phase: 'themes' | 'rituals' | 'playing' | 'roundEnd' | 'gameOver'
  /** Whose turn it is. Until the first turn, whoever will have it. */
  turn: Seat
  /** What has happened so far in this turn. */
  soFar: SoFar
  /** Something a player still has to pick. */
  pending: Pending | null
  /** What still has to happen before anyone can act again, first thing first. */
  todo: Task[]
  /** The one that affects everyone this round. */
  constellation: ConstellationId
  constellationDeck: ConstellationId[]
  /** Who won the round that just ended. Everyone who tied. */
  winners: Seat[]
  champion: Seat | null
  /** Everything that has happened, in order. */
  log: LogEntry[]
}

export interface SoFar {
  hands: number
  /** Kings played. */
  kings: number
  tarots: number
  /** How many cards were in the discard pile when it began, less those taken out since. */
  discards: number
}
export const NEW_TURN: SoFar = { hands: 0, kings: 0, tarots: 0, discards: 0 }

/** The state with one player changed. */
export const withPlayer = (state: TarokerState, seat: Seat, change: (player: Player) => Partial<Player>): TarokerState => ({
  ...state,
  players: state.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})

export const note = (state: TarokerState, entry: LogEntry): TarokerState => ({ ...state, log: [...state.log, entry] })
/** Writes down what a Ritual did. */
export const noteRitual = (state: TarokerState, seat: Seat, ritual: RitualId, did: RitualNote['did'], what: Partial<RitualNote> = {}): TarokerState =>
  note(state, { type: 'ritual', round: state.round, seat, ritual, did, ...what })
