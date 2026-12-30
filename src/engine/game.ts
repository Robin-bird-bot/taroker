import type { Seat } from './turns'

/** What `applyAction` gives back: the new state, or why the action is not allowed. */
export type Outcome<State> = { ok: true; state: State } | { ok: false; reason: string }

export const allowed = <State>(state: State): Outcome<State> => ({ ok: true, state })
export const refused = (reason: string): { ok: false; reason: string } => ({ ok: false, reason })

/** What every game provides. People, bots and online players all go through these. */
export interface GameRules<State, Action, View> {
  applyAction(state: State, action: Action): Outcome<State>
  /** Only what this seat may see: no hands of other players, no deck order, no seed. */
  viewFor(state: State, seat: Seat): View
  /**
   * Everyone the game is waiting for: whose turn it is, or who must answer a choice. It can be more than one,
   * as when both players place cards at once. Empty when the game is between rounds or over.
   */
  waitingFor(state: State): Seat[]
}
/** A game that can be watched. */
export interface Watchable<State, View> {
  /** What somebody sees who only looks on: only what lies open to everyone who plays. */
  watch(state: State): View
}
