import type { OwnDeck } from './decks'
import type { Rank, Suit } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { TableCard } from './cards'
import type { ConstellationId } from './constellations'
import type { Arrangement, HandId } from './hands'
import type { HandScore } from './scoring'
import type { GameSettings } from './settings'
import type { Skies } from './skies'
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
/** The Fool of any theme. */
export const isFool = (held: HeldTarot) => tarotOf(held).endsWith('fool')

/**
 * A Ritual's number in `taroker-rituals.json`. What each does is in `rituals/`. A deck that somebody has put together can hold
 * several of one: 81, 1081, 2081 and 3081 are all Tome of Morphing, and every one of them works on its own.
 */
export type RitualId = number
const A_COPY = 1000
export const ritualOf = (held: RitualId): RitualId => held % A_COPY
/** The name of a copy, counted from 1. */
export const ritualCopy = (id: RitualId, nth: number): RitualId => id + (nth - 1) * A_COPY

export const FIRST_TAROTS = 3
export const TAROTS_PER_ROUND = 1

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
  /** What it does to the whole hand, once that is settled. */
  points?: number
  /** The card of the hand that it is about, by its `keyOf`. */
  pick?: string
  /** Plagued Chariot: whoever has this hand keeps the card after the round. */
  stays?: true
}
/** One poker hand, as it counts for the bonus of a hand on the table. */
export interface Part {
  hand: HandId
  /** How many cards it was played with. */
  size: number
  /** Played with Celestial Empress: a straight flush counts its bonus twice, and four cards cost nothing. */
  empress?: true
}
/** Which hand on the table it is, even after others have gone. */
export interface HandRef {
  seat: Seat
  id: number
}
/** A hand on the table. Its score is always worked out fresh, because later cards can change it. */
export interface PlayedHand extends Arrangement, Part {
  /** No other hand of this game has the same. */
  id: number
  tarots: Attached[]
  /** How many cards it was played with. Card powers can add one or take one out. */
  size: number
  /** Fiery Lovers: the hands it was joined from. They all give their bonus. */
  parts?: Part[]
  /** What Tarots on other hands do to it. */
  hits?: { tarot: TarotId; points: number }[]
  /** Sagittarius: the value of all Swords that were thrown at it. */
  struck?: number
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
  /** Linen Wraps are around this Relic, so it stays for one more round. Which ones they are, when there are several. */
  wrapped?: true | RitualId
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
  wrapped?: true | RitualId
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

/** What the Constellation of the round has to remember about a player. All of it starts anew with every round. */
export interface UnderSky {
  /** Places their hand has gained. */
  grown: number
  /** The first kind of hand they played. */
  kind: HandId | null
  /** Play turns they were given. */
  plays: number
  /** The value of everything they threw away in discard turns. */
  tossed: number
  /** Cards to draw once they have drawn back up, and cards whose rank they may choose. */
  extra: number
  wishes: number
  /** What they held when their last turn started, by name. */
  held: string[]
  /** The Tarots they have used, but for those that came back. */
  used: HeldTarot[]
  /** How often a Tarot has come back to them. Not there before one has. */
  returned?: Partial<Record<HeldTarot, number>>
  /** Supernova: their cards have come. */
  burst: boolean
  /** Hands a King has given them in a race, where they are of no use before it is over. Not there without one. */
  kept?: number
}
export const CLEAR_SKY: UnderSky = { grown: 0, kind: null, plays: 0, tossed: 0, extra: 0, wishes: 0, held: [], used: [], burst: false }
/** Points for a player and not for a hand, and what gave them: a Ritual or the Constellation. */
export type Gain = { points: number } & ({ ritual: RitualId; sky?: undefined } | { sky: ConstellationId; ritual?: undefined })

export interface Player {
  name: string
  /** What they brought, in a game in which everyone has a deck of their own. Nobody else is ever told. */
  deck?: OwnDeck
  /** Rounds won. */
  wins: number
  /** The Constellations of those rounds, oldest first, and that of a tiebreak they won. */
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
  /** Points that belong to the player and not to a hand. The Constellation can also take some. */
  gains: Gain[]
  sky: UnderSky
  /** Suits and ranks that are out of their deck for the whole game. */
  gone: { suits: Suit[]; ranks: Rank[] }
  /** Cards nobody can draw this round: those that are gone, and those that were eaten. */
  away: TableCard[]
  /** Celestial Hermit: the hand they get back when they are done. */
  aside: TableCard[]
  /** Tarots that go on doing something until the round ends, wherever they are by then. */
  lasting: TarotId[]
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
  /** Cards of one hand on the table. */
  | 'table'
  /** Your own hands on the table, by `id`. */
  | 'hands'
  /** One of two things to do. */
  | 'offer'

/** A choice the game is waiting for. It stops until `seat` answers. */
export type Pending =
  /** Some cards from the top of `from`'s draw pile. Keep exactly one of them, or discard any number. */
  | { type: 'cards'; tarot: TarotId; seat: Seat; from: Seat; count: number; pick: 'keep-one' | 'discard-any' }
  /** A rank the player holds. */
  | { type: 'rank'; tarot: TarotId; seat: Seat }
  /** What a Ritual asks. `min` to `max` of the options, each once. For some, the order counts. */
  | (Question & { ritual: RitualId; tarot?: undefined; sky?: undefined; from?: Seat })
  /** What the Constellation asks. */
  | (Question & { sky: ConstellationId; ritual?: undefined; tarot?: undefined })
  /** What a Tarot asks. */
  | TarotPick
interface Question {
  type: 'pick'
  seat: Seat
  of: PickOf
  options: string[]
  min: number
  max: number
}
export interface TarotPick extends Question {
  tarot: TarotId
  ritual?: undefined
  sky?: undefined
  held: HeldTarot
  /** The hand it lies on. */
  on?: HandRef
  /** Which of its questions this is, when it has more than one, and what it has to remember from the others. */
  step?: string
  memo: string[]
  /** All the options, in the order that is wanted. */
  isOrder?: true
}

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
  /** The hand it was used on lay face down, so only its player may know which card it was. */
  isHidden?: true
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
  did: 'got' | 'faded' | 'ended' | 'cured' | 'blocked'
  /** How many came. For one that is over: how many were left. */
  stacks?: number
  suit?: Suit
  /** The Ritual that cured or blocked it, or that made it come at once. */
  by?: RitualId
}
/** What came of a Tarot: what its player picked, or what happened by chance. */
export interface TarotNote {
  type: 'chose'
  round: number
  seat: Seat
  tarot: TarotId
  /** How many cards moved because of it. */
  cards: number
  rank?: Rank
  suit?: Suit
  /** What it did to the whole hand it lies on. */
  points?: number
  /** Someone guessed, and this is whether they were right. */
  isRight?: boolean
  /** The other player it was about. */
  at?: Seat
  /** What only its player may know. */
  own?: { cards: TableCard[] }
}
/** What the Constellation did for a player, or to them. */
export interface SkyNote {
  type: 'sky'
  round: number
  seat: Seat
  sky: ConstellationId
  /**
   * - `gave` and `took`: the numbers say what. With `on`, points were taken off that hand by the player
   * - `changed`: cards in their hand became others
   * - `threw`: cards left their hand
   * - `back`: Tarots came back to their hand
   * - `rests`: these Tarots have come back as often as they can, and stay away until the round is over
   * - `helped`: they could not play anything and had no discards left, so they may discard for a play turn
   * - `stuck`: they could not play anything and had nothing left to draw, so the round is over for them
   * - `won`: they were the first to have enough points
   */
  did: 'gave' | 'took' | 'changed' | 'threw' | 'back' | 'rests' | 'helped' | 'stuck' | 'won'
  cards?: number
  tarots?: number
  points?: number
  /** Play turns, places in the hand and victories. */
  plays?: number
  places?: number
  wins?: number
  rank?: Rank
  on?: Spot
  /** What only its player may know. */
  own?: { cards?: TableCard[]; tarots?: HeldTarot[] }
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
  /** `spare` is how many more cards there were, played unseen, that were not part of the hand. They were discarded. `isBySky`: the Constellation played it. `turn`: in which of their turns of this round. */
  | { type: 'play'; round: number; seat: Seat; hand: TableHand; spare?: number; unseen?: Unseen; isBySky?: true; turn?: number }
  | { type: 'discard'; round: number; seat: Seat; cards: TableCard[]; unseen?: Unseen }
  /** `on` is the hand it landed on, and how much that hand gained or lost. `at` is the player it was aimed at. */
  | { type: 'tarot'; round: number; seat: Seat; tarot: TarotId; on?: HandRef & { hand: HandId; change: number }; at?: Seat }
  | TarotNote
  | RitualNote
  | BurdenNote
  | SkyNote
  /** `given`: the victories each player has more than before, or fewer. */
  | { type: 'roundEnd'; round: number; winners: Seat[]; given: number[] }

export interface TarokerState {
  seed: Seed
  /** What was chosen before the game. It never changes. */
  settings: GameSettings
  /** What the face-down cards of Celestial Fool really are, by the number on them. No view shows this. */
  veiled: Record<number, string>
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
  /** Uranus: the number that was rolled for the round. */
  roll: number
  /** Sagittarius Ascended: somebody has enough points, so everyone else has one more turn. */
  raceOver: boolean
  skies: Skies
  /** Who won the round that just ended. Everyone who tied. */
  winners: Seat[]
  /** Who won the game, once it is over. Several if they are level after the last round, and nobody if no one ever won a round. */
  champions: Seat[]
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
  /** Fiery Chariot: the second hand of the turn is free. */
  double?: true
  /** Corrupted Hanged Man and Celestial Hermit: the kinds of hand played since. Each next one has to be another kind. */
  chain?: HandId[]
  /** Celestial Hermit: any number of hands, all together for one. */
  trance?: true
  /** Celestial Empress: a flush can be any size. */
  empress?: true
  /** They see no hand they may play and have no discards left. One discard was lent to them, and using it costs a play turn. */
  helped?: true
}
export const NEW_TURN: SoFar = { hands: 0, kings: 0, tarots: 0, discards: 0 }

/** The state with one player changed. */
export const withPlayer = (state: TarokerState, seat: Seat, change: (player: Player) => Partial<Player>): TarokerState => ({
  ...state,
  players: state.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})

export const note = (state: TarokerState, entry: LogEntry): TarokerState => ({ ...state, log: [...state.log, entry] })
/** Writes down what a Ritual did. */
export function noteRitual(state: TarokerState, seat: Seat, ritual: RitualId, did: RitualNote['did'], what: Partial<RitualNote> = {}): TarokerState {
  const isHidden = what.on && state.players[what.on.seat].played[what.on.hand]?.faceDown
  return note(state, { type: 'ritual', round: state.round, seat, ritual, did, ...what, ...(isHidden && { isHidden }) })
}
/** Writes down what the Constellation did. */
export const noteSky = (state: TarokerState, seat: Seat, did: SkyNote['did'], what: Partial<SkyNote> = {}): TarokerState =>
  note(state, { type: 'sky', round: state.round, seat, sky: state.constellation, did, ...what })
/** The state with something changed that the Constellation remembers about a player. */
export const withSky = (state: TarokerState, seat: Seat, change: (sky: UnderSky) => Partial<UnderSky>): TarokerState =>
  withPlayer(state, seat, ({ sky }) => ({ sky: { ...sky, ...change(sky) } }))
/** Writes down what came of a Tarot. */
export const noteTarot = (state: TarokerState, seat: Seat, tarot: TarotId, cards: number, what: Partial<TarotNote> = {}): TarokerState =>
  note(state, { type: 'chose', round: state.round, seat, tarot, cards, ...what })
