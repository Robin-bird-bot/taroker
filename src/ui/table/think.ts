import { lasting } from '../feel/run'

/**
 * How long a computer player stops to think before it acts, in milliseconds: 1 to 2.5 seconds, a little different
 * each time, and longer when it has more to weigh up. `weight` runs from 0, nothing to decide, to 1.
 */
export const thinkingTime = (weight: number, luck = Math.random()) => lasting(1000 + 1000 * Math.max(0, Math.min(1, weight)) + 500 * luck)

/** How long one takes at the altar, where everyone chooses at the same time: 4 to 14 seconds, longer with more to place. */
export const choosingTime = (places: number, luck = Math.random()) => lasting(3000 + 1000 * places + 8000 * luck)
