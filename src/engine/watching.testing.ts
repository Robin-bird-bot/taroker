/*
 * Shared by the tests: somebody who only looks on is told nothing that not everyone who plays is told. That is taken at its
 * word: whatever is in the view of a watcher has to be in the view of every player, at the same place.
 */

/** Everything in `small` that is not in `big`, as paths. Nothing, `false` and "something unseen" say nothing. */
export function more(small: unknown, big: unknown, path = ''): string[] {
  if (small === null || small === undefined || small === false) return []
  if (typeof small !== 'object') return small === big ? [] : [`${path}: ${String(small)}`]
  if (JSON.stringify(small) === '{"by":"unseen"}' || JSON.stringify(small) === '[]') return []
  if (typeof big !== 'object' || big === null) return [`${path}: ${JSON.stringify(small).slice(0, 80)}`]
  // `again`: a card lived and turned back over. Its owner still sees it, and so is not told that.
  return Object.entries(small).flatMap(([key, value]) => (key === 'again' ? [] : more(value, (big as Record<string, unknown>)[key], `${path}.${key}`)))
}
