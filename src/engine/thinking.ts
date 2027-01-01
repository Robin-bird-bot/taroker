/*
 * How long a computer player stops to think before it acts, in milliseconds. `luck` runs from 0 to 1 and comes from
 * whoever runs the game: a device, or the server for a room.
 */

/** 0.9 to 3.1 seconds, a little different each time, and longer when it takes its time: `weight` runs from 0, nothing to decide, to 1. */
export const thinking = (weight: number, luck: number) => 900 + 1700 * Math.max(0, Math.min(1, weight)) + 500 * luck

/** Out of one number from 0 to 1, another one that has nothing to do with it. */
const another = (luck: number, which: number) => (luck * 997 * which + 0.37 * which) % 1
/** How often Hard takes the longer the easier a move is, and the other way round. */
const LIES = 0.2
/**
 * How much somebody takes their time over a choice, as far as others can tell. Whoever plays Easy or Normal does so honestly:
 * `hardness` is how hard the choice is for them, from 0 to 1. With Hard it says nothing, and now and then it lies. How long
 * anything was really computed has nothing to do with it.
 */
export function pondering(level: string, hardness: number, luck: number): number {
  if (level !== 'hard') return hardness
  return another(luck, 2) < LIES ? 1 - hardness : another(luck, 3)
}

/** At the altar, where everyone chooses at the same time: 4 to 14 seconds, longer with more to place. */
export const choosing = (places: number, luck: number) => 3000 + 1000 * places + 8000 * luck

/** Warot's opening cards while a person still puts down theirs: whenever it likes, 1.6 to 5.1 seconds. */
export const placingBeside = (luck: number) => 1600 + luck * 3500

/** Warot's opening cards once nobody else has any to put down, and everything it chooses between rounds. */
export const placing = (luck: number) => 380 + luck * 420

/** At an auction: half a second to a second for the first gem of a turn, and less for the next one. */
export const bidding = (laid: number, luck: number) => (laid === 0 ? 500 + luck * 450 : 260 + luck * 200)
/** Looking over the lots before the bell, and choosing War items: 0.6 to 1.5 seconds. */
export const browsing = (luck: number) => 600 + luck * 900
