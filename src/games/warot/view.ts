import { RANKS, type PlayingCard } from '../../engine/cards'
import { WATCHER, type Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, abilityProblem, takesTurn } from './abilities'
import { isHidden, isOpen, type Held, type Origin } from './cards'
import { HAND_USES, handPerk, handProblem, type HandUse } from './hand'
import { isUnseen, logFor, numbersFor, shownFor, untold, type LogEntry, type Shown } from './log'
import type { Cost } from './mana'
import { numbers, perksOf, type Numbers } from './numbers'
import { PERKS } from './perks'
import { findPerk, isDecided, JUDGED, loosePerk, ranksKept, replaced } from './picks'
import type { WarotAction } from './rules'
import { settingsOf, type WarotSettings } from './settings'
import { other, type Cause, type From, type Lane, type Mana, type Offer, type OwnedTarot, type Pending, type Perk, type PerkId, type Player, type Step, type TarotId, type WarotState } from './state'
import { costOf } from './tasks'
import { USES, useProblem, type Aim } from './uses'

/** A card as one player sees it. Everything that says what it is, is null while it is face down to them. */
export interface SeenCard {
  card: PlayingCard | null
  numbers: Numbers | null
  /** The perks for its rank. Only a Queen can have more than one. */
  perks: Perk[]
  /** Its owner's rival can see it: it is Glowing, or something turned it up for the round. */
  open: boolean
  glowing: boolean
  /** Everyone sees these two. */
  taunting: boolean
  bomb: boolean
  /** Only its owner knows these three, which card a copy really is, and which 2 turned into it. */
  hidden: boolean
  armed: boolean
  lamb: boolean
  was: PlayingCard | null
  two: PlayingCard | null
  /** The shield in front of it, which everyone sees, and the perk of another card that gave it, if you may know. */
  shield: number
  shieldFrom: Perk | null
}
export interface HeldCard extends SeenCard {
  key: string
  card: PlayingCard
  /** What its perk can be used for from the hand, on which lanes, and why not right now. */
  use: { id: PerkId; cost: Cost; side: HandUse['side']; lanes: Lane[]; reason: string | null } | null
}

/** What the game waits for. While someone else has to pick something, only that they do. */
export type SeenPending = Exclude<Pending, { type: 'choice' }> | SeenChoice
export interface SeenChoice {
  type: 'choice'
  seat: Seat
  what: PerkId | null
  on: 'mine' | 'theirs' | 'hand'
  about: Lane | null
  options: Aim[]
  canSkip: boolean
  shown: Shown[]
  /** What would kill the card that a Lamb can die for. It has not happened yet. Only its owner is told. */
  during: { by: Cause['by']; from: { seat: Seat; lane: From; target: Lane } | null } | null
}

/** What one player has to do between rounds, with everything they need to see for it. */
export type SeenStep =
  | { type: 'takeBack'; cards: Held[] }
  | { type: 'judge'; cards: Held[] }
  | Extract<Step, { type: 'pick' | 'first' }>
  /** `left`: how many cards of each rank you still have, Ace to King. Perks go by rank. Never which cards, or in which order. */
  | { type: 'arrange'; options: Offer[] | null; attaching: SeenAttaching | null; left: number[] }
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
  sore: boolean
  asksDraw: boolean
}

export interface WarotView {
  you: Seat
  /** You only look on. `you` is then no more than the side you sit on, and nothing below is there that not both players see. */
  watching?: true
  hand: HeldCard[]
  /** What each of your cards in play can be used for, by lane, and why not right now. */
  abilities: { id: string; name: string; text: string; cost: Cost; takesTurn: boolean; reason: string | null }[][]
  /** Your Tarots with a Use button, and why you cannot use them right now. */
  uses: { id: TarotId; cost: Cost; reason: string | null }[]
  players: SeenPlayer[]
  round: number
  phase: WarotState['phase']
  opening: number[]
  turn: Seat
  turns: number
  /** Turns in a row without a card dying, once nobody has cards left to draw or play. */
  quiet: number
  /** Who the game is waiting for between rounds. */
  busy: Seat[]
  /** What you have to do between rounds. Null when it is not your moment, or there is nothing left to do. */
  step: SeenStep | null
  /** What the game is waiting for during a turn. `shown` is empty for a player who may not see those cards. */
  pending: SeenPending | null
  winner: Seat | null
  champion: Seat | null
  /** For the head to head: how many cards each player had left when this round began, and the rounds each has won. */
  had: number[]
  wins: number[]
  /** What was chosen before the game. */
  settings: WarotSettings
  /** What you may do now. */
  actions: WarotAction[]
  log: LogEntry[]
}

