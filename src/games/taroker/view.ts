import { isJoker, RANKS, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isBlind, isFace, keyOf, type TableCard } from './cards'
import { constellation, type ConstellationId } from './constellations'
import { handSizeOf } from './drawing'
import { withAltarInPlay } from './laying'
import { sumOf, worksOf } from './rituals'
import { score, type Setting, type Working } from './scoring'
import {
  DISCARDS_PER_ROUND,
  HANDS_PER_ROUND,
  tarotOf,
  WINS_NEEDED,
  type Active,
  type Burden,
  type HeldTarot,
  type LogEntry,
  type Pending,
  type Placed,
  type PlayedHand,
  type Player,
  type RitualId,
  type RitualNote,
  type SoFar,
  type TableHand,
  type TarokerState,
  type TarotId,
  type Unseen,
} from './state'
import { TAROTS } from './tarots'
import type { Theme } from './themes'

/** The Tarots at work on one of a player's hands, oldest first. The World on another of their hands reaches it too. */
export function worksOn(played: readonly PlayedHand[], index: number): Working[] {
  const own = played[index].tarots.map(({ tarot, cards, at, war }) => ({ at, tarot, war, ...(cards.length > 0 && { burned: cards.length }) }))
  const reached = played.flatMap((hand, i) => {
    const card = hand.cards[0]?.card
    if (i === index || !card || isJoker(card)) return []
    return hand.tarots.filter(({ tarot }) => TAROTS[tarot].reaches).map(({ tarot, at, war }) => ({ at, tarot, war, rank: card.rank }))
  })
  return [...own, ...reached].sort((a, b) => a.at - b.at).map(({ at: _, ...working }) => working)
}

/** A player's hands on the table, with their scores as they are now. */
export function tableHands({ played, handsLeft, active, burdens }: Pick<Player, 'played' | 'handsLeft' | 'active' | 'burdens'>, sky: ConstellationId): TableHand[] {
  const works = worksOf(active)
  return played.map(({ hand, cards, ...rest }, i) => ({
    ...rest,
    ...score(
      { hand, cards },
      {
        constellation: sky,
        isLast: handsLeft === 0 && i === played.length - 1,
        tarots: worksOn(played, i),
        works,
        burdens,
        size: rest.size,
        repeats: played.slice(0, i).some((earlier) => earlier.hand === hand),
        follows: rest.follows,
      },
    ),
  }))
}

export const roundScore = (hands: readonly TableHand[]) => hands.reduce((sum, hand) => sum + hand.total, 0)
/** Everything a player has scored: their hands, and the points their Rituals gave them. */
export const fullScore = ({ gains }: Pick<Player, 'gains'>, hands: readonly TableHand[]) => gains.reduce((sum, { points }) => sum + points, roundScore(hands))

/** What the hand a player plays next is played under. */
export const settingOf = ({ active, burdens, played, lastTurn, handsLeft }: Pick<Player, 'active' | 'burdens' | 'played' | 'lastTurn' | 'handsLeft'>): Setting => ({
  works: worksOf(active),
  burdens,
  before: played.map(({ hand }) => hand),
  isLast: handsLeft === 1,
  follows: lastTurn === 'hand',
})

export interface PublicPlayer {
  name: string
  wins: number
  constellations: ConstellationId[]
  /** Without the hands that you cannot see. */
  score: number
  /** Another player's face-down hand has no cards, no kind and no score. All there is to know is its `size`. */
  played: TableHand[]
  handsLeft: number
  discardsLeft: number
  /** What they used their last turn for. */
  lastTurn: Player['lastTurn']
  turns: number
  /** How many cards they hold. Which ones stays hidden. */
  cardsInHand: number
  /** How many cards they have left to draw. Never which ones, or their order. */
  cardsToDraw: number
  tarotsInHand: number
  ritualsInHand: number
  /** Still choosing their themes, or still at the altar. What they do there is not shown until everyone is ready. */
  isChoosing: boolean
  /** Rituals in play, and the points they gave their player. */
  active: Active[]
  gains: Player['gains']
  burdens: Burden[]
  /** The ones their Tarots of this round will bring them. */
  owed: Player['owed']
}
export type PublicLogEntry =
  | Exclude<LogEntry, { type: 'discard' }>
  /** Your own can also say which cards you could not see. */
  | { type: 'discard'; round: number; seat: Seat; count: number; unseen?: Unseen }

