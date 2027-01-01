import type { Seat } from '../../../engine/turns'
import { altarRefusal, freePlaces, partnersOf, stillHeld } from '../altar'
import { worthNow } from '../bots/altar'
import { gameChance } from '../bots/chances'
import { mindOf, type Mind } from '../bots/levels'
import { MOST_STACKS } from '../burdens'
import { CONSTELLATION_IDS, type ConstellationId } from '../constellations'
import { RITUAL_IDS } from '../rituals'
import { createGame, taroker, type TarokerAction } from '../rules'
import { newSkies } from '../skies'
import { TAROT_IDS, tarotOf, withPlayer, type RitualId, type TarokerState, type TarotId } from '../state'
import { THEMED_IDS, THEMES, type Theme } from '../themes'
import { fullScore, tableHands } from '../view'
import { seated, step, type Player } from './play'

/*
 * What a card is worth: the same round is played twice from the same position, by the same players with the same luck,
 * once with the card and once without it. Everything else stays as it was, so the difference is what the card did.
 */

export const ARCHETYPES = ['tactical', 'gambler', 'steady', 'hostile', 'builder']
/** As good as Hard, with a little less imagination, so that many more rounds can be played. */
const lighter = (archetype: string): Mind => ({ ...mindOf({ level: 'hard', archetype }), guesses: 20, tries: 3, looks: 6 })

/** What can be tried: `tarot star`, `ritual 54`, `burden fiery 3`. */
export type Item = string
export const ITEMS: Item[] = [
  ...[...TAROT_IDS, ...THEMED_IDS].filter((id, i, all) => all.indexOf(id) === i).map((id) => `tarot ${id}`),
  ...RITUAL_IDS.map((id) => `ritual ${id}`),
  ...THEMES.flatMap((theme) => [1, 3, MOST_STACKS].map((stacks) => `burden ${theme} ${stacks}`)),
]

/** A game between quick players, just after one of its first rounds. Nobody has won it yet, and seat 0 has no Burdens. */
export function position(luck: number, seats: number): TarokerState {
  const players = Array.from({ length: seats }, (_, i) => seated('simple', luck + i * 7919))
  const rounds = 1 + (luck % 3)
  let state = createGame(players.map((_, i) => `Bot ${i + 1}`), luck)
  while (!(state.phase === 'roundEnd' && state.round >= rounds && state.players.every(({ wins }) => wins < state.settings.wins))) {
    if (state.phase === 'gameOver') return position(luck + 1_000_003, seats)
    state = step(state, players)
  }
  return withPlayer(state, 0, () => ({ burdens: [], owed: [] }))
}

/** The same position, but whoever wins the next round wins the game. Nobody has a reason to save a Tarot for later. */
export const deciding = (state: TarokerState): TarokerState => ({ ...state, players: state.players.map((player) => ({ ...player, wins: state.settings.wins - 1 })) })