const nameable = (origin: Origin | undefined, you: Seat) => (origin && !isUnseen(origin, you) ? origin.perk : null)

/** A card in play or in the hand, as its owner or the other player sees it. */
function seen(state: WarotState, seat: Seat, held: Held, lane: Lane | null, you: Seat): SeenCard {
  const { marks, card } = held
  const isMine = seat === you
  const base = {
    shield: marks?.shield ?? 0, shieldFrom: nameable(marks?.shieldFrom, you),
    taunting: marks?.taunting === true, bomb: marks?.bomb !== undefined, open: false, glowing: false, hidden: false, armed: false, lamb: false, was: null, two: null,
  }
  if (!isMine && !isOpen(held)) return { card: null, numbers: null, perks: [], ...base }
  const now = numbers(state.players, seat, held, lane)
  return {
    card,
    numbers: now && numbersFor(now, you),
    perks: perksOf(state.players[seat], card),
    ...base,
    open: isOpen(held),
    glowing: marks?.glowing === true,
    hidden: isMine && isHidden(held),
    armed: isMine && marks?.armed === true,
    lamb: isMine && marks?.lamb === true,
    was: isMine ? (marks?.was ?? null) : null,
    two: isMine ? (marks?.two ?? null) : null,
  }
}

/**
 * Between rounds everything a player still has is in the deck, except for what they keep in the hand after a draw both
 * agreed on. Jokers have no rank.
 */
const ranksLeft = ({ deck, hand }: Player) => {
  const cards = [...deck, ...hand].map(({ card }) => card)
  return RANKS.map((rank) => cards.filter((card) => 'rank' in card && card.rank === rank).length)
}

function seenStep(state: WarotState, seat: Seat): SeenStep {
  const player = state.players[seat]
  const step = player.todo[0]
  if (step.type === 'takeBack') return { type: 'takeBack', cards: player.lost }
  if (step.type === 'judge') return { type: 'judge', cards: state.players[other(seat)].deck.slice(0, JUDGED) }
  if (step.type !== 'arrange') return step
  const { options, attaching } = step
  const left = ranksLeft(player)
  if (!attaching) return { type: 'arrange', options, attaching: null, left }
  const { tarot, slot, asks, answers } = attaching
  const perk = loosePerk(player, attaching.perk)!
  const asked = asks[answers.length]
  let ask: SeenAttaching['ask'] = null
  if (asked) {
    const old = findPerk(player, asked.old)!
    const given = asks.filter((other, i) => other.old === asked.old && answers[i] === 'new').length
    ask = { rank: asked.rank, old, oldIsLast: old.ranks.length - given === 1, newIsLast: ranksKept(perk, attaching).length === 1 }
  }
  return { type: 'arrange', options, left, attaching: { perk, tarot, slot, ask, destroys: isDecided(attaching) ? replaced(player, attaching) : null } }
}

function handUse(state: WarotState, seat: Seat, held: Held): HeldCard['use'] {
  const perk = handPerk(state, seat, held)
  if (!perk) return null
  const { side, lanes } = HAND_USES[PERKS[perk.id].handUse!]
  return { id: perk.id, cost: costOf(perk.id), side, lanes: lanes(state, seat), reason: handProblem(state, seat, held) }
}

function duringOf(cause: Cause): NonNullable<SeenChoice['during']> {
  const from = cause.by === 'fight' ? cause.move : cause.by === 'lash-out' ? cause : null
  return { by: cause.by, from: from && { seat: from.seat, lane: from.lane, target: from.target } }
}