/** A choice, as one player sees it. Only the one who must answer sees the cards. */
export type PublicPending =
  | { type: 'cards'; tarot: TarotId; seat: Seat; from: Seat; cards: TableCard[]; pick: 'keep-one' | 'discard-any' }
  | { type: 'rank'; tarot: TarotId; seat: Seat; ranks: Rank[] }
  /** `cards` are the playing cards the options stand for, when they do. */
  | (Extract<Pending, { type: 'pick' }> & { cards: TableCard[] })

/** What one player can see. */
export interface TarokerView {
  you: Seat
  /** Your cards, in the order you keep them. Without those you cannot see. */
  hand: TableCard[]
  /** Those: the name each goes by, and its place among all your cards. What they are is not in here. */
  blind: { key: string; at: number }[]
  /** The themes in your own Tarot deck. Null while you still have to choose them. */
  themes: Theme[] | null
  /** Your own Tarots. Others only see how many. */
  tarots: HeldTarot[]
  /** How many you do not hold yet and could still draw this round. */
  tarotsToDraw: number
  /** Your own Rituals, and what you have put on your altar, until everyone is ready. */
  rituals: RitualId[]
  altar: Placed[]
  /** What is left in your Ritual deck, by number: nobody knows the order. And what you have used, newest last. */
  ritualDeck: RitualId[]
  usedRituals: RitualId[]
  /** The next cards of your draw pile, if something shows them. */
  nextCards: TableCard[]
  /** Your own discard pile, newest last. Nobody else sees it. */
  discards: TableCard[]
  players: PublicPlayer[]
  dealer: Seat
  round: number
  tiebreak: number
  inRound: Seat[]
  phase: TarokerState['phase']
  turn: Seat
  soFar: SoFar
  pending: PublicPending | null
  constellation: ConstellationId
  /** How many cards you draw back up to, and how many turns a round has. The Constellation can change them. */
  handSize: number
  handsPerRound: number
  discardsPerRound: number
  winners: Seat[]
  champion: Seat | null
  /** True when the round just finished must be followed by a tiebreak. */
  tiebreakNext: boolean
  log: PublicLogEntry[]
}

/** How many turns everyone gets this round, before their Rituals change it. */
export function roundLimits({ constellation: sky, tiebreak }: Pick<TarokerState, 'constellation' | 'tiebreak'>) {
  const { extraPlays = 0 } = constellation(sky)
  return {
    handsPerRound: (tiebreak > 0 ? 1 : HANDS_PER_ROUND) + extraPlays,
    discardsPerRound: tiebreak > 0 ? 0 : DISCARDS_PER_ROUND,
  }
}

/** Players who could still take the game: those with enough wins, or whoever tied the last tiebreak. */
export const stillTied = (state: Pick<TarokerState, 'players' | 'tiebreak' | 'winners'>): Seat[] =>
  state.tiebreak > 0 ? state.winners : state.players.flatMap((player, seat) => (player.wins >= WINS_NEEDED ? [seat] : []))

/** The ranks someone can see in their hand. */
export const ranksHeld = (hand: readonly TableCard[]): Rank[] => RANKS.filter((rank) => hand.some((card) => !isBlind(card) && !isJoker(card) && card.rank === rank))

