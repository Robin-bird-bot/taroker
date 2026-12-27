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
  /** Whose move it is, or null when the game is between rounds or over. */
  toAct(state: State): Seat | null
}
