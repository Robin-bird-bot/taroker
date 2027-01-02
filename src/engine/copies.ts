import { shuffle, type Seed } from './random'

/*
 * Decks that players put together themselves can hold several copies of a card. Each copy needs a name of its own, so that
 * one of them can be played while the others stay. Others may see that name, so it must not say how many there are: the
 * numbers are given by chance, also to a card that is there only once.
 */

/** The most copies of one card in a deck. */
export const MOST_COPIES = 4

/** Numbers for this many copies of one card, from 1. */
export function copyNumbers(count: number, seed: Seed): [number[], Seed] {
  const [numbers, next] = shuffle(Array.from({ length: Math.max(MOST_COPIES, count) }, (_, i) => i + 1), seed)
  return [numbers.slice(0, count), next]
}
