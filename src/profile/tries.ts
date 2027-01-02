import type { Base } from '../online/base'

/*
 * How often somebody may be wrong. Every try is counted before anybody looks whether it was right, so many at the same moment
 * get no further than one after the other.
 */

export interface Rule {
  /** So many wrong ones, and it is locked. */
  most: number
  /** For how long: the first time, the second, and from then on. */
  waits: readonly [number, number, number]
  /** So long after the first wrong one everything begins anew. */
  forgets: number
}
const MINUTE = 60_000
const HOUR = 60 * MINUTE
export const FOR_A_NAME: Rule = { most: 5, waits: [15 * MINUTE, HOUR, 24 * HOUR], forgets: 72 * HOUR }
export const FOR_AN_ADDRESS: Rule = { most: 20, waits: [HOUR, HOUR, HOUR], forgets: HOUR }

/** Counts a try. `may`: whether it is looked at. `until`: how long it is locked if this one is wrong, or is locked already. */
export async function counted(db: Base, what: string, { most, waits, forgets }: Rule, now: number): Promise<{ may: boolean; until: number }> {
  const isOld = `tries.at <= ?2 - ${forgets}`
  const wrong = `(CASE WHEN ${isOld} THEN 1 ELSE tries.wrong + 1 END)`
  const row = await db
    .prepare(
      `INSERT INTO tries (what, wrong, locks, until, at) VALUES (?1, 1, 0, 0, ?2)
       ON CONFLICT (what) DO UPDATE SET
         wrong = CASE WHEN ${wrong} >= ${most} THEN 0 ELSE ${wrong} END,
         locks = (CASE WHEN ${isOld} THEN 0 ELSE tries.locks END) + (${wrong} >= ${most}),
         until = CASE WHEN ${wrong} >= ${most} THEN ?2 + (CASE WHEN ${isOld} OR tries.locks = 0 THEN ${waits[0]} WHEN tries.locks = 1 THEN ${waits[1]} ELSE ${waits[2]} END) ELSE 0 END,
         at = CASE WHEN ${isOld} THEN ?2 ELSE tries.at END
       WHERE tries.until <= ?2
       RETURNING until`,
    )
    .bind(what, now)
    .first<{ until: number }>()
  if (row) {
    // A good moment to throw away what nobody needs any more: it does not come often.
    if (row.until > 0) await db.prepare('DELETE FROM tries WHERE at < ?1 AND until < ?2').bind(now - FOR_A_NAME.forgets, now).run()
    return { may: true, until: row.until }
  }
  return { may: false, until: (await db.prepare('SELECT until FROM tries WHERE what = ?1').bind(what).first<{ until: number }>())?.until ?? now + waits[0] }
}
/** It was right: everything begins anew. */
export const cleared = (db: Base, what: string) => db.prepare('DELETE FROM tries WHERE what = ?1').bind(what)
/** It was right, and only this one try does not count. */
export const uncounted = (db: Base, what: string, { most }: Rule) =>
  db.prepare(`UPDATE tries SET wrong = CASE WHEN until > 0 THEN ${most - 1} ELSE MAX(wrong - 1, 0) END, locks = CASE WHEN until > 0 THEN MAX(locks - 1, 0) ELSE locks END, until = 0 WHERE what = ?1`).bind(what)
