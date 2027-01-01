/*
 * How long a computer player stops to think before it acts, in milliseconds. `luck` runs from 0 to 1 and comes from
 * whoever runs the game: a device, or the server for a room.
 */

/** 1 to 2.5 seconds, a little different each time, and longer when it has more to weigh up: `weight` runs from 0, nothing to decide, to 1. */
export const thinking = (weight: number, luck: number) => 1000 + 1000 * Math.max(0, Math.min(1, weight)) + 500 * luck

/** At the altar, where everyone chooses at the same time: 4 to 14 seconds, longer with more to place. */
export const choosing = (places: number, luck: number) => 3000 + 1000 * places + 8000 * luck

/** Warot's opening cards while a person still puts down theirs: whenever it likes, 1.6 to 5.1 seconds. */
export const placingBeside = (luck: number) => 1600 + luck * 3500

/** Warot's opening cards once nobody else has any to put down, and everything it chooses between rounds. */
export const placing = (luck: number) => 380 + luck * 420

/** At an auction: half a second to a second for the first gem of a turn, and less for the next one. */
export const bidding = (laid: number, luck: number) => (laid === 0 ? 500 + luck * 450 : 260 + luck * 200)
/** Looking over the lots before the bell, and choosing War items: 1.2 to 3 seconds. */
export const browsing = (luck: number) => 1200 + luck * 1800
