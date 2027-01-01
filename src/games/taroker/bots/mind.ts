import { STAND_IN, type Brain } from '../../../engine/brains'
import type { Seed } from '../../../engine/random'
import type { TarokerAction } from '../rules'
import type { TarokerView } from '../view'
import { chooseMove } from '.'

/* A computer player with a mind of its own: how well it thinks, how it likes to play, and what it has noticed. */

/** Plain data, kept beside the game and never in it. */
export interface Memory {
  brain: Brain
  /** For whatever it leaves to chance. */
  seed: Seed
}
export const newMemory = (seed: Seed, brain: Brain = STAND_IN): Memory => ({ brain, seed })
/** Takes in how things stand now. */
export const watch = (memory: Memory, _view: TarokerView): Memory => memory
/** What it does now. If anything goes wrong, the simple player moves. */
export const think = (view: TarokerView, memory: Memory): { action: TarokerAction; memory: Memory } => ({ action: chooseMove(view), memory })
