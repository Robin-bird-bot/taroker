// Fetches the bad moves that were reported in the game: npm run badmoves
// Each becomes a file in docs/bots/bad-moves/. The tests play every one of them again.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const folder = join(root, 'docs/bots/bad-moves')
const wrangler = (...args) => execFileSync('npx', ['wrangler', 'kv', 'key', ...args, '--binding', 'BAD_MOVES', '--remote'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] })

mkdirSync(folder, { recursive: true })
const keys = JSON.parse(wrangler('list')).map(({ name }) => name)
const fileOf = (key) => join(folder, `${key.replace(/[^\w-]+/g, '-')}.json`)
const fresh = keys.filter((key) => !existsSync(fileOf(key)))
for (const key of fresh) {
  const one = JSON.parse(wrangler('get', key))
  // `verdict` is for whoever looks into it: "fixed", or why the move was right after all.
  writeFileSync(fileOf(key), JSON.stringify({ verdict: null, ...one }) + '\n')
  console.log(`${one.game}, ${one.memory?.brain?.level ?? '?'} ${one.memory?.brain?.archetype ?? ''}: ${one.words || '(no words)'}`)
}
console.log(fresh.length === 0 ? 'Nothing new.' : `${fresh.length} new, in docs/bots/bad-moves/`)
