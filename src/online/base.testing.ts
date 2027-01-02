import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Base, Statement, Value } from './base'

/** The same database on SQLite itself, with everything in `server/migrations/`. */
export function newBase() {
  const base = new DatabaseSync(':memory:')
  for (const file of readdirSync('server/migrations').sort()) base.exec(readFileSync(`server/migrations/${file}`, 'utf8'))
  let size = 1000
  const statement = (text: string, values: Value[] = []): Statement => ({
    bind: (...these) => statement(text, these),
    run: async <Row>() => {
      const results = base.prepare(text).all(...values) as Row[]
      return { results, meta: { changes: Number((base.prepare('SELECT changes() AS n').get() as { n: number }).n), size_after: size } }
    },
    first: async <Row>() => (base.prepare(text).get(...values) as Row) ?? null,
  })
  const db: Base = {
    prepare: (text) => statement(text),
    async batch<Row>(all: Statement[]) {
      base.exec('BEGIN')
      try {
        const done = []
        for (const each of all) done.push(await each.run<Row>())
        base.exec('COMMIT')
        return done
      } catch (error) {
        base.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { db, rows: (table: string) => base.prepare(`SELECT * FROM ${table}`).all() as Record<string, Value>[], grow: (to: number) => void (size = to) }
}
