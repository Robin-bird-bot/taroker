import { random } from '../../../engine/random'
import { chooseMove, newMemory, watch, type Memory } from '../bots'
import { looksOf } from '../bots/position'
import { createGame, warot, type WarotAction } from '../rules'
import { cardsLeft } from '../rounds'
import { CARDS_ONLY, STANDARD } from '../settings'

/*
 * How computer players learn what a good position is: they play a lot of games against each other, and remember what the
 * table looked like and who won the round in the end. Then a small network is fitted to that. What it found is written to
 * bots/weights.ts.
 */

export interface Lesson {
  /** What the table looked like for both, one after the other, and then who won: 1 is the first, and 0 the other one. */
  rows: number[][]
  /** The cards both had left after a round, and who won the game. */
  games: number[][]
}

/** How often a position is remembered, and how often somebody does anything at all, so that there are bad positions too. */
const KEPT = 0.5
const STRANGE = 0.06
const scoreOf = (winner: number | null) => (winner === null ? 0.5 : winner === 0 ? 1 : 0)

/** Plays one game. In one of three there are only cards. */
export function lesson(i: number): Lesson {
  const seed = i * 7919
  let state = createGame(['A', 'B'], seed, i % 3 === 0 ? CARDS_ONLY : STANDARD)
  let memories: Memory[] = [newMemory(seed + 1), newMemory(seed + 2)]
  let luck = seed + 5
  const draw = () => {
    let value: number
    ;[value, luck] = random(luck)
    return value
  }
  const rows: number[][] = []
  const ends: number[][] = []
  let open: number[][] = []
  while (state.phase !== 'gameOver') {
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat]))
    const isCalm = state.phase === 'playing' && !state.pending && state.tasks.length === 0
    if (isCalm && draw() < KEPT) open.push(looksOf(state, 0, [memories[1].shown ?? [], memories[0].shown ?? []]).flat())
    const [seat] = warot.waitingFor(state)
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(views[seat], memories[seat])
      memories[seat] = chosen.memory
      action = chosen.action
      if (isCalm && draw() < STRANGE) {
        const all = views[seat].actions.filter(({ type }) => type !== 'askDraw')
        action = all[Math.floor(draw() * all.length)] ?? action
      }
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(result.reason)
    const isOver = state.phase !== result.state.phase && (result.state.phase === 'roundEnd' || result.state.phase === 'gameOver')
    state = result.state
    if (!isOver) continue
    rows.push(...open.map((row) => [...row, scoreOf(state.winner)]))
    ends.push(state.players.map(cardsLeft))
    open = []
  }
  return { rows, games: ends.map((cards) => [...cards, scoreOf(state.champion)]) }
}

/** How many things the network looks for, and how often it goes through all positions. */
const HIDDEN = 12
const EPOCHS = 14
const BATCH = 64
/** One of so many games is kept aside, to see whether it also understands what it has not seen. */
const TEST = 10