function pendingFor(state: TarokerState, pending: Pending, seat: Seat): PublicPending {
  const mine = pending.seat === seat
  if (pending.type === 'rank') return { ...pending, ranks: mine ? ranksHeld(state.players[seat].hand) : [] }
  if (pending.type === 'pick') {
    if (!mine) return { ...pending, options: [], cards: [] }
    const { draw, discards } = state.players[seat]
    // A blind card can be picked too, but there is nothing to show of it.
    const hand = state.players[seat].hand.filter((card) => !isBlind(card))
    if (pending.of === 'pile') return { ...pending, cards: discards.slice(state.soFar.discards - 1, state.soFar.discards) }
    const from = pending.of === 'hand' ? hand : pending.of === 'deck' ? draw : []
    return { ...pending, cards: pending.options.flatMap((key) => from.find((card) => keyOf(card) === key) ?? []) }
  }
  const { count, ...rest } = pending
  return { ...rest, cards: mine ? state.players[pending.from].draw.slice(0, count) : [] }
}

/** All that others may know about a hand that lies face down. It says nothing about what it is or scores. */
const faceDown = ({ size }: TableHand): TableHand => ({ hand: 'high-card', name: 'Face down', cards: [], steps: [], total: 0, tarots: [], size, faceDown: true })

/** What one player may know about something that happened. */
function entryFor(entry: LogEntry, seat: Seat, isHidden: (seat: Seat, hand: number) => boolean, isRunning: boolean): PublicLogEntry {
  if (entry.type === 'round' || entry.type === 'roundEnd' || entry.type === 'burden' || entry.seat === seat) {
    if (entry.type !== 'discard') return entry
    const { cards, ...rest } = entry
    return { ...rest, count: cards.length }
  }
  // Discards are face down: others see how many, not which.
  if (entry.type === 'discard') return { type: 'discard', round: entry.round, seat: entry.seat, count: entry.cards.length }
  if (entry.type === 'play') {
    const { unseen: _, ...rest } = entry
    return entry.hand.faceDown && isRunning ? { ...rest, hand: faceDown(entry.hand) } : rest
  }
  if (entry.type !== 'ritual') return entry
  const { own: _, ...open } = entry
  if (!open.on || !isHidden(open.on.seat, open.on.hand)) return open
  const { took: __, put: ___, on, ...rest } = open
  return { ...rest, on: { seat: on.seat, hand: on.hand } } satisfies RitualNote
}

export function viewFor(state: TarokerState, seat: Seat): TarokerView {
  const { dealer, round, tiebreak, inRound, phase, turn, soFar, winners, champion, pending } = state
  const { choosing: yours } = state.players[seat]
  // Once you have begun, what you laid on your altar is in play. Only you know that until everyone is ready.
  const you: Player = yours?.isReady ? { ...state.players[seat], ...withAltarInPlay(state.players[seat], yours.altar) } : state.players[seat]
  const isOpen = phase === 'roundEnd' || phase === 'gameOver'
  const hides = (other: Seat, hand: { faceDown?: true }) => hand.faceDown === true && other !== seat && !isOpen
  // Hands from before were turned over when their round ended.
  const began = state.log.findLastIndex(({ type }) => type === 'round')
  const isHiddenAt = (at: number) => (other: Seat, hand: number) => at > began && state.players[other].played[hand] !== undefined && hides(other, state.players[other].played[hand])
  return {
    you: seat,
    hand: you.hand.filter((card) => !isBlind(card)),
    blind: you.hand.flatMap((card, at) => (isBlind(card) ? [{ key: keyOf(card), at }] : [])),
    themes: you.themes,
    tarots: you.tarots,
    tarotsToDraw: you.tarotDeck.length + you.usedTarots.length,
    rituals: you.rituals,
    altar: yours && !yours.isReady ? yours.altar : [],
    ritualDeck: [...you.ritualDeck].sort((a, b) => a - b),
    usedRituals: you.usedRituals,
    nextCards: you.draw.slice(0, sumOf(worksOf(you.active), 'showsNext')),
    discards: you.discards,
    players: state.players.map((each, other) => {
      const player = other === seat ? you : each
      const played = tableHands(player, state.constellation).map((hand) => (hides(other, hand) ? faceDown(hand) : hand))
      const { choosing } = player
      const { active, rituals } = choosing && other !== seat ? choosing.before : { active: player.active, rituals: player.rituals.length }
      return {
        name: player.name,
        wins: player.wins,
        constellations: player.constellations,
        score: fullScore(player, played),
        played,
        handsLeft: player.handsLeft,
        discardsLeft: player.discardsLeft,
        lastTurn: player.lastTurn,
        turns: player.turns,
        cardsInHand: player.hand.length,
        cardsToDraw: player.draw.length,
        tarotsInHand: player.tarots.length,
        ritualsInHand: rituals,
        isChoosing: phase === 'themes' ? player.themes === null : choosing !== null && !choosing.isReady,
        active,
        gains: player.gains,
        burdens: player.burdens,
        owed: player.owed,
      }
    }),
    dealer,
    round,
    tiebreak,
    inRound,
    phase,
    turn,
    soFar,
    pending: pending && pendingFor(state, pending, seat),
    constellation: state.constellation,
    handSize: handSizeOf(you, state.constellation),
    ...roundLimits(state),
    winners,
    champion,
    tiebreakNext: phase === 'roundEnd' && stillTied(state).length > 1,
    log: state.log.map((entry, at) => entryFor(entry, seat, isHiddenAt(at), at > began && !isOpen)),
  }
}

