import { randomBelow, type Seed } from './random'

/*
 * What kind of computer player somebody is: how well it thinks, and how it likes to play. Which ones there are is in
 * `src/data/bot-archetypes.json`. The names are all this file knows. What they mean is up to the computer players of each game.
 */

/** How a computer player really plays. It is never told to anybody before the game is over. */
export interface Brain {
  level: string
  archetype: string
}
/** What somebody has chosen for a computer player. Either can be left to chance. */
export type Chosen = Brain
export const RANDOM = 'random'
/** For every computer player nobody has chosen anything for. */
export const USUAL: Chosen = { level: 'normal', archetype: RANDOM }
/** For one that goes on for somebody who has lost the connection or has left. */
export const STAND_IN: Brain = { level: 'normal', archetype: 'tactical' }
/** For players a game brings along by itself. */
export const MASTER: Brain = { level: 'hard', archetype: 'tactical' }

export interface Kind {
  id: string
  name: string
  /** One line for the question marks. */
  says: string
}
/** Which ones there are in a game. */
export interface Kinds {
  levels: readonly Kind[]
  archetypes: readonly Kind[]
}

const isOne = (kinds: readonly Kind[], id: unknown): id is string => kinds.some((kind) => kind.id === id)
/** A choice that came from a device or an old save. What does not exist, or not any more, becomes the usual. */
export function readChosen(from: unknown, { levels, archetypes }: Kinds): Chosen {
  const { level, archetype } = (typeof from === 'object' && from !== null ? from : {}) as Partial<Record<keyof Chosen, unknown>>
  return {
    level: level === RANDOM || isOne(levels, level) ? level : USUAL.level,
    archetype: archetype === RANDOM || isOne(archetypes, archetype) ? archetype : USUAL.archetype,
  }
}
/** Decides what was left to chance, when a game begins. */
export function settleBrain(from: unknown, kinds: Kinds, seed: Seed): Brain {
  const { level, archetype } = readChosen(from, kinds)
  const [oneLevel, next] = randomBelow(kinds.levels.length, seed)
  const [oneArchetype] = randomBelow(kinds.archetypes.length, next)
  return { level: level === RANDOM ? kinds.levels[oneLevel].id : level, archetype: archetype === RANDOM ? kinds.archetypes[oneArchetype].id : archetype }
}
/** "Hard Defensive". */
export const brainName = ({ level, archetype }: Brain, { levels, archetypes }: Kinds) =>
  [levels.find(({ id }) => id === level)?.name, archetypes.find(({ id }) => id === archetype)?.name].filter(Boolean).join(' ')
