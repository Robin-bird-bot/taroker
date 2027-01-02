import type { Base } from './base'
import { A_DAY_EACH, A_DAY_IN_ALL, DAYS_KEPT, LARGEST_LETTER, LARGEST_MOMENT, readReport, type Moment, type Report } from './reports'

/*
 * Keeps what people write with the red flag, until `npm run reports` fetches it. Nobody can read it from outside.
 * What belongs to a report is in `reports.ts`.
 */

/** Cloudflare's free plan has room for 500 megabytes in one database. From here on only the words are kept. */
const ALMOST_FULL = 350_000_000

const says = (status: number, text: string) => new Response(text, { status })

/** How many came in today, and how many of them from this person. What has been here for too long goes first. */
async function keep(db: Base, { table: _, profile: __, picture, moment, words, kind, id, ...about }: Report, sender: string, username: string | null, now: number): Promise<'kept' | 'enough'> {
  const day = Math.floor(now / 864e5)
  const [, same, all, theirs] = await db.batch<{ n: number }>([
    db.prepare('DELETE FROM reports WHERE day < ?').bind(day - DAYS_KEPT),
    db.prepare('SELECT count(*) AS n FROM reports WHERE id = ?').bind(id),
    db.prepare('SELECT count(*) AS n FROM reports WHERE day = ?').bind(day),
    db.prepare('SELECT count(*) AS n FROM reports WHERE day = ? AND sender = ?').bind(day, sender),
  ])
  if (same.results[0].n > 0) return 'kept'
  if (all.results[0].n >= A_DAY_IN_ALL || theirs.results[0].n >= A_DAY_EACH) return 'enough'
  const isFull = (all.meta.size_after ?? 0) > ALMOST_FULL
  const played = moment && !isFull ? JSON.stringify(moment) : null
  await db
    .prepare('INSERT OR IGNORE INTO reports (id, day, sender, username, kind, words, about, moment, picture) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, day, sender, username, kind, words, JSON.stringify(about), played && played.length <= LARGEST_MOMENT ? played : null, isFull ? null : picture)
    .run()
  return 'kept'
}

/** Somebody sends one. `momentOf` asks the room they sit in how the game stands there, and `whoIs` says whose it is. */
export async function takeReport(
  request: Request,
  db: Base,
  whoIs: (profile: string | null) => Promise<{ sender: string; username: string | null }>,
  momentOf: (table: NonNullable<Report['table']>) => Promise<Moment | null>,
  now = Date.now(),
): Promise<Response> {
  const text = await request.text()
  let report: Report | null = null
  try {
    if (text.length <= LARGEST_LETTER) report = readReport(JSON.parse(text))
  } catch {
    // Not something the game would send.
  }
  if (!report) return says(400, 'Not a report')
  const { table } = report
  const moment = table ? await momentOf(table).catch(() => null) : report.moment
  const { sender, username } = await whoIs(report.profile)
  return (await keep(db, { ...report, moment }, sender, username, now)) === 'kept' ? Response.json({ isKept: true }) : says(429, 'Enough for today')
}
