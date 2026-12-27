/**
 * Random numbers that come from a seed kept in the game state (mulberry32).
 * Same seed, same numbers, so a game can be replayed exactly.
 * Every function gives back the next seed along with its result. Store it, or the next number repeats.
 */
export type Seed = number

/** A number from 0 up to, but not including, 1. */
export function random(seed: Seed): [value: number, next: Seed] {
  const next = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(next ^ (next >>> 15), 1 | next)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

/** A whole number from 0 up to, but not including, `limit`. */
export function randomBelow(limit: number, seed: Seed): [value: number, next: Seed] {
  const [value, next] = random(seed)
  return [Math.floor(value * limit), next]
}

/** A shuffled copy. Every order is equally likely. */
export function shuffle<T>(items: readonly T[], seed: Seed): [items: T[], next: Seed] {
  const result = [...items]
  for (let last = result.length - 1; last > 0; last--) {
    let pick: number
    ;[pick, seed] = randomBelow(last + 1, seed)
    ;[result[last], result[pick]] = [result[pick], result[last]]
  }
  return [result, seed]
}
