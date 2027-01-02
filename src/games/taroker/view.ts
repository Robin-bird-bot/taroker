import { isJoker, RANKS, type Rank } from '../../engine/cards'
import { WATCHER, type Seat } from '../../engine/turns'
import { isBlind, isFace, keyOf, type TableCard } from './cards'
import type { OwnDeck } from './decks'
import { constellation, type Around, type ConstellationId } from './constellations'
import { handSizeOf } from './drawing'
import type { HandId } from './hands'
import { withAltarInPlay } from './laying'
import { costOf } from './playing'
import { sumOf, worksOf } from './rituals'
import { asPlayed, score, type Setting, type Working } from './scoring'
import type { GameSettings } from './settings'
import {
  isFool,
  NEW_TURN,
  tarotOf,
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
  type TarotPick,
  type Unseen,
} from './state'
import { TAROTS } from './tarots'
import type { Target } from './tarots/effect'
import type { Theme } from './themes'

/** The Tarots at work on one of a player's hands, oldest first. The World on another of their hands reaches it too. */
export function worksOn(played: readonly PlayedHand[], index: number): Working[] {
  const { tarots, hits = [] } = played[index]
  const own = tarots.map(({ tarot, cards, at, war, points, pick }) => ({
    at,
    tarot,
    war,
    ...(cards.length > 0 && { burned: cards.length, cards }),
    ...(points !== undefined && { points }),
    ...(pick !== undefined && { pick }),
  }))
  const reached = played.flatMap((hand, i) => {
    const card = hand.cards[0]?.card
    if (i === index || !card || isJoker(card)) return []
    return hand.tarots.filter(({ tarot }) => TAROTS[tarot].reaches).map(({ tarot, at, war }) => ({ at, tarot, war, rank: card.rank }))
  })
  return [...[...own, ...reached].sort((a, b) => a.at - b.at).map(({ at: _, ...working }) => working), ...hits]
}

/** What the Constellation of a round is, with the number that was rolled for it. */
type Round = Pick<TarokerState, 'constellation' | 'roll'>
type Hands = readonly Pick<PlayedHand, 'hand' | 'cards'>[]
/** What a Constellation can ask about a player. For a hand on the table, `at` says which it is. */
function aroundOf(played: Hands, wins: number, kind: HandId | null, roll: number, at?: number): Around {
  return {
    roll,
    wins,
    highCards: played.flatMap(({ hand, cards }, i) => (i !== at && hand === 'high-card' ? cards.slice(0, 1).map(asPlayed) : [])),
    ranks: played.flatMap(({ cards }) => cards.flatMap((card) => asPlayed(card).rank ?? [])),
    kind,
  }
}

/** A player's hands on the table, with their scores as they are now. */
export function tableHands({ played, handsLeft, active, burdens, wins }: Pick<Player, 'played' | 'handsLeft' | 'active' | 'burdens' | 'wins'>, { constellation: sky, roll }: Round): TableHand[] {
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
        parts: rest.parts,
        empress: rest.empress,
        repeats: played.slice(0, i).some((earlier) => earlier.hand === hand),
        follows: rest.follows,
        around: aroundOf(played, wins, null, roll, i),
        struck: rest.struck,
      },
    ),
  }))
}

export const roundScore = (hands: readonly TableHand[]) => hands.reduce((sum, hand) => sum + hand.total, 0)
/** Everything a player has scored: their hands, and the points that Rituals and the Constellation gave them. */
export const fullScore = ({ gains }: Pick<Player, 'gains'>, hands: readonly TableHand[]) => gains.reduce((sum, { points }) => sum + points, roundScore(hands))

type InTurn = Pick<Player, 'active' | 'burdens' | 'lastTurn' | 'handsLeft' | 'wins'> & { played: Hands; sky: Pick<Player['sky'], 'kind'> }
/** What the hand a player plays next is played under. What was done in this turn only matters if it is theirs. */
export function settingOf({ players, turn, soFar: now, constellation: sky, roll, raceOver }: Round & Pick<TarokerState, 'turn' | 'soFar' | 'raceOver'> & { players: readonly InTurn[] }, seat: Seat): Setting {
  const { active, burdens, played, lastTurn, handsLeft, wins, sky: { kind } } = players[seat]
  const soFar = turn === seat ? now : NEW_TURN
  const { empress, chain } = soFar
  return {
    works: worksOf(active),
    burdens,
    before: played.map(({ hand }) => hand),
    isLast: handsLeft === costOf({ turn: 0, soFar, constellation: sky, raceOver, players: [{ active, handsLeft }] }),
    follows: lastTurn === 'hand',
    ...(empress && { empress }),
    bars: chain ? { chain } : {},
    around: aroundOf(played, wins, kind, roll),
  }
}