export interface Weights {
  hidden: number[][]
  out: number[]
  game: number[]
}
/** Fits opinion(mine, theirs) - opinion(theirs, mine) to who won. `data` holds the rows one after another. */
export function learn(data: Float32Array, looks: number, games: number[][], tell: (line: string) => void): Weights {
  const width = 2 * looks + 1
  const count = data.length / width
  const tested = Math.floor(count / TEST)
  const trained = count - tested
  const perHidden = 2 * looks + 1
  const OUT = HIDDEN * perHidden
  const size = OUT + HIDDEN
  let seed = 12345
  const draw = () => {
    let value: number
    ;[value, seed] = random(seed)
    return value
  }
  const w = Float64Array.from({ length: size }, () => (draw() - 0.5) * 0.3)
  const [slow, square, slope] = [new Float64Array(size), new Float64Array(size), new Float64Array(size)]
  const [own, other] = [new Float64Array(HIDDEN), new Float64Array(HIDDEN)]
  const run = (row: number) => {
    const at = row * width
    let sum = 0
    for (let h = 0; h < HIDDEN; h++) {
      const b = h * perHidden
      let [one, two] = [w[b + 2 * looks], w[b + 2 * looks]]
      for (let i = 0; i < looks; i++) {
        const [x, y] = [data[at + i], data[at + looks + i]]
        one += w[b + i] * x + w[b + looks + i] * y
        two += w[b + i] * y + w[b + looks + i] * x
      }
      own[h] = Math.tanh(one)
      other[h] = Math.tanh(two)
      sum += w[OUT + h] * (own[h] - other[h])
    }
    return 1 / (1 + Math.exp(-sum))
  }
  /** How wrong it is, on positions it did not learn from. */
  const error = () => {
    let sum = 0
    for (let row = trained; row < count; row++) {
      const [won, said] = [data[row * width + width - 1], Math.min(0.9999, Math.max(0.0001, run(row)))]
      sum -= won * Math.log(said) + (1 - won) * Math.log(1 - said)
    }
    return sum / tested
  }
  const order = Int32Array.from({ length: trained }, (_, i) => i)
  let [step, best, kept] = [0, Infinity, w.slice()]
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let i = trained - 1; i > 0; i--) {
      const j = Math.floor(draw() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const rate = 0.003 * (1 - epoch / EPOCHS) + 0.0002
    for (let from = 0; from < trained; from += BATCH) {
      slope.fill(0)
      for (let k = from; k < Math.min(trained, from + BATCH); k++) {
        const at = order[k] * width
        const wrong = run(order[k]) - data[at + width - 1]
        for (let h = 0; h < HIDDEN; h++) {
          const b = h * perHidden
          slope[OUT + h] += wrong * (own[h] - other[h])
          const [one, two] = [wrong * w[OUT + h] * (1 - own[h] ** 2), -wrong * w[OUT + h] * (1 - other[h] ** 2)]
          for (let i = 0; i < looks; i++) {
            const [x, y] = [data[at + i], data[at + looks + i]]
            slope[b + i] += one * x + two * y
            slope[b + looks + i] += one * y + two * x
          }
          slope[b + 2 * looks] += one + two
        }
      }
      step++
      const [early, late] = [1 - 0.9 ** step, 1 - 0.999 ** step]
      for (let i = 0; i < size; i++) {
        const now = slope[i] / BATCH + 0.00003 * w[i]
        slow[i] = 0.9 * slow[i] + 0.1 * now
        square[i] = 0.999 * square[i] + 0.001 * now * now
        w[i] -= (rate * (slow[i] / early)) / (Math.sqrt(square[i] / late) + 1e-8)
      }
    }
    const now = error()
    if (now < best) [best, kept] = [now, w.slice()]
    tell(`${epoch + 1} of ${EPOCHS}: wrong by ${now.toFixed(4)}`)
  }
  const short = (value: number) => Math.round(value * 1000) / 1000
  return {
    hidden: Array.from({ length: HIDDEN }, (_, h) => Array.from(kept.slice(h * perHidden, (h + 1) * perHidden), short)),
    out: Array.from(kept.slice(OUT), short), game: gameWeights(games).map(short),
  }
}

/** What the chance to win the game is with so many cards, against so many. */
export function gameWeights(games: number[][]): [number, number] {
  const points = games.filter(([mine, theirs]) => mine > 0 && theirs > 0).map(([mine, theirs, won]) => [Math.log(mine / theirs), (mine - theirs) / 10, won])
  let [a, b] = [0.8, 0.7]
  for (let i = 0; i < 30; i++) {
    let [g0, g1, h00, h01, h11] = [0, 0, 1, 0, 1]
    for (const [x, y, won] of points) {
      const said = 1 / (1 + Math.exp(-a * x - b * y))
      const spread = said * (1 - said)
      g0 += (won - said) * x
      g1 += (won - said) * y
      h00 += spread * x * x
      h01 += spread * x * y
      h11 += spread * y * y
    }
    const det = h00 * h11 - h01 * h01
    ;[a, b] = [a + (h11 * g0 - h01 * g1) / det, b + (h00 * g1 - h01 * g0) / det]
  }
  return [a, b]
}
