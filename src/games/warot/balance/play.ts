import type { Seat } from '../../../engine/turns'
import { BOT_KINDS } from '../../../data'
import { chooseMove, measuring, newMemory, watch, type Memory } from '../bots'
import { chosenItems } from '../bots/before'
import { gameChance } from '../bots/position'
import type { LogEntry } from '../log'
import { warot, type WarotAction } from '../rules'
import { cardsLeft } from '../rounds'
import type { ItemChoice, WarotState } from '../state'

/*
 * The balance test: how strong is each spell, War item, spoil and pack? It lets computer players play the same round twice,
 * once with the thing and once without it, and counts. It only ever plays. No rule and no number is changed by it.
 */

/** Somebody who has to use every War item they have, in one of the ways that `may` allows. */
export interface Force {
  seat: Seat
  may: (choice: ItemChoice) => boolean
}
/** Goes on with two bots until `isOver` says so, or the game ends. */
export const playOn = (from: WarotState, seed: number, care: number, isOver: (state: WarotState) => boolean, force?: Force): WarotState => playing(from, seed, care, isOver, force).state
/** The same, and what both of them remember by then. */
export function playing(from: WarotState, seed: number, care: number, isOver: (state: WarotState) => boolean, force?: Force): { state: WarotState; memories: Memory[] } {
  let state = from
  // Every archetype gets its turn, and always the same two in the same situation.
  const { archetypes } = BOT_KINDS.warot
  const mind = measuring(care)
  let memories: Memory[] = [0, 1].map((seat) => ({ ...newMemory(seed + seat * 7919 + 1, { level: 'hard', archetype: archetypes[Math.floor(seed / (seat ? archetypes.length : 1)) % archetypes.length].id }), read: from.log.length }))
  for (let step = 0; step < 20_000; step++) {
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat], mind))
    if (state.phase === 'gameOver' || isOver(state)) return { state, memories }
    const [seat] = warot.waitingFor(state)
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const view = views[seat]
      const chosen = seat === force?.seat && view.arming
        ? chosenItems({ ...view, arming: { ...view.arming, choices: view.arming.choices.filter(force.may) } }, memories[seat], Math.ceil(care / 2), true)
        : chooseMove(view, memories[seat], mind)
      // Choosing War items does not change what they guess later, so that two rounds stay as alike as they can be.
      memories[seat] = state.phase === 'arming' ? { ...chosen.memory, seed: memories[seat].seed } : chosen.memory
      action = chosen.action
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`${result.reason} ${JSON.stringify(action)}`)
    state = result.state
  }
  throw new Error('It never ended')
}

export interface Outcome {
  /** How many of the rounds this player won. A draw is half a round. */
  rounds: number
  /** The chance to win the game: 0 or 1 when it is over, and by the cards that are left before that. */
  game: number
  log: LogEntry[]
}
/** Plays so many rounds and says what came of them for this player. */
export function playRounds(from: WarotState, seat: Seat, seed: number, care: number, count: number, force?: Force): Outcome {
  const last = from.round + count - 1
  // What a Tarot does for whoever lost still belongs to the round. They get it once it goes on from there.
  const isOpen = ({ players }: WarotState) => players.some(({ todo }) => todo.some(({ type }) => type === 'takeBack' || type === 'judge'))
  const isEnd = (state: WarotState) => state.round > last || (state.round === last && state.phase === 'between' && !isOpen(state))
  const end = playOn(from, seed, care, isEnd, force)
  const log = end.log.slice(from.log.length)
  const played = log.flatMap((entry) => (entry.type === 'roundEnd' ? [entry.winner === null ? 0.5 : +(entry.winner === seat)] : []))
  return { rounds: played.reduce((sum, won) => sum + won, 0) / Math.max(1, played.length), game: chanceOf(end, seat), log }
}
/** The chance to win from here: known when the game is over, and otherwise what thousands of games say about so many cards. */
export const chanceOf = (end: WarotState, seat: Seat) =>
  end.phase === 'gameOver' ? (end.champion === null ? 0.5 : +(end.champion === seat)) : gameChance(cardsLeft(end.players[seat]), cardsLeft(end.players[1 - seat]))
