import type { PlayingCard } from '../../engine/cards'
import { WATCHER, type Seat } from '../../engine/turns'
import { isOpen, type Held, type Why, type Winner } from './cards'
import { alone, type Numbers } from './numbers'
import type { Color, From, Lane, Offer, Perk, PerkId, TarotId } from './state'

/** A card shown to someone for a moment, and what became of it. */
export interface Shown {
  seat: Seat
  lane: From
  /** Null for a Hidden card of the other player. */
  card: PlayingCard | null
  hidden?: true
  lost: boolean
  /** Its attack and defense, while it can be seen in its lane. */
  numbers?: Numbers | null
  /** It went back to its owner's hand instead of the discard pile. */
  back?: true
  /** A Lamb that died in place of the card in this lane. */
  instead?: Lane
}

/** A card everyone could see, unless it was Hidden. */
export interface Named {
  card: PlayingCard | null
  hidden?: true
}

/** One side of a fight. */
export interface Side {
  seat: Seat
  lane: From
  /** Null if this player never saw it: it was Hidden, or stayed face down behind a shield. */
  card: PlayingCard | null
  /** Null for a Joker and for a card this player never saw. */
  numbers: Numbers | null
  /** The perks it had. Empty as well if this player never saw the card. */
  perks: Perk[]
  /** The other player never saw it. */
  unseen?: true
  /** Everyone can still see it after the fight, so the log goes on naming it. */
  open?: true
  /** It lived and turned back over, so this player's log has forgotten what it was. */
  again?: true
}
export interface ManaGain {
  seat: Seat
  color: Color
  /** The extra mana of the Hanged Man. */
  tarot?: 'hanged-man'
}

/** What happened, in full. `logFor` takes out what a player may not know. */
export type LogEntry =
  /** Someone picked a card between rounds. */
  | { type: 'took'; seat: Seat; offer: Offer }
  /** `coin`: nobody picked who goes first. */
  | { type: 'round'; round: number; first: Seat; coin?: true }
  | { type: 'mana'; seat: Seat; tarot: TarotId; colors: Color[] }
  | { type: 'tower'; seat: Seat; lane: Lane }
  | { type: 'marked'; seat: Seat; tarot: 'sun' | 'moon'; card: PlayingCard | null }
  | { type: 'turn'; seat: Seat }
  | { type: 'draw'; seat: Seat; cards: (PlayingCard | null)[] }
  | { type: 'play'; seat: Seat; lane: Lane; card: PlayingCard | null; opening?: true; open?: true }
  | {
      type: 'fight'
      how: 'attack' | 'ranged' | 'justice' | 'lash-out' | 'counter'
      /** The perk behind a Lash Out, a Counter or a Ranged attack. */
      perk?: Perk
      sides: [attacker: Side, defender: Side]
      shield?: { value: number; broke: boolean }
      /** Null when nobody won: a shield took the attack, it missed, or the card cannot be killed by this one. */
      winner: Winner | null
      /** Null when this player did not see enough to tell. */
      why: Why | 'shield' | 'missed' | 'cautious' | null
      tie?: 'stay' | 'die'
      lost: Shown[]
      /** An armed card took its killer with it. */
      mine?: true
      /** An Ace that died took the other card with it. */
      kamikaze?: true
      /** A Scout lost and lives on. */
      scout?: true
      mana: ManaGain[]
    }
  /** A card in play was used: a Joker or a 2. */
  | { type: 'ability'; seat: Seat; lane: Lane; ability: string; card: PlayingCard; became?: PlayingCard | null; perk?: Perk }
  | { type: 'armed'; seat: Seat; lane: Lane; card: PlayingCard }
  /**
   * A perk did something. What `cards` are depends on the perk: the card that was used, the one it was used on,
   * or both. `lane` is where it happened, and `amount` how much it was. The perk is null when the other player
   * only learns that one was used.
   */
  | { type: 'perk'; seat: Seat; perk: Perk | null; lane: Lane | null; cards: Named[]; amount?: number; secret?: true }
  /** A copy turned back into the real card. */
  | { type: 'turnedBack'; seat: Seat; lane: Lane | null; from: PlayingCard | null; into: PlayingCard | null }
  /** A Time Bomb went off, and then what it killed. */
  | { type: 'bomb'; seat: Seat; perk: Perk; lane: Lane; card: Named; shields: { lane: Lane; value: number; broke: boolean }[] }
  | { type: 'blast'; seat: Seat; perk: Perk; lost: Shown[]; mana: ManaGain[] }
  | { type: 'swap'; seat: Seat; lane: Lane; out: Named; in: Named }
  | { type: 'reaped'; seat: Seat; lane: Lane; lost: Shown[]; mana: ManaGain[] }
  | { type: 'sacrifice'; seat: Seat; card: Named; mana: Color[] }
  | { type: 'shuffled'; seat: Seat }
  | { type: 'askedDraw'; seat: Seat; on: boolean }
  | { type: 'tookBack'; seat: Seat; card: Named }
  | { type: 'judged'; seat: Seat; card: PlayingCard | null }
  | { type: 'attached'; seat: Seat; perk: Perk; tarot: TarotId }
  | { type: 'deleted'; seat: Seat; perk?: Perk; tarot?: TarotId }
  /** `draw`: both asked for one, or nothing happened for too long. */
  | { type: 'roundEnd'; round: number; winner: Seat | null; draw?: 'asked' | 'quiet' }
