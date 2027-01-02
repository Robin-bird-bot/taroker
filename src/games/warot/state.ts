import type { PlayingCard, Rank } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { Held, Origin } from './cards'
import type { LogEntry, Shown } from './log'
import type { OwnCards } from './decks'
import type { Numbers } from './numbers'
import type { WarotSettings } from './settings'
import type { Aim } from './uses'

/** How many lanes everyone has. A Tarot can add one on the right. */
export const LANES = 3
/** Once both decks and hands are empty, this many turns in a row without a card dying end the round. */
export const QUIET_TURNS = 10
/** How many cards each player puts down before the first turn, however many lanes they have. */
export const OPENING_CARDS = 3
/** Which of a player's lanes: 0 is the one on the left. */
export type Lane = number

/** The Tarots. Which of them can turn up is in settings.ts. */
export const TAROT_IDS = [
  'fool', 'magician', 'high-priestess', 'empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'wheel-of-fortune', 'justice',
  'hanged-man', 'death', 'temperance', 'devil', 'tower', 'star', 'moon', 'sun', 'judgement', 'world',
] as const
export type TarotId = (typeof TAROT_IDS)[number]

/** The perks. Their words are in src/data/warot-perks.json, what they do is in perks.ts, and which can turn up in settings.ts. */
export const PERK_IDS = [
  // For one, two or three ranks from 4 to 10.
  'strong', 'bloodthirsty', 'glass-cannon', 'armor-piercing', 'rallying-cry', 'mine', 'ranged', 'ambush', 'revolutionary', 'hunter',
  'sturdy', 'hefty', 'shield', 'guardian', 'bolster', 'tank', 'linked', 'bodyguard', 'trap', 'unyielding', 'doomsayer',
  'curse', 'transmute', 'lash-out', 'counter', 'backup', 'shapeshifter', 'trickster', 'theft', 'mage-hunter', 'shrug-off', 'spellsword',
  'scout', 'infinite', 'overcharge', 'necromancer', 'leech', 'avenger', 'warm-up', 'manic', 'lamb', 'sore-loser', 'parry',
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

// ---------- What somebody keeps besides cards, Tarots and perks ----------

/** A spell of somebody's own. With the Hierophant it can be used twice, and `spent` says that it was used once. */
export interface Tome {
  key: string
  id: string
  spent?: true
}
/** It hangs for so many more rounds, this one included. */
export interface Banner {
  id: string
  rounds: number
}
/** A round somebody has not been paid for yet. `won` is null if nobody won it, and on a Golden field it counts more than once. */
export interface Owed {
  won: boolean | null
  times?: number
}
/** What goes with a player from round to round. Games from before all this have none of it: `goodsOf` reads it as empty. */
export interface Goods {
  /** What each gem is worth by itself. */
  gems: number[]
  tomes: Tome[]
  /** War items, by their name in the data. Somebody can have the same one more than once. */
  items: string[]
  banners: Banner[]
  spoils: string[]
  /** Spoils to draw at the start of the next auction. */
  draws: number
  owed: Owed[]
}
/** A War item, and what its owner picked for it: a side for a Battlefield, a rank or a rival Tarot for an orb. */
export interface ItemChoice {
  item: string
  side?: Seat
  rank?: Rank
  tarot?: TarotId
}
/** A plan or an orb at work in this round. `count` is how often it has worked, where that matters. */
export interface Plan extends Omit<ItemChoice, 'item' | 'side'> {
  id: string
  count?: number
}

// ---------- The auction ----------

/** What a lot is. */
export type Ware =
  | Offer
  | { spell: string; copies: number }
  | { item: string }
  /** `count` cards of it are kept, out of as many as `see` says if there is something to pick. */
  | { pack: string; count: number; see?: number }
  | { cards: PlayingCard[] }
  /** When everyone has brought a deck: one card of this kind, and everybody sees one of their own in it. */
  | { each: OwnKind }
export const WARE_KINDS = ['tarot', 'perk', 'spell', 'pack', 'item', 'cards'] as const
export type WareKind = (typeof WARE_KINDS)[number]
export type OwnKind = Exclude<WareKind, 'pack' | 'cards'>
export interface Bid {
  by: Seat
  /** The gem in the pouch, or 0 for a false bid. */
  gem: number
  /** What it counts for in the auction it was laid in. */
  worth: number
  /** Everyone has seen it: it was there when the lot was tied before. */
  open?: true
}
export interface Lot {
  key: string
  ware: Ware
  /** With `each`: what everybody sees in it, by seat. It is a secret of theirs. */
  theirs?: (Ware | null)[]
  minimum: number
  bids: Bid[]
  /** Only this player can bid on it. */
  sealed?: Seat
  /** It was tied before, and is back with the bids it had. */
  tied?: true
  /** How it ended. Nobody gets it after a tie, or when nobody reached the minimum. `order` is the order the bidders open their pouches in. */
  end?: { how: 'won' | 'tied' | 'gone'; winner: Seat | null; total: number; order: Seat[] }
}
export interface Bidder {
  /** Has looked at everything and is ready for the bell. */
  ready: boolean
  /** Passed, or has nothing left. */
  out: boolean
  /** False bids left. */
  fakes: number
  /** What is added to every minimum for this player only. */
  minimum: number
  /** Lots this player sees every bid on. */
  sees: string[]
}
export interface Auction {
  /** viewing: before the bell. over: the lots are settled. */
  stage: 'viewing' | 'bidding' | 'over'
  lots: Lot[]
  /** By seat. */
  bidders: Bidder[]
  /** Who bids after whom. */
  order: Seat[]
  turn: Seat
  /** Gems laid in this turn. */
  laid: number
  /** What every gem counts for. Null: as much as it is worth. */
  worth: number | null
  /** What is added to every minimum for everyone. */
  minimum: number
  /** The lots in the order they are settled. Those that at most one player bid on come first, all at once. */
  settled: string[]
}
/** A card that came out of a pack. `key` is the one it is in its owner's discard pile. */
export type Packed = Offer | { spell: string } | { card: PlayingCard; key?: string }

/** Something a player has to do between rounds. Everyone does theirs in the order of `STEPS`. */
export type Step =
  /** Temperance: take one of these cards back from your discard pile, by their keys. In a game saved before 1 January 2027 there are none: then it is any card. */
  | { type: 'takeBack'; options?: string[] }
  /** Judgement: look at the top of the other deck, and discard one card or none. */
  | { type: 'judge' }
  /** Your first Tarot, before the first round. Or, with `free`, the free pick on the day of an auction. */
  | { type: 'pick'; options: Offer[]; free?: true }
  /** The auction. It begins once everyone has got here. */
  | { type: 'auction' }
  /** Watch how the lots are settled. */
  | { type: 'settled' }
  /** A pack you won. It is opened when its turn comes: then `options` are there, and how many of them you keep. */
  | { type: 'pack'; pack: string; count: number; see?: number; options?: Packed[] }
  /** Take one of the cards, put perks on Tarots and delete some, until you say you are ready. `options` is null once a card is taken. */
  | { type: 'arrange'; options: Offer[] | null; attaching: Attaching | null }
  /** The loser of a round picks who goes first in the next. */
  | { type: 'first' }
export const STEPS = ['takeBack', 'judge', 'pick', 'auction', 'settled', 'pack', 'arrange', 'first'] as const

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
  goods?: Goods
  /** What is left of the deck they have brought, without the playing cards. Nobody else may see it. */
  own?: OwnCards
  // All of this is for one round. It is only there when there is something to say.
  /** The keys of the tomes that were dealt, by slot. Null is an empty one. */
  slots?: (string | null)[]
  /** War items this player has chosen, until the other one has as well. */
  chosen?: ItemChoice[]
  plans?: Plan[]
  /** The Battlefield that lies over this side. */
  ground?: string
  /** A Tarot that Null has put to sleep, and its place in `tarots`. It is back after the round. */
  asleep?: { tarot: OwnedTarot; at: number }
  /** The Tarot that slept in the round that is just over. It does nothing between the rounds either. */
  slept?: TarotId
  /** A Smoke Screen hangs over this side until the end of the turn. */
  smoke?: true
  /** The key of the rival card that Aroma has marked. */
  scent?: string
  /** This player has attacked in this round, as far as a banner wants to know. */
  struck?: true
  /** A spell was used, by anybody, since this player's last turn ended. A Spellsword is stronger until the end of their turn. */
  sparks?: true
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
  /** The target is a card of the same player: Mind Control. */
  own?: true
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
  | { by: 'spell'; seat: Seat; spell: string }
  | { by: 'weather'; item: string }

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
  /** A 2 that can become either of these. Without them it is from a game saved before A 1.0, where Intel was something else. */
  | { do: 'intel'; seat: Seat; perk: Perk; lane?: Lane; cards?: PlayingCard[] }
  | { do: 'time-bomb'; seat: Seat; key: string }
  /** The Chariot, once at the end of a turn. */
  | { do: 'chariot'; seat: Seat }
  /** Two cards of one player fight because of Mind Control. */
  | { do: 'controlled'; seat: Seat; lane: Lane; target: Lane }
  /** Wind Bolt took the last card of this player, who puts down another one in that lane. */
  | { do: 'refill'; seat: Seat; lane: Lane }
  /** What the Battlefield does at the start of a turn. Before the first one most of them do nothing. */
  | { do: 'weather'; first?: true }
  /** The first turn of a round begins, a turn ends, the other player's begins, or only the round may be over. */
  | { do: 'firstTurn' | 'endTurn' | 'nextTurn' | 'checkRound' }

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
   * attacks, or the one that changes. `shown` are the cards that both can see meanwhile. With `offer` it is one of
   * `cards`, which only whoever picks can see, and each option is a place among them.
   */
  | { type: 'choice'; seat: Seat; what: PerkId | 'windbolt'; on: 'mine' | 'theirs' | 'hand' | 'offer'; about: Lane | null; options: Aim[]; canSkip: boolean; shown: Shown[]; cards?: PlayingCard[]; task: Task }
  /** The Chariot: shuffle your cards in play, or not. */
  | { type: 'shuffle'; seat: Seat }
  /** Pick what a Tarot is used on. It has not been paid for yet and can still be cancelled. */
  | { type: 'aim'; seat: Seat; tarot: TarotId }

/** What somebody is doing, for everyone to see. Never what they choose, or how much is left to choose. */
export type Doing = 'fighting' | 'choosing' | 'ready'

export interface WarotState {
  seed: Seed
  /** What was chosen before the game. Use `settingsOf`: games from before there were any have none. */
  settings?: WarotSettings
  players: Player[]
  /** What each of them had before they began to choose. The other one sees only this until the next round begins, and it is gone then. */
  before?: Pick<Player, 'tarots' | 'spare'>[]
  /** 0 before the first round. */
  round: number
  /**
   * between: picking and attaching, before the first round and after each one. arming: both choose their War items.
   * placing: both put down their opening cards.
   */
  phase: 'between' | 'arming' | 'placing' | 'playing' | 'roundEnd' | 'gameOver'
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
  /** The auction that is going on, or has just been. */
  auction?: Auction
  /** Lots that were tied, for the next auction. */
  unsold?: Lot[]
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
  players: state.players.with(seat, { ...state.players[seat], ...change }),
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
export function forTurns({ turn, players, tasks }: WarotState, seat: Seat, turns: number) {
  // What the weather does comes before the turn.
  const isInTurn = turn === seat && players[seat].begun && !tasks.some((task) => task.do === 'nextTurn')
  return turns + (isInTurn ? 1 : 0)
}
