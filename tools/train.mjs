// Trains the computer players: npm run train
//   npm run train                      both games, about two hours
//   npm run train -- warot             only Warot
//   npm run train -- warot --games 500     shorter or longer: so many games in every step
// Everything is played with seeds, so the same code gives the same games. What was played is kept in tools/training/, and a run
// that was stopped goes on where it was. Delete that folder after numbers or rules were changed, to begin anew.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const words = process.argv.slice(2)
const at = words.indexOf('--games')
const games = at < 0 ? 2000 : Number(words.splice(at, 2)[1])
const which = words.length > 0 ? words : ['warot', 'taroker']
const folder = join(root, 'tools/training')
mkdirSync(folder, { recursive: true })
const run = (title, tool, args, input) => {
  console.log(`\n=== ${title}`)
  const { status } = spawnSync('node', [join(root, tool), ...args.map(String)], { cwd: root, stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'], input })
  if (status !== 0) process.exit(status ?? 1)
}
const lines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0)
const { levels, archetypes } = JSON.parse(readFileSync(join(root, 'src/data/bot-archetypes.json'), 'utf8')).warot

if (which.includes('warot')) {
  const owned = join(folder, 'warot-owned.jsonl')
  const league = join(folder, 'warot-league.jsonl')
  const left = (file) => Math.max(0, games - lines(file))
  if (left(owned)) run('What everything is worth: whole games, and what both owned in every round', 'tools/warot/holdings.mjs', [owned, left(owned), lines(owned)])
  run('Computer players go by this from now on', 'tools/warot/worths.mjs', [owned, '--into', join(root, 'src/data/warot-measured.json')])
  if (left(league)) run('What each trait does: games between characters made up by chance', 'tools/warot/league.mjs', [league, left(league), lines(league)])
  run('What came of the traits', 'tools/warot/traits.mjs', [league])
  const quick = { care: 4, closer: 0 }
  const cast = Object.fromEntries(archetypes.map(({ id }) => [id, { level: 'hard', archetype: id, mind: quick }]))
  run('The archetypes against each other', 'tools/warot/table.mjs', [join(folder, 'warot-archetypes.jsonl'), Math.ceil(games / 40)], JSON.stringify(cast))
  const steps = Object.fromEntries(levels.map(({ id }) => [id, { level: id, archetype: 'tactical' }]))
  run('The levels against each other', 'tools/warot/table.mjs', [join(folder, 'warot-levels.jsonl'), Math.ceil(games / 10)], JSON.stringify(steps))
}
if (which.includes('taroker')) run('Taroker: a league of characters', 'tools/taroker/train.mjs', ['--minutes', Math.max(1, Math.round(games / 40))])
console.log('\nDone. The traits are in src/data/bot-archetypes.json, and what was found belongs in docs/bots/.')
