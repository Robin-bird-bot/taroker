import type { PlayingCard } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import type { Held, Why, Winner } from './cards'
import type { Numbers } from './numbers'
import type { Color, Lane, Offer, Perk, TarotId } from './state'

/** A card shown to someone for a moment, and what became of it. */
export interface Shown {
  seat: Seat
  lane: Lane | 'lost'
  /** Null for a Hidden card of the other player. */
  card: PlayingCard | null
  hidden?: true
  lost: boolean
  /** Its attack and defense, while it can be seen in its lane. */
  numbers?: Numbers | null
  /** It went back to its owner's hand instead of the discard pile. */
  back?: true
}

/** A card everyone could see, unless it was Hidden. */
export interface Named {
  card: PlayingCard | null
  hidden?: true
}

/** One side of a fight. */
export interface Side {
  seat: Seat
  lane: Lane | 'lost'
  /** Null if this player never saw it: it was Hidden, or stayed face down behind a shield. */
  card: PlayingCard | null
  /** Null for a Joker and for a card this player never saw. */
  numbers: Numbers | null
  /** The perk it had. Null as well if this player never saw the card. */
  perk: Perk | null
  unseen?: true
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
  | { type: 'round'; round: number; first: Seat }
  | { type: 'mana'; seat: Seat; tarot: TarotId; colors: Color[] }
  | { type: 'tower'; seat: Seat; lane: Lane }
  | { type: 'marked'; seat: Seat; tarot: 'sun' | 'moon'; card: PlayingCard | null }
  | { type: 'turn'; seat: Seat }
  | { type: 'draw'; seat: Seat; cards: (PlayingCard | null)[] }
  | { type: 'play'; seat: Seat; lane: Lane; card: PlayingCard | null; opening?: true; open?: true }
  | {
      type: 'fight'
      how: 'attack' | 'justice' | 'lash-out'
      /** The Lash Out perk. Its attack is always the same, and the card that has it stays face down. */
      perk?: Perk
      sides: [attacker: Side, defender: Side]
      shield?: { value: number; broke: boolean }
      /** Null when a shield took the attack. */
      winner: Winner | null
      /** Null when this player did not see enough to tell. */
      why: Why | 'shield' | null
      tie?: 'stay' | 'die'
      lost: Shown[]
      /** An armed card took its killer with it. */
      mine?: true
      /** A Scout lost and lives on. */
      scout?: true
      mana: ManaGain[]
    }
  /** A card in play was used: a Joker or a 2. */
  | { type: 'ability'; seat: Seat; lane: Lane; ability: string; card: PlayingCard; became?: PlayingCard | null }
  | { type: 'armed'; seat: Seat; lane: Lane; card: PlayingCard }
  | { type: 'swap'; seat: Seat; lane: Lane; out: Named; in: Named }
  | { type: 'reaped'; seat: Seat; lane: Lane; lost: Shown[]; mana: ManaGain[] }
  | { type: 'sacrifice'; seat: Seat; card: Named }
  | { type: 'shuffled'; seat: Seat }
  | { type: 'tookBack'; seat: Seat; card: Named }
  | { type: 'judged'; seat: Seat; card: PlayingCard | null }
  | { type: 'attached'; seat: Seat; perk: Perk; tarot: TarotId }
  | { type: 'deleted'; seat: Seat; perk?: Perk; tarot?: TarotId }
  | { type: 'roundEnd'; round: number; winner: Seat | null }
export type FightEntry = Extract<LogEntry, { type: 'fight' }>

/** A card's numbers as one player may read them: without the names of what they have not seen. */
export const numbersFor = (numbers: Numbers, you: Seat): Numbers => ({
  ...numbers,
  changes: numbers.changes.map(({ unseenBy, ...change }) => (unseenBy === you ? { ...change, from: { by: 'unseen' } } : change)),
})
/** A card as one player sees it: one that was Hidden is only known to its owner. */
const namedFor = <T extends Named>(named: T, owner: Seat, you: Seat): T => (named.hidden && owner !== you ? { ...named, card: null } : named)
export function shownFor({ numbers, ...shown }: Shown, you: Seat): Shown {
  const seen = namedFor(shown, shown.seat, you)
  return numbers && seen.card ? { ...seen, numbers: numbersFor(numbers, you) } : seen
}
export const namedOf = ({ card, marks }: Held): Named => ({ card, ...(marks?.hidden && { hidden: true }) })

function sideFor(side: Side, you: Seat): Side {
  if (side.unseen && side.seat !== you) return { ...side, card: null, numbers: null, perk: null }
  return { ...side, numbers: side.numbers && numbersFor(side.numbers, you) }
}

/** An entry as one player may read it, or null if they may not know about it at all. */
export function logFor(entry: LogEntry, you: Seat): LogEntry | null {
  if (!('seat' in entry)) {
    if (entry.type !== 'fight') return entry
    const sides: [Side, Side] = [sideFor(entry.sides[0], you), sideFor(entry.sides[1], you)]
    const knows = entry.why === 'shield' || sides.every(({ card }) => card)
    return { ...entry, sides, why: knows ? entry.why : null, lost: entry.lost.map((shown) => shownFor(shown, you)) }
  }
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
    case 'swap':
      return { ...entry, out: namedFor(entry.out, entry.seat, you), in: namedFor(entry.in, entry.seat, you) }
    case 'sacrifice':
    case 'tookBack':
      return { ...entry, card: namedFor(entry.card, entry.seat, you) }
    case 'reaped':
      return { ...entry, lost: entry.lost.map((shown) => shownFor(shown, you)) }
    default:
      return entry
  }
}
