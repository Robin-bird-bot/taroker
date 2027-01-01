// Counts what lies face down in which situation, and writes src/games/warot/bots/readings.ts.
// node tools/warot/readings.mjs <games>
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crew } from './crew.mjs'

const games = +(process.argv[2] ?? 400)
const { playAll, stop } = await crew('readings')
const styles = [{}, { attack: 0.9 }, { protect: 0.9 }, { holdBack: 0.9 }, { draw: 0.9 }, { risk: 0.9 }]
const jobs = Array.from({ length: games }, (_, i) => ({ seed: 5_000_011 + i * 7919, reads: true, isPlain: i % 3 === 0, all: [0, 1].map((seat) => ({ name: `${seat}`, level: i % 4 === 0 ? 'easy' : 'normal', traits: styles[(i * (seat + 1) + seat) % styles.length], mind: { bends: 0.006 } })) }))
const total = {}
await playAll(jobs, (_, { counts }) => {
  for (const [situation, row] of Object.entries(counts)) for (const [kind, [seen, expected]] of Object.entries(row)) {
    const one = ((total[situation] ??= {})[kind] ??= [0, 0])
    one[0] += seen
    one[1] += expected
  }
})
await stop()
const ORDER = ['2', 'low', 'middle', 'high', 'J', 'Q', 'K', 'A', 'joker']
// With few examples it stays close to chance.
const rows = Object.entries(total).sort(([a], [b]) => a.localeCompare(b)).map(([situation, row]) => {
  const cells = ORDER.map((kind) => [kind, row[kind] ? (row[kind][0] + 20) / (row[kind][1] + 20) : 1])
  console.log(situation.padEnd(28), String(Math.round(Object.values(row).reduce((sum, [seen]) => sum + seen, 0))).padStart(7), cells.map(([kind, value]) => `${kind} ${value.toFixed(2)}`).join('  '))
  return `  '${situation}': { ${cells.map(([kind, value]) => `${/^\d/.test(kind) ? `'${kind}'` : kind}: ${value.toFixed(2)}`).join(', ')} },`
})
const file = join(import.meta.dirname, '../../src/games/warot/bots/readings.ts')
writeFileSync(file, `/** Made by \`npm run train -- warot readings\`. How much more likely a kind of card lies there than by chance, by how it was put down. */
export const READINGS: Record<string, Record<string, number>> = {
${rows.join('\n')}
}
`)
