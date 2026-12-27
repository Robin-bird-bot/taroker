import type { PlayingCard } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, abilityProblem } from './abilities'
import { isHidden, isOpen, type Held, type Origin } from './cards'
import { logFor, numbersFor, shownFor, type LogEntry, type Shown } from './log'
import type { Cost } from './mana'
import { numbers, perkOf, type Numbers } from './numbers'
import { findPerk, isDecided, JUDGED, ranksKept, replaced } from './picks'
import type { WarotAction } from './rules'
import { other, type Lane, type Mana, type OwnedTarot, type Pending, type Perk, type Step, type TarotId, type WarotState } from './state'
import { USES, useProblem } from './uses'

/** A card as one player sees it. Everything that says what it is, is null while it is face down to them. */
export interface SeenCard {
  card: PlayingCard | null
  numbers: Numbers | null
  /** The perk that changes it. */
  perk: Perk | null
  /** Glowing: its owner's rival always sees it. */
  open: boolean
  /** Only its owner knows these two. */
  hidden: boolean
  armed: boolean
  /** The shield in front of it, which everyone sees, and the perk of another card that gave it, if you may know. */
  shield: number
  shieldFrom: Perk | null
}
export interface HeldCard extends SeenCard {
  key: string
  card: PlayingCard
}

/** What one player has to do between rounds, with everything they need to see for it. */
export type SeenStep =
  | { type: 'takeBack'; cards: Held[] }
  | { type: 'judge'; cards: Held[] }
  | Extract<Step, { type: 'pick' | 'first' }>
  | { type: 'arrange'; attaching: SeenAttaching | null }
export interface SeenAttaching {
  perk: Perk
  tarot: TarotId
  slot: number
  /**
   * Two perks want the same rank: which one keeps it? `isLast` says that the perk has no other rank left, so it
   * would be destroyed without this one.
   */
  ask: { rank: Perk['ranks'][number]; old: Perk; oldIsLast: boolean; newIsLast: boolean } | null
  /** Nothing left to ask, but this perk is destroyed when the new one takes its slot. */
  destroys: Perk | null
}

export interface SeenPlayer {
  name: string
  cardsInDeck: number
  cardsInHand: number
  lanes: (SeenCard | null)[]
  /** The discard pile, newest last. Null for a card that was Hidden this round. */
  lost: (PlayingCard | null)[]
  tarots: OwnedTarot[]
  spare: Perk[]
  mana: Mana
  tower: Lane | null
}

export interface WarotView {
  you: Seat
  hand: HeldCard[]
  /** What each of your cards in play can be used for, by lane, and why not right now. */
  abilities: { id: string; name: string; text: string; cost: Cost; endsTurn: boolean; reason: string | null }[][]
  /** Your Tarots with a Use button, and why you cannot use them right now. */
  uses: { id: TarotId; cost: Cost; reason: string | null }[]
  players: SeenPlayer[]
  round: number
  phase: WarotState['phase']
  opening: number[]
  turn: Seat
  turns: number
  /** Who the game is waiting for between rounds. */
  busy: Seat[]
  /** What you have to do between rounds. Null when it is not your moment, or there is nothing left to do. */
  step: SeenStep | null
  /** What the game is waiting for during a turn. `shown` is empty for a player who may not see those cards. */
  pending: Pending | null
  winner: Seat | null
  champion: Seat | null
  /** What you may do now. */
  actions: WarotAction[]
  log: LogEntry[]
}

const nameable = (origin: Origin | undefined, you: Seat) => (origin && origin.unseenBy !== you ? origin.perk : null)

/** A card in play or in the hand, as its owner or the other player sees it. */
function seen(state: WarotState, seat: Seat, held: Held, lane: Lane | null, you: Seat): SeenCard {
  const { marks, card } = held
  const isMine = seat === you
  const base = { shield: marks?.shield ?? 0, shieldFrom: nameable(marks?.shieldFrom, you) }
  if (!isMine && !isOpen(held)) return { card: null, numbers: null, perk: null, open: false, hidden: false, armed: false, ...base }
  const now = numbers(state.players, seat, held, lane)
  return {
    card,
    numbers: now && numbersFor(now, you),
    perk: perkOf(state.players[seat], card),
    open: isOpen(held),
    hidden: isMine && isHidden(held),
    armed: isMine && marks?.armed === true,
    ...base,
  }
}

function seenStep(state: WarotState, seat: Seat): SeenStep {
  const player = state.players[seat]
  const step = player.todo[0]
  if (step.type === 'takeBack') return { type: 'takeBack', cards: player.lost }
  if (step.type === 'judge') return { type: 'judge', cards: state.players[other(seat)].deck.slice(0, JUDGED) }
  if (step.type !== 'arrange') return step
  const { attaching } = step
  if (!attaching) return { type: 'arrange', attaching: null }
  const { tarot, slot, asks, answers } = attaching
  const perk = findPerk(player, attaching.perk)!
  const asked = asks[answers.length]
  let ask: SeenAttaching['ask'] = null
  if (asked) {
    const old = findPerk(player, asked.old)!
    const given = asks.filter((other, i) => other.old === asked.old && answers[i] === 'new').length
    ask = { rank: asked.rank, old, oldIsLast: old.ranks.length - given === 1, newIsLast: ranksKept(perk, attaching).length === 1 }
  }
  return { type: 'arrange', attaching: { perk, tarot, slot, ask, destroys: isDecided(attaching) ? replaced(player, attaching) : null } }
}

/** Everything one player can see, and nothing else. */
export function viewFor(state: WarotState, you: Seat, actions: WarotAction[]): WarotView {
  const { round, phase, opening, turn, turns, pending, winner, champion, log } = state
  const me = state.players[you]
  // Once a player has seen the cards, they are gone from their view, even while the other is still looking.
  const maySee = pending?.type === 'tie' || (pending?.type === 'look' && pending.seats.includes(you))
  const showing = (shown: Shown[]) => (maySee ? shown.map((card) => shownFor(card, you)) : [])
  const busy = state.players.flatMap(({ todo }, seat) => (todo.length > 0 ? [seat] : []))
  const isMyMoment = phase === 'between' && actions.length > 0
  return {
    you,
    hand: me.hand.map((held) => ({ key: held.key, ...seen(state, you, held, null, you), card: held.card })),
    abilities: me.lanes.map((held, lane) =>
      held
        ? abilitiesOf(me, held.card).map((id) => {
            const { name, text, cost = {}, endsTurn } = ABILITIES[id]
            return { id, name, text, cost, endsTurn, reason: abilityProblem(state, you, lane, id) }
          })
        : [],
    ),
    uses: me.tarots.flatMap(({ id }) => (USES[id] ? [{ id, cost: USES[id].cost ?? {}, reason: useProblem(state, you, id) }] : [])),
    players: state.players.map(({ name, deck, hand, lanes, lost, tarots, spare, mana, tower }, seat) => ({
      name,
      cardsInDeck: deck.length,
      cardsInHand: hand.length,
      lanes: lanes.map((held, lane) => held && seen(state, seat, held, lane, you)),
      lost: lost.map((held) => (seat !== you && isHidden(held) ? null : held.card)),
      tarots,
      spare,
      mana,
      tower,
    })),
    round,
    phase,
    opening,
    turn,
    turns,
    busy,
    step: isMyMoment ? seenStep(state, you) : null,
    pending: pending && 'shown' in pending ? { ...pending, shown: showing(pending.shown) } : pending,
    winner,
    champion,
    actions,
    log: log.flatMap((entry) => logFor(entry, you) ?? []),
  }
}
