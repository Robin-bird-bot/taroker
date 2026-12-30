/*
 * How long a computer player stops to think before it acts, in milliseconds. `luck` runs from 0 to 1 and comes from
 * whoever runs the game: a device, or the server for a room.
 */

/** 1 to 2.5 seconds, a little different each time, and longer when it has more to weigh up: `weight` runs from 0, nothing to decide, to 1. */
export const thinking = (weight: number, luck: number) => 1000 + 1000 * Math.max(0, Math.min(1, weight)) + 500 * luck

/** At the altar, where everyone chooses at the same time: 4 to 14 seconds, longer with more to place. */
export const choosing = (places: number, luck: number) => 3000 + 1000 * places + 8000 * luck

/** Warot's opening cards: one goes down shortly after each of the other player's. */
export const placing = (luck: number) => 380 + luck * 420
