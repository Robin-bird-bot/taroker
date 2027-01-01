// Two characters against each other: node tools/warot/duel.mjs <pairs of games> '<json>' '<json>' [plain]
// Every game is played twice with the same cards, once from each side.
import { crew, say, share } from './crew.mjs'

const [, , pairs, one, two, plain] = process.argv
const [A, B] = [one, two].map((text, i) => ({ name: 'AB'[i], ...JSON.parse(text) }))
const { playAll, stop } = await crew('duel')
const jobs = Array.from({ length: +pairs }, (_, i) => [[A, B], [B, A]].map((all, flip) => ({ seed: 1_000_003 + i * 7919, all, flip, isPlain: plain === 'plain' }))).flat()
let [games, won, rounds, wonRounds] = [0, 0, 0, 0]
const habits = [{}, {}]
const began = Date.now()
await playAll(jobs, ({ flip }, { champion, wins, habits: own }) => {
  games++
  won += champion === null ? 0.5 : +(champion === flip)
  rounds += wins[0] + wins[1]
  wonRounds += wins[flip]
  own.forEach((each, seat) => Object.entries(each).forEach(([key, value]) => (habits[flip ? 1 - seat : seat][key] = (habits[flip ? 1 - seat : seat][key] ?? 0) + value)))
})
await stop()
console.log(`${one} against ${two}: games ${say(share(won, games))}, rounds ${say(share(wonRounds, rounds))}, ${games} games, ${((Date.now() - began) / 1000).toFixed(0)} s`)
const text = (h) => `attacks ${(h.attacks / h.turns).toFixed(2)} (blind ${(h.blind / h.attacks).toFixed(2)}) draws ${(h.draws / h.rounds).toFixed(2)} plays ${(h.plays / h.rounds).toFixed(2)} spells ${(h.spells / h.rounds).toFixed(2)} length ${(h.length / h.rounds).toFixed(1)} paid ${(h.paidWon / h.won).toFixed(2)}/${(h.paidLost / (h.rounds - h.won)).toFixed(2)} mana ${(h.mana / h.turns).toFixed(1)} open ${(h.open / h.turns).toFixed(2)}`
habits.forEach((h, i) => console.log(`  ${'AB'[i]}: ${text(h)}`))