/** Someone else's choice says nothing about what it is: a Lamb is a secret. */
function seenPending(pending: Pending | null, you: Seat, showing: (shown: Shown[]) => Shown[]): SeenPending | null {
  if (pending?.type === 'choice') {
    const { seat, what, on, about, options, canSkip, shown, task } = pending
    if (seat !== you) return { type: 'choice', seat, what: null, on: 'mine', about: null, options: [], canSkip: false, shown: showing(shown), during: null }
    return { type: 'choice', seat, what, on, about, options, canSkip, shown: showing(shown), during: task.do === 'die' ? duringOf(task.cause) : null }
  }
  if (!pending || !('shown' in pending)) return pending
  const shown = showing(pending.shown)
  if (pending.type !== 'look' || !pending.spared || shown.every(({ card }) => card)) return { ...pending, shown }
  // With a Hidden card in the fight, nobody but its owner can tell why it did not die.
  const { spared: _, ...rest } = pending
  return { ...rest, shown }
}

/** Everything one player can see, and nothing else. For `WATCHER`, everything that both can. */
export function viewFor(state: WarotState, you: Seat, actions: WarotAction[]): WarotView {
  const { round, phase, opening, turn, turns, quiet, pending, winner, champion, had, wins } = state
  const before = phase === 'between' ? state.before : undefined
  const me: Player | undefined = state.players[you]
  const isWatching = you === WATCHER
  // Once a player has seen the cards, they are gone from their view, even while the other is still looking.
  // The cards of a fight are up for both, and so for whoever looks on, until both have seen them.
  const maySee = pending?.type !== 'look' || pending.seats.includes(you) || (isWatching && pending.why === 'fight')
  const showing = (shown: Shown[]) => (maySee ? shown.map((card) => shownFor(card, you)) : [])
  const busy = state.players.flatMap(({ todo }, seat) => (todo.length > 0 ? [seat] : []))
  const isMyMoment = phase === 'between' && actions.length > 0
  return {
    you: isWatching ? 0 : you,
    ...(isWatching && { watching: true }),
    hand: (me?.hand ?? []).map((held) => ({ key: held.key, ...seen(state, you, held, null, you), card: held.card, use: handUse(state, you, held) })),
    abilities: (me?.lanes ?? []).map((held, lane) =>
      me && held
        ? abilitiesOf(me, held.card).map((id) => {
            const { name, text, cost = {} } = ABILITIES[id]
            return { id, name, text, cost, takesTurn: takesTurn(state, you, lane, id), reason: abilityProblem(state, you, lane, id) }
          })
        : [],
    ),
    uses: (me?.tarots ?? []).flatMap(({ id }) => (USES[id] ? [{ id, cost: USES[id].cost ?? {}, reason: useProblem(state, you, id) }] : [])),
    players: state.players.map(({ name, deck, hand, lanes, lost, tarots, spare, mana, tower, sore, asksDraw }, seat) => ({
      name,
      cardsInDeck: deck.length,
      cardsInHand: hand.length,
      lanes: lanes.map((held, lane) => held && seen(state, seat, held, lane, you)),
      lost: lost.map((held) => (seat !== you && isHidden(held) ? null : held.card)),
      // What the other one chooses between rounds stays with them until both are done.
      ...(seat !== you && before ? before[seat] : { tarots, spare }),
      // Not in use, so not for whoever only looks on.
      ...(isWatching && { spare: [] }),
      mana,
      tower,
      sore,
      asksDraw,
    })),
    round,
    phase,
    opening,
    turn,
    turns,
    quiet: Math.max(0, quiet),
    busy,
    step: isMyMoment ? seenStep(state, you) : null,
    pending: seenPending(pending, you, showing),
    winner,
    champion,
    had,
    wins,
    settings: settingsOf(state),
    actions,
    log: (before ? untold(state.log, you) : state.log).flatMap((entry) => logFor(entry, you) ?? []),
  }
}
