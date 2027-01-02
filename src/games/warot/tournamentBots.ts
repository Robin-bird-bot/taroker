import type { Brain } from '../../engine/brains'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import * as bots from './bots'
import type { OwnDeck } from './decks'
import type { WarotSettings } from './settings'
import { createTournament, tournament, type TournamentAction, type TournamentState, type TournamentView } from './tournament'
import type { WarotView } from './view'

/*
 * A computer player in a tournament. A round is a game against one other player, so it plays it like any other, and forgets
 * the cards of that player afterwards.
 */

export { quickly } from './bots'

export interface Memory {
  /** The round it remembers something of. */
  round: number
  seed: Seed
  duel: bots.Memory
}
export const newMemory = (seed: Seed, brain?: Brain): Memory => ({ round: 0, seed, duel: bots.newMemory(seed, brain) })

const ownRound = ({ duel, log }: TournamentView): WarotView | null => duel && { ...duel, log }

export function watch(memory: Memory, view: TournamentView): Memory {
  const mine = ownRound(view)
  // Another round is against somebody else. What kind of player it is itself stays the same.
  const { brain, traits, habit } = memory.duel
  const now = memory.round === view.round ? memory : { ...memory, round: view.round, duel: { ...bots.newMemory(memory.seed + view.round * 7919, brain), habit, ...(traits && { traits }) } }
  return mine ? { ...now, duel: bots.watch(now.duel, mine) } : now
}

/** Only for somebody the tournament waits for. */
export function chooseMove(view: TournamentView, memory: Memory, mind?: bots.Mind): { action: TournamentAction; memory: Memory } {
  const { you: seat, stage, options, hall, log } = view
  const mine = ownRound(view)
  if (stage === 'tarot' && options) {
    const tarots = options.flatMap((offer) => ('tarot' in offer ? [offer.tarot] : []))
    return { action: { type: 'pick', seat, option: bots.firstTarot(tarots, memory.duel, mind) }, memory }
  }
  if (stage === 'meeting') return { action: { type: 'meet', seat }, memory }
  if (hall) {
    const { action, memory: duel } = bots.chooseMove({ ...hall.game, log }, memory.duel, mind)
    return { action: { ...action, seat } as TournamentAction, memory: { ...memory, duel } }
  }
  if (!mine || mine.phase === 'roundEnd') return { action: { type: 'nextRound', seat }, memory }
  const { action, memory: duel } = bots.chooseMove(mine, memory.duel, mind)
  return { action: { ...action, seat } as TournamentAction, memory: { ...memory, duel } }
}

/** The moves it thinks best in its turn, as in a game for two. */
export function bestMoves(view: TournamentView, { duel }: Memory): { action: TournamentAction; worth: number }[] {
  const mine = ownRound(view)
  return mine && !view.hall && mine.phase === 'playing' ? bots.bestMoves(mine, duel).map(({ action, worth }) => ({ action: { ...action, seat: view.you } as TournamentAction, worth })) : []
}

export const hardness = (view: TournamentView, { duel }: Memory): number => {
  const mine = ownRound(view)
  return mine && !view.hall ? bots.hardness(mine, duel) : 0
}

/** Plays a whole tournament with a bot in every seat, quickly and not always well. Used to check the rules, and that tournaments always finish. */
export function playBotTournament(players: number, seed: Seed, onState?: (state: TournamentState) => void, settings?: WarotSettings, { mind, whim = 0, brains = [] }: bots.Style = bots.WILD, decks?: readonly OwnDeck[]): TournamentState {
  let state = createTournament(Array.from({ length: players }, (_, i) => `Bot ${i + 1}`), seed, settings, decks)
  // One more for the Reaper.
  let memories = Array.from({ length: players + 1 }, (_, seat) => newMemory(seed + seat + 1, brains[seat]))
  for (let step = 0; step < 40_000; step++) {
    onState?.(state)
    if (state.phase === 'over') return state
    const waiting = tournament.waitingFor(state)
    if (waiting.length === 0) throw new Error(`Seed ${seed}: nobody can do anything`)
    // Not always the same one first, so that the rounds that go on side by side get mixed up.
    const seat: Seat = waiting[step % waiting.length]
    const view = tournament.viewFor(state, seat)
    const chosen = chooseMove(view, watch(memories[seat], view), mind)
    memories = memories.with(seat, chosen.memory)
    // Saying that they are ready is not a move of the round.
    const isMove = whim > 0 && chosen.action.type !== 'meet' && chosen.action.type !== 'nextRound'
    const any = isMove ? bots.onAWhim((view.hall?.game ?? view.duel)?.actions ?? [], whim, chosen.memory.duel.seed) : null
    const result = tournament.applyAction(state, any ? ({ ...any, seat } as TournamentAction) : chosen.action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the tournament did not finish`)
}