/** Where a Tarot is aimed: a hand on the table or a player. `cards` are the face cards The Devil burns. */
export interface Aim {
  on?: { seat: Seat; hand: number }
  at?: Seat
  cards?: string[]
}

/** Why no Tarot at all can be played right now, or null when they can. */
export function noTarotsNow(view: TarokerView): string | null {
  if (view.phase === 'themes' || view.phase === 'rituals') return 'The round has not begun yet.'
  if (view.phase !== 'playing') return 'The round is over.'
  if (view.turn !== view.you) return 'It is not your turn.'
  if (view.pending) return 'Finish your choice first.'
  if (constellation(view.constellation).noTarots) return 'No Tarots may be played this round.'
  return null
}

/** Why this Tarot cannot go on that hand or at that player, or null when it can. The Devil's cards are not looked at. */
export function cannotAim(view: TarokerView, tarot: TarotId, { on, at }: Aim): string | null {
  const effect = TAROTS[tarot]
  if (effect.play === 'player') {
    if (at === undefined || at === view.you || !view.inRound.includes(at)) return 'Pick a rival.'
    return view.players[at].cardsToDraw === 0 ? 'Their draw pile is empty.' : null
  }
  if (effect.play === 'alone') return 'That Tarot is played by itself.'
  const hand = on && view.players[on.seat]?.played[on.hand]
  if (!hand) return 'Pick a hand on the table.'
  if (hand.faceDown) return 'That hand lies face down.'
  return effect.highCardOnly && hand.hand !== 'high-card' ? 'That only goes on a High Card.' : null
}

/** Why a Tarot cannot be played like this, or null when it can. The rules, the table and the bots all ask here. */
export function tarotRefusal(view: TarokerView, held: HeldTarot, aim: Aim = {}): string | null {
  const never = noTarotsNow(view)
  if (never) return never
  if (!view.tarots.includes(held)) return 'You do not hold that Tarot.'
  const tarot = tarotOf(held)
  const { play, problem, burnsFaces } = TAROTS[tarot]
  if (play === 'alone') return problem?.(view) ?? null
  if (burnsFaces) {
    const faces = view.hand.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)
    const { cards = [] } = aim
    if (cards.length === 0 || new Set(cards).size !== cards.length || !cards.every((key) => faces.includes(key))) return 'Pick one or more face cards with it.'
  }
  return cannotAim(view, tarot, aim)
}
