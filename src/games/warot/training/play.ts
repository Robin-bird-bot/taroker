import { STAND_IN } from '../../../engine/brains'
import type { Seat } from '../../../engine/turns'
import * as bots from '../bots'
import type { Traits } from '../bots/style'
import { withDecks, type OwnDeck } from '../decks'
import { createGame, warot, type WarotAction } from '../rules'
import { CARDS_ONLY, STANDARD, type WarotSettings } from '../settings'
import type { WarotState } from '../state'
import { createTournament, tournament, type TournamentAction } from '../tournament'
import * as many from '../tournamentBots'

type Memory = bots.Memory
type Mind = bots.Mind

/*
 * Whole games between characters: computer players with some level and some traits. Says who won and how each of them played.
 * Used to train them (`npm run train`). Never part of the app.
 */

export interface Character {
  name: string
  level?: string
  archetype?: string
  /** Instead of the traits of its archetype. */
  traits?: Traits
  /** Instead of what its level says. */
  mind?: Partial<Mind>
  /** Thinks the way computer players did in an older version: a file in `OLDER`. */
  from?: string
  /** The deck they bring. Either everybody in a game has one, or nobody. */
  deck?: OwnDeck
}
/** Computer players from older versions, so that new ones never only learn to beat each other. */
export const OLDER: Record<string, { bots: typeof bots; many: typeof many }> = {}
const headOf = (one: Character) => (one.from ? OLDER[one.from] : { bots, many })
/** What somebody did in a game, counted. */
export interface Habits {
  turns: number
  attacks: number
  /** Of these: on a card it did not know. */
  blind: number
  draws: number
  plays: number
  spells: number
  rounds: number
  won: number
  /** How long the rounds were, in turns of both. */
  length: number
  /** Cards of its own that died or were lost with a round, in rounds it won and in rounds it lost. */
  paidWon: number
  paidLost: number
  /** What it holds at the end of its own turns: mana, and how many of its cards in play the other one knows, in parts. */
  mana: number
  open: number
}
const none = (): Habits => ({ turns: 0, attacks: 0, blind: 0, draws: 0, plays: 0, spells: 0, rounds: 0, won: 0, length: 0, paidWon: 0, paidLost: 0, mana: 0, open: 0 })

export interface Result {
  /** Which character won, by its place in the list. Null for a draw. */
  champion: number | null
  /** How many rounds each of them won. */
  wins: number[]
  habits: Habits[]
}
export const brainOf = ({ level, archetype }: Character) => ({ level: level ?? STAND_IN.level, archetype: archetype ?? STAND_IN.archetype })
export const mindFor = (one: Character): Mind => ({ ...(headOf(one).bots.mindOf ?? bots.mindOf)({ brain: brainOf(one) }), ...one.mind })
const memoryOf = (one: Character, seed: number): Memory => ({ ...headOf(one).bots.newMemory(seed, brainOf(one)), ...(one.traits && { traits: one.traits }) })

const left = ({ deck, hand, lanes }: WarotState['players'][number]) => deck.length + hand.length + lanes.filter(Boolean).length

/** What they play with. */
const settingsFor = (all: Character[], isPlain: boolean): [WarotSettings, OwnDeck[]?] => {
  const decks = all.flatMap(({ deck }) => deck ?? [])
  return decks.length === all.length ? [withDecks(STANDARD), decks] : [isPlain ? CARDS_ONLY : STANDARD]
}

/** A game for two. */
export function playTwo(seed: number, two: Character[], isPlain = false, look?: (state: WarotState, memories: Memory[]) => void): Result {
  let state = createGame(['A', 'B'], seed, ...settingsFor(two, isPlain))
  const minds = two.map(mindFor)
  const heads = two.map((one) => headOf(one).bots)
  let memories = two.map((one, seat) => memoryOf(one, seed * 31 + seat + 1))
  const habits = two.map(none)
  const wins = [0, 0]
  let had = state.players.map(left)
  let began = 0
  for (let step = 0; step < 20_000; step++) {
    if (state.phase === 'gameOver') return { champion: state.champion, wins, habits }
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => heads[seat].watch(memory, views[seat], two[seat].from ? undefined : minds[seat]))
    const [seat] = warot.waitingFor(state) as (Seat | undefined)[]
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      look?.(state, memories)
      const chosen = heads[seat].chooseMove(views[seat], memories[seat], minds[seat])
      memories[seat] = chosen.memory
      action = chosen.action
      if (state.phase === 'playing' && !state.pending) {
        const own = habits[seat]
        if (action.type === 'attack') {
          own.attacks++
          if (!views[seat].players[1 - seat].lanes[action.target]?.card && !memories[seat].known[action.target]) own.blind++
        } else if (action.type === 'draw') own.draws++
        else if (action.type === 'play') own.plays++
        else if (action.type === 'cast') own.spells++
        if (action.type !== 'askDraw') {
          const { lanes, mana } = state.players[seat]
          const inPlay = lanes.flatMap((held) => (held ? [held.key] : []))
          own.turns++
          own.mana += mana.red + mana.blue + mana.white
          own.open += inPlay.length > 0 ? inPlay.filter((key) => memories[seat].shown?.includes(key)).length / inPlay.length : 0
        }
      }
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: ${result.reason} ${JSON.stringify(action)}`)
    const was = state.phase
    state = result.state
    if (was !== state.phase && (state.phase === 'roundEnd' || state.phase === 'gameOver')) {
      const now = state.players.map(left)
      habits.forEach((own, at) => {
        own.rounds++
        own.length += state.turns - began
        if (state.winner === at) own.won++
        if (state.winner === at) own.paidWon += had[at] - now[at]
        else own.paidLost += had[at] - now[at]
      })
      began = state.turns
      if (state.winner !== null) wins[state.winner]++
      had = now
    }
    if (was !== state.phase && state.phase === 'playing') had = state.players.map(left)
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}

/** A tournament for three to eight. */
export function playMany(seed: number, all: Character[], isPlain = false): Result {
  let state = createTournament(all.map(({ name }) => name), seed, ...settingsFor(all, isPlain))
  // One more for the Reaper.
  const everyone: Character[] = [...all, { name: 'Reaper', level: 'hard', archetype: 'tactical' }]
  const minds = everyone.map(mindFor)
  const memories = everyone.map((one, seat): many.Memory => ({ round: 0, seed: seed * 31 + seat, duel: memoryOf(one, seed * 31 + seat) }))
  for (let step = 0; step < 60_000; step++) {
    if (state.phase === 'over') return { champion: state.champion, wins: state.entrants.map(({ wins }) => wins), habits: [] }
    const waiting = tournament.waitingFor(state)
    const seat = waiting[step % waiting.length]
    const view = tournament.viewFor(state, seat)
    const head = headOf(everyone[seat]).many
    const chosen = head.chooseMove(view, head.watch(memories[seat], view), minds[seat])
    memories[seat] = chosen.memory
    const result = tournament.applyAction(state, chosen.action as TournamentAction)
    if (!result.ok) throw new Error(`Seed ${seed}: ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the tournament did not finish`)
}
export const play = (seed: number, all: Character[], isPlain = false) => (all.length === 2 ? playTwo(seed, all, isPlain) : playMany(seed, all, isPlain))