export interface Came {
  /** Whether seat 0 won the round, or what part of it, and how far it was ahead of the best of the others. */
  won: number
  points: number
  /** What that means for the game, if everybody is equally good from then on. */
  game: number
  used: boolean
}
const nextRound = (state: TarokerState) => must(state, { type: 'nextRound' })
function must(state: TarokerState, action: TarokerAction): TarokerState {
  const result = taroker.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

/** Puts this Tarot into somebody's hand, as one more. */
function giveTarot(state: TarokerState, seat: Seat, id: string): TarokerState {
  const { tarots, tarotDeck } = state.players[seat]
  const held = [id, `${id}#2`, `${id}#3`].find((name) => !tarots.includes(name as TarotId) && !tarotDeck.includes(name as TarotId)) as TarotId
  return withPlayer(state, seat, () => ({ tarots: [...tarots, held] }))
}
/**
 * Plays the round that comes after this position, with something added for seat 0. Null when it could not be added.
 * `against` is what seat 1 holds besides, to see whether that is an answer to it.
 */
export function playWith(before: TarokerState, luck: number, item: Item | null, against: Item | null = null): Came | null {
  const [what, which, stacks] = (item ?? '').split(' ')
  const players = before.players.map((_, seat) => seated(lighter(ARCHETYPES[(Math.floor(luck / 3) + seat * (1 + (luck % 4))) % ARCHETYPES.length]), luck + seat * 7919))
  let state = before
  if (what === 'burden') state = withPlayer(state, 0, () => ({ owed: [{ id: which as Theme, stacks: Number(stacks) }] }))
  state = nextRound(state)
  if (what === 'tarot') state = giveTarot(state, 0, which)
  if (against) {
    const [kind, id] = against.split(' ')
    const ready = kind === 'tarot' ? giveTarot(state, 1, id) : lay(state, 1, Number(id) as RitualId)
    if (!ready) return null
    state = ready
  }
  if (what === 'ritual') {
    const ready = offer(state, which === 'none' ? IDLE : (Number(which) as RitualId), players[0])
    if (!ready) return null
    state = ready
  }
  let used = what === 'burden' || what === 'ritual'
  const { round, tiebreak } = state
  while (state.phase === 'playing' || state.phase === 'rituals') {
    state = step(state, players, undefined, (_, action) => {
      if (what !== 'tarot' || !('seat' in action) || action.seat !== 0) return
      if (action.type === 'tarot' && tarotOf(action.tarot) === which) used = true
      if (action.type === 'play' && action.tarots?.some((held) => tarotOf(held) === which)) used = true
    })
    if (state.round !== round || state.tiebreak !== tiebreak) break
  }
  const scores = state.players.map((player) => fullScore(player, tableHands(player, state)))
  const won = state.winners.includes(0) ? 1 / state.winners.length : 0
  const needs = state.players.map(({ wins }) => state.settings.wins - wins)
  return { won, points: scores[0] - Math.max(...scores.slice(1)), game: gameChance(needs[0], needs.slice(1)), used }
}

/** Puts this Ritual on somebody's altar. Null when it cannot lie there. */
function lay(before: TarokerState, seat: Seat, id: RitualId): TarokerState | null {
  if (before.phase !== 'rituals') return null
  const state = withPlayer(before, seat, ({ rituals, active, ritualDeck }) => ({
    rituals: [id, ...rituals.filter((each) => each !== id)], active: active.filter((each) => each.id !== id), ritualDeck: ritualDeck.filter((each) => each !== id),
  }))
  const view = taroker.viewFor(state, seat)
  if (freePlaces(view) <= 0) return null
  const partners = partnersOf(view, id)
  const partner = partners?.reduce<RitualId | undefined>((best, each) => (best === undefined || worthNow(view, each) > worthNow(view, best) ? each : best), undefined)
  if (altarRefusal(view, id, partner) || (partners && partner === undefined) || !stillHeld(view).includes(id)) return null
  return must(state, { type: 'place', seat, ritual: id, ...(partner !== undefined && { partner }) })
}
/**
 * Relic of Fortune does nothing until the round is over. It lies there in place of none, so that the player has just as
 * many places and choices with a Ritual as without one. An empty place would not do: it could not change old Sigils then.
 */
const IDLE: RitualId = 66
/** Seat 0 fills its altar as it likes, but one place is for this Ritual. */
function offer(before: TarokerState, id: RitualId, player: Player): TarokerState | null {
  const laid = lay(before, 0, id)
  if (!laid) return null
  let state = laid
  const players = state.players.map(() => player)
  for (let steps = 0; steps < 20; steps++) {
    const view = taroker.viewFor(state, 0)
    if (!view.players[0].isChoosing) return state
    const { waitingFor } = taroker
    if (waitingFor(state)[0] !== 0) return state
    state = step(state, players)
  }
  return state
}

/** What a Constellation makes of a round. */
export interface Under {
  /** Turns until the round was over, and the average score. */
  turns: number
  points: number
  /** Whether whoever led after everyone's first hand won. Null when nobody led. */
  leaderWon: number | null
  /** What part of the round each archetype won, and that of a strong player against a weak one. */
  shares: Record<string, number>
}
/** The next round, under a sky of our choice. */
export function playUnder(before: TarokerState, luck: number, sky: ConstellationId, who?: string[]): Under {
  const names = who ?? before.players.map((_, seat) => `hard ${ARCHETYPES[(Math.floor(luck / 3) + seat * (1 + (luck % 4))) % ARCHETYPES.length]}`)
  const players = names.map((name, seat) => {
    const [level, archetype] = name.split(' ')
    return seated(level === 'hard' ? lighter(archetype) : (name as `${string} ${string}`), luck + seat * 7919)
  })
  let state = nextRound({ ...before, skies: newSkies(Array<ConstellationId>(60).fill(sky)) })
  let leader: Seat | null | undefined
  const { round, tiebreak } = state
  while ((state.phase === 'playing' || state.phase === 'rituals') && state.round === round && state.tiebreak === tiebreak) {
    state = step(state, players)
    if (leader === undefined && state.phase === 'playing' && state.players.every(({ played }) => played.length > 0)) {
      const scores = state.players.map((player) => fullScore(player, tableHands(player, state)))
      const most = Math.max(...scores)
      leader = scores.filter((score) => score === most).length === 1 ? scores.indexOf(most) : null
    }
  }
  const scores = state.players.map((player) => fullScore(player, tableHands(player, state)))
  const shareOf = (seat: Seat) => (state.winners.includes(seat) ? 1 / state.winners.length : 0)
  const shares: Record<string, number> = {}
  names.forEach((name, seat) => (shares[name] = (shares[name] ?? 0) + shareOf(seat)))
  return {
    turns: state.players.reduce((sum, { turns }) => sum + turns, 0) / state.players.length,
    points: scores.reduce((sum, score) => sum + score, 0) / scores.length,
    leaderWon: leader === undefined || leader === null ? null : shareOf(leader),
    shares,
  }
}
export const SKIES = CONSTELLATION_IDS
