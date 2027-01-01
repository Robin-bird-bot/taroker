// Writes down what both players own at the beginning of each round, in whole games, and who won:
//   node tools/warot/holdings.mjs <file> <games> [first game] [level] [care]
// The archetypes take turns. They are in the data, so new ones join by themselves.
import { createWriteStream, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crew } from './crew.mjs'

const [, , file, games, first = '0', level = 'hard', care = '3'] = process.argv
const kinds = JSON.parse(readFileSync(join(import.meta.dirname, '../../src/data/bot-archetypes.json'), 'utf8')).warot.archetypes.map(({ id }) => id)
const { playAll, stop } = await crew('holdings')
const jobs = Array.from({ length: +games }, (_, i) => ({ seed: 77_000_003 + (+first + i) * 6271, holdings: true, all: [0, 1].map((seat) => ({ name: `${seat}`, level, archetype: kinds[Math.floor(i / (seat ? kinds.length : 1)) % kinds.length], mind: { care: +care, closer: 0 } })) }))
const out = createWriteStream(file, { flags: 'a' })
let done = 0
await playAll(jobs, ({ seed, all }, { owned }) => {
  out.write(JSON.stringify({ seed, who: all.map(({ archetype }) => archetype), owned }) + '\n')
  if (++done % 250 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'games')
})
await stop()
out.end()