/** What somebody chose between rounds. The other one hears of it when the next round begins. */
const CHOSEN: LogEntry['type'][] = ['took', 'attached', 'deleted']
/** The log without what the other player has chosen since the last round, for as long as that is a secret. */
export function untold(log: LogEntry[], you: Seat): LogEntry[] {
  const end = log.findLastIndex(({ type }) => type === 'roundEnd')
  return log.filter((entry, at) => at < end || !CHOSEN.includes(entry.type) || !('seat' in entry) || entry.seat === you)
}
export type FightEntry = Extract<LogEntry, { type: 'fight' }>
type PerkEntry = Extract<LogEntry, { type: 'perk' }>

/** The entry for a perk that did something. If the card with the perk is Hidden, the other player only learns that one was used. */
export const perkEntry = (seat: Seat, perk: Perk, on: Held | null, rest: Partial<Pick<PerkEntry, 'lane' | 'cards' | 'amount'>> = {}): PerkEntry => ({
  type: 'perk', seat, perk, lane: null, cards: [], ...rest, ...(on?.marks?.hidden && { secret: true }),
})

/** Whether something is unseen to one of the players, and so to whoever only looks on as well. */
export const isUnseen = ({ unseenBy }: { unseenBy?: Seat }, you: Seat) => unseenBy === you || (you === WATCHER && unseenBy !== undefined)
/** A card's numbers as one player may read them: without the names of what they have not seen. */
export const numbersFor = (numbers: Numbers, you: Seat): Numbers => ({
  ...numbers,
  changes: numbers.changes.map(({ unseenBy, ...change }) => (isUnseen({ unseenBy }, you) ? { ...change, from: { by: 'unseen' } } : change)),
})
/** A card as one player sees it: one that was Hidden is only known to its owner. */
const namedFor = <T extends Named>(named: T, owner: Seat, you: Seat): T => (named.hidden && owner !== you ? { ...named, card: null } : named)
export function shownFor({ numbers, ...shown }: Shown, you: Seat): Shown {
  const seen = namedFor(shown, shown.seat, you)
  return numbers && seen.card ? { ...seen, numbers: numbersFor(numbers, you) } : seen
}
export const namedOf = ({ card, marks }: Held): Named => ({ card, ...(marks?.hidden && { hidden: true }) })
/** What the log needs to know about a card in a fight, to say later who may read its name. */
export const openness = (held: Held): Pick<Side, 'open'> => (isOpen(held) ? { open: true } : {})

/**
 * A fight as one player may read it. A card of the other side that lived turned back over, so the log forgets it:
 * its name, its numbers, its perks, and what the player's own card gained or lost because of it.
 */