/** The same for the player who is looking. */
export const settingNow = (view: TarokerView): Setting => settingOf(view, view.you)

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
  /** Celestial Hermit: how many cards wait for them until they are done. */
  aside: number
  /** Still choosing their themes, or still at the altar. What they do there is not shown until everyone is ready. */
  isChoosing: boolean
  /** Rituals in play, and the points they gave their player. */
  active: Active[]
  gains: Player['gains']
  /** What the Constellation remembers about them, as far as you may know it. */
  sky: Pick<Player['sky'], 'kind' | 'grown'>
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
  /** `cards` are the playing cards the options stand for, when they do, or that are shown with them. */
  | (Extract<Pending, { type: 'pick' }> & { cards: TableCard[] })

/** What one player can see. */
export interface TarokerView {
  settings: GameSettings
  /** `WATCHER` for whoever only watches: then nobody here is you. */
  you: Seat
  /** They have no seat, and nothing here is their own. */
  watching?: true
  /** Your cards, in the order you keep them. Without those you cannot see. */
  hand: TableCard[]
  /** Those: the name each goes by, and its place among all your cards. What they are is not in here. */
  blind: { key: string; at: number }[]
  /** What you brought, where everyone has a deck of their own. Others only see how many cards they can still draw. */
  deck?: OwnDeck
  /** The themes in your own Tarot deck. Null while you still have to choose them. */
  themes: Theme[] | null
  /** Your own Tarots. Others only see how many. */
  tarots: HeldTarot[]
  /** How often your Tarots have come back to you this round, once one has. */
  returned?: Partial<Record<HeldTarot, number>>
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
  /** Uranus: the number that was rolled. */
  roll: number
  /** Sagittarius Ascended: somebody has enough points. */
  raceOver: boolean
  /** How many cards you draw back up to, and how many turns a round has. The Constellation can change them. */
  handSize: number
  handsPerRound: number
  discardsPerRound: number
  winners: Seat[]
  champions: Seat[]
  /** True when the round just finished must be followed by a tiebreak. */
  tiebreakNext: boolean
  log: PublicLogEntry[]
}

/** How many turns everyone gets this round, before their Rituals change it. */
export function roundLimits({ settings: { hands, discards }, constellation: sky, tiebreak }: Pick<TarokerState, 'settings' | 'constellation' | 'tiebreak'>) {
  const all = constellation(sky)
  return {
    handsPerRound: (all.plays ?? (tiebreak > 0 ? 1 : hands)) + (all.extraPlays ?? 0),
    discardsPerRound: all.discards ?? (tiebreak > 0 ? 0 : discards),
  }
}

/** How often a Tarot can still come back after a hand, before the round is over. */
export function returnsLeft({ constellation: sky, returned }: Pick<TarokerView, 'constellation' | 'returned'>, held: HeldTarot): number {
  const { tarotsBack } = constellation(sky)
  return typeof tarotsBack !== 'number' || isFool(held) ? 0 : Math.max(0, tarotsBack - (returned?.[held] ?? 0))
}

/** Players who could still take the game: those with enough wins, or whoever tied the last tiebreak. */
export const stillTied = (state: Pick<TarokerState, 'settings' | 'players' | 'tiebreak' | 'winners'>): Seat[] =>
  state.tiebreak > 0 ? state.winners : state.players.flatMap((player, seat) => (player.wins >= state.settings.wins ? [seat] : []))

/** The ranks someone can see in their hand. */
export const ranksHeld = (hand: readonly TableCard[]): Rank[] => RANKS.filter((rank) => hand.some((card) => !isBlind(card) && !isJoker(card) && card.rank === rank))

/** The cards that someone picks from: in their hand, on top of their draw pile, or on the table. */
function cardsOf(state: TarokerState, { seat, of, options, on }: TarotPick): TableCard[] {
  const { hand, draw } = state.players[seat]
  const lying = on && of === 'table' ? (state.players[on.seat].played.find(({ id }) => id === on.id)?.cards ?? []) : []
  const from = { hand: hand.filter((card) => !isBlind(card)), deck: draw, table: lying.map(({ card }) => card) }[of as string] ?? []
  return options.flatMap((key) => from.find((card) => keyOf(card) === key) ?? [])
}

