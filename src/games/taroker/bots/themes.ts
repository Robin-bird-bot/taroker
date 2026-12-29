import { randomBelow, shuffle, type Seed } from '../../../engine/random'
import { THEMES, type Theme } from '../themes'

/** At most this many themes for a computer player. */
const MOST = 3

/** The themes a computer player takes: up to three, by chance. The chance comes from whoever runs the game. */
export function chooseThemes(luck: Seed): Theme[] {
  const [count, next] = randomBelow(MOST + 1, luck)
  return shuffle(THEMES, next)[0].slice(0, count)
}