function fightFor(entry: FightEntry, you: Seat): FightEntry {
  const died = ({ seat, lane }: Side) => entry.lost.some((shown) => shown.seat === seat && shown.lane === lane)
  const isForgotten = (side: Side) => side.seat !== you && !side.unseen && !side.open && !died(side)
  const forgets = entry.sides.some(isForgotten)
  const sideFor = (side: Side): Side => {
    if (side.seat !== you && (side.unseen || isForgotten(side))) return { ...side, card: null, numbers: null, perks: [], ...(!side.unseen && { again: true }) }
    const numbers = side.numbers && (forgets ? alone(side.numbers) : side.numbers)
    return { ...side, numbers: numbers && numbersFor(numbers, you) }
  }
  const sides: [Side, Side] = [sideFor(entry.sides[0]), sideFor(entry.sides[1])]
  const knows = entry.why === 'shield' || sides.every(({ card }) => card)
  const { tie, scout, winner, ...rest } = entry
  return {
    ...rest,
    sides,
    why: knows ? entry.why : null,
    lost: entry.lost.map((shown) => shownFor(shown, you)),
    // A tie would give away its number, and getting away what perk it has.
    winner: forgets && winner === 'tie' ? null : winner,
    ...(tie && !(forgets && tie === 'stay') && { tie }),
    ...(scout && !isForgotten(entry.sides[0]) && { scout }),
  }
}

/** What the other player learns when a perk is used. Without an entry here: which perk it was, but no cards. */
const TOLD: Partial<Record<PerkId, 'nothing' | 'used' | 'cards' | 'lane'>> = {
  // Like a Mine: only the mana goes down.
  mighty: 'nothing',
  // Not even that it happened.
  subterfuge: 'nothing',
  lamb: 'used',
  taunt: 'cards',
  'time-bomb': 'cards',
  devouring: 'cards',
  // Where the card is shows on the table.
  shapeshifter: 'lane',
  bodyguard: 'lane',
  'shield-pack': 'lane',
  backup: 'lane',
}

/** Entries never change, so what each player may read of one is worked out once. */
const READ = new WeakMap<LogEntry, (LogEntry | null)[]>()
/** An entry as one player may read it, or null if they may not know about it at all. */
export function logFor(entry: LogEntry, you: Seat): LogEntry | null {
  const read = READ.get(entry) ?? []
  if (read[you] === undefined) {
    read[you] = readBy(entry, you)
    READ.set(entry, read)
  }
  return read[you]
}
function readBy(entry: LogEntry, you: Seat): LogEntry | null {
  if (entry.type === 'fight') return fightFor(entry, you)
  if (!('seat' in entry)) return entry
  const isMine = entry.seat === you
  switch (entry.type) {
    case 'armed':
      return isMine ? entry : null
    case 'marked':
      return isMine ? entry : { ...entry, card: null }
    case 'draw':
      return isMine ? entry : { ...entry, cards: entry.cards.map(() => null) }
    case 'play':
      return isMine || entry.open ? entry : { ...entry, card: null }
    case 'ability':
      return isMine || entry.became === undefined ? entry : { ...entry, became: null }
    case 'perk': {
      if (isMine || !entry.perk) return entry
      if (TOLD[entry.perk.id] === 'nothing') return null
      const told = entry.secret ? 'used' : TOLD[entry.perk.id]
      if (told === 'used') return { type: 'perk', seat: entry.seat, perk: null, lane: null, cards: [] }
      if (told === 'cards') return { ...entry, lane: entry.perk.id === 'devouring' ? null : entry.lane, cards: entry.cards.map((named) => namedFor(named, entry.seat, you)) }
      return { ...entry, lane: told === 'lane' ? entry.lane : null, cards: entry.cards.map(() => ({ card: null })) }
    }
    case 'turnedBack':
      return isMine ? entry : { ...entry, from: null, into: null }
    case 'bomb':
      return { ...entry, card: namedFor(entry.card, entry.seat, you) }
    // The card that comes back lies face down, whoever saw it on the discard pile.
    case 'swap':
      return { ...entry, out: namedFor(entry.out, entry.seat, you), in: isMine ? entry.in : { card: null } }
    case 'sacrifice':
    case 'tookBack':
      return { ...entry, card: namedFor(entry.card, entry.seat, you) }
    case 'reaped':
    case 'blast':
      return { ...entry, lost: entry.lost.map((shown) => shownFor(shown, you)) }
    default:
      return entry
  }
}