function pendingFor(state: TarokerState, pending: Pending, seat: Seat): PublicPending {
  const mine = pending.seat === seat
  if (pending.type === 'rank') return { ...pending, ranks: mine ? ranksHeld(state.players[seat].hand) : [] }
  if (pending.type === 'pick') {
    if (!mine) return { ...pending, options: [], cards: [], ...(pending.tarot && { memo: [] }) } as PublicPending
    const { draw, discards } = state.players[seat]
    if (pending.tarot) return { ...pending, cards: TAROTS[pending.tarot].shows?.(state, pending) ?? cardsOf(state, pending) }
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
const faceDown = ({ id, size }: TableHand): TableHand => ({ id, hand: 'high-card', name: 'Face down', cards: [], steps: [], total: 0, tarots: [], size, faceDown: true })

/** What one player may know about something that happened. */
function entryFor(entry: LogEntry, seat: Seat, isRunning: boolean): PublicLogEntry {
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
  if (entry.type !== 'ritual' && entry.type !== 'chose' && entry.type !== 'sky') return entry
  const { own: _, ...open } = entry
  if (open.type !== 'ritual' || !open.on || !(open.isHidden && isRunning)) return open
  const { took: __, put: ___, on, ...rest } = open
  return { ...rest, on: { seat: on.seat, hand: on.hand } } satisfies RitualNote
}

/** Whoever only watches holds nothing. */
const NO_ONE = {
  wins: 0, hand: [], draw: [], discards: [], tarots: [], themes: null, tarotDeck: [], usedTarots: [], choosing: null, rituals: [], ritualDeck: [], usedRituals: [], active: [], sky: { grown: 0 },
} satisfies Partial<Record<keyof Player, unknown>> as unknown as Player

/** Everything somebody can see. `WATCHER` has no seat, and sees what lies open to everyone who plays. */
export function viewFor(state: TarokerState, seat: Seat): TarokerView {
  const { dealer, round, tiebreak, inRound, phase, turn, soFar, winners, champions, pending, settings } = state
  const own = seat === WATCHER ? NO_ONE : state.players[seat]
  const { choosing: yours } = own
  // Once you have begun, what you laid on your altar is in play. Only you know that until everyone is ready.
  const you: Player = yours?.isReady ? { ...own, ...withAltarInPlay(own, yours.altar) } : own
  const isOpen = phase === 'roundEnd' || phase === 'gameOver'
  const hides = (other: Seat, hand: { faceDown?: true }) => hand.faceDown === true && other !== seat && !isOpen
  // Hands from before were turned over when their round ended.
  const began = state.log.findLastIndex(({ type }) => type === 'round')
  return {
    settings,
    you: seat,
    ...(seat === WATCHER && { watching: true as const }),
    hand: you.hand.filter((card) => !isBlind(card)),
    blind: you.hand.flatMap((card, at) => (isBlind(card) ? [{ key: keyOf(card), at }] : [])),
    ...(you.deck && { deck: you.deck }),
    themes: you.themes,
    tarots: you.tarots,
    ...(you.sky.returned && { returned: you.sky.returned }),
    tarotsToDraw: you.tarotDeck.length + you.usedTarots.length,
    rituals: you.rituals,
    altar: yours && !yours.isReady ? yours.altar : [],
    ritualDeck: [...you.ritualDeck].sort((a, b) => a - b),
    usedRituals: you.usedRituals,
    nextCards: you.draw.slice(0, sumOf(worksOf(you.active), 'showsNext')),
    discards: you.discards,
    players: state.players.map((each, other) => {
      const player = other === seat ? you : each
      const played = tableHands(player, state).map((hand) => (hides(other, hand) ? faceDown(hand) : hand))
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
        aside: player.aside.length,
        isChoosing: phase === 'themes' ? player.themes === null : choosing !== null && !choosing.isReady,
        active,
        gains: player.gains,
        // The kind of a hand that lies face down is a secret.
        sky: { grown: player.sky.grown, kind: other !== seat && !isOpen && player.played.some(({ faceDown }) => faceDown) ? null : player.sky.kind },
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
    // Which hands and Kings they were would give away a hand that lies face down.
    soFar: turn === seat ? soFar : { ...soFar, kings: 0, ...(soFar.chain && { chain: [] }) },
    pending: pending && pendingFor(state, pending, seat),
    constellation: state.constellation,
    roll: state.roll,
    raceOver: state.raceOver,
    handSize: handSizeOf(you, state),
    ...roundLimits(state),
    winners,
    champions,
    tiebreakNext: phase === 'roundEnd' && stillTied(state).length > 1,
    log: state.log.map((entry, at) => entryFor(entry, seat, at > began && !isOpen)),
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
  if (effect.mine && on.seat !== view.you) return 'That only goes on one of your own hands.'
  const cards = hand.cards.map(({ card }) => card)
  return misfit(view, tarot, hand.hand, { seat: on.seat, cards, left: view.hand, count: view.players[view.you].cardsInHand, isNew: false })
}
/** Why a Tarot does not suit a hand, on the table or about to be. */
function misfit(view: TarokerView, tarot: TarotId, hand: HandId, target: Target): string | null {
  const { highCardOnly, fits } = TAROTS[tarot]
  return highCardOnly && hand !== 'high-card' ? 'That only goes on a High Card.' : (fits?.(view, target) ?? null)
}

/**
 * Why a Tarot cannot be played as part of a hand, or null when it can. `picked` are the names of all the cards that go
 * into it, and `made` is the hand that they will be, or null when there are blind ones and nobody can say.
 */
export function cannotJoin(view: TarokerView, tarot: TarotId, picked: readonly string[], made: { hand: HandId; cards: TableCard[] } | null): string | null {
  const { play, highCardOnly, needsSight } = TAROTS[tarot]
  if (play !== 'on-or-with') return 'That Tarot is not played with a hand.'
  // Whether it would be the right hand must not be given away either.
  if (!made && (needsSight || (highCardOnly && picked.length > 1))) return 'Nobody can say yet what hand that will be.'
  const left = view.hand.filter((card) => !picked.includes(keyOf(card)))
  return misfit(view, tarot, made?.hand ?? 'high-card', { seat: view.you, cards: made?.cards ?? [], left, count: view.players[view.you].cardsInHand - picked.length, isNew: true })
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
