import { lasting } from '../feel/run'

/**
 * How long a computer player stops to think before it acts, in milliseconds: 1 to 2.5 seconds, a little different
 * each time, and longer when it has more to weigh up. `weight` runs from 0, nothing to decide, to 1.
 */
export const thinkingTime = (weight: number, luck = Math.random()) => lasting(1000 + 1000 * Math.max(0, Math.min(1, weight)) + 500 * luck)
