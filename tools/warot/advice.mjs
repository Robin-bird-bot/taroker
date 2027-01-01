// Is a piece of advice any good? Plays whole games in which a coin decides whether it is followed:
//   node tools/warot/advice.mjs <file> <games> [first game] [level] [care]     plays and writes everything down
//   node tools/warot/advice.mjs --tell <files…>                                says what came of it
import { createWriteStream, readFileSync } from 'node:fs'

const words = process.argv.slice(2)
if (words[0] === '--tell') {
  const by = new Map()
  for (const file of words.slice(1)) for (const line of readFileSync(file, 'utf8').trim().split('\n')) for (const one of JSON.parse(line).tried) by.set(one.advice, [...(by.get(one.advice) ?? []), one])
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length
  const gap = (list, of) => {
    const [yes, no] = [true, false].map((followed) => list.filter((one) => one.followed === followed).map(of))
    const spread = (values) => { const middle = mean(values); return values.reduce((sum, value) => sum + (value - middle) ** 2, 0) / values.length / (values.length - 1) }
    return `${(100 * (mean(yes) - mean(no))).toFixed(1).padStart(6)} ±${(196 * Math.sqrt(spread(yes) + spread(no))).toFixed(1)}`
  }
  console.log('More wins of a hundred for whoever follows it\n'.padEnd(81), 'the round'.padStart(12), 'the game'.padStart(12), 'seemed'.padStart(8), 'times'.padStart(7))
  const rows = [...by].map(([advice, list]) => ({ advice, list, value: mean(list.filter(({ followed }) => followed).map(({ game, worth }) => game - worth)) - mean(list.filter(({ followed }) => !followed).map(({ game, worth }) => game - worth)) }))
  for (const { advice, list } of rows.sort((a, b) => b.value - a.value)) {
    console.log(advice.padEnd(80), gap(list, ({ round, win }) => round - win).padStart(12), gap(list, ({ game, worth }) => game - worth).padStart(12), (100 * mean(list.map(({ seemed: [a, b] }) => a - b))).toFixed(1).padStart(8), String(list.length).padStart(7))
  }
} else {
  const { crew } = await import('./crew.mjs')
  const [file, games, first = '0', level = 'hard', care = '4'] = words
  const { playAll, stop } = await crew('advice')
  const jobs = Array.from({ length: +games }, (_, i) => ({ seed: 55_000_001 + (+first + i) * 7129, advice: true, all: [0, 1].map((seat) => ({ name: `${seat}`, level, mind: { care: +care } })) }))
  const out = createWriteStream(file, { flags: 'a' })
  let done = 0
  await playAll(jobs, ({ seed }, { tried }) => {
    out.write(JSON.stringify({ seed, tried }) + '\n')
    if (++done % 250 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'games')
  })
  await stop()
  out.end()
}
