import { random } from '../../../engine/random'
import { looksOf, worthOf } from '../bots/position'
import { createGame, warot, type WarotAction } from '../rules'
import { CARDS_ONLY, STANDARD } from '../settings'
import { inPlay, type WarotState } from '../state'
import { chooseMove, newMemory, watch, type Memory } from '../bots'
import { brainOf, mindFor, type Character } from './play'

/*
 * Positions out of whole games, and what became of them. From these the computer players learn what a position is worth.
 */

/** One row for each position: what is looked at, what it seemed to be worth, then who won the round, how many cards both had after it, and who won the game. */
export const EXTRA = ['worth', 'my cards', 'their cards', 'my deck', 'their deck', 'round', 'my cards then', 'their cards then', 'game'] as const
const cardsLeft = ({ deck, hand, lanes }: WarotState['players'][number]) => deck.length + hand.length + inPlay({ lanes }).length
/** How often it does anything at all instead, so that it also sees positions it would not get into by itself. */
const WHIMS = 0.06

export function positionsOf(seed: number, two: Character[], isPlain: boolean): number[][] {
  let state = createGame(['A', 'B'], seed, isPlain ? CARDS_ONLY : STANDARD)
  const minds = two.map(mindFor)
  let memories: Memory[] = two.map((one, seat) => ({ ...newMemory(seed * 31 + seat + 1, brainOf(one)), ...(one.traits && { traits: one.traits }) }))
  let luck = seed ^ 0x77
  const rnd = () => {
    let value: number
    ;[value, luck] = random(luck)
    return value
  }
  const rows: number[][] = []
  let open = 0
  const at = EXTRA.length
  for (let step = 0; step < 20_000; step++) {
    if (state.phase === 'gameOver') {
      for (const row of rows) row[row.length - 1] = state.champion === null ? 0.5 : +(state.champion === 0)
      return rows
    }
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat], minds[seat]))
    if (state.phase === 'playing' && !state.pending && state.tasks.length === 0 && rnd() < 0.5) {
      // Each card that one of them has shown, the other one knows.
      const known = [0, 1].map((seat) => memories[1 - seat].shown ?? []) as [string[], string[]]
      const [me, them] = state.players
      rows.push([...looksOf(state, 0, known).flat(), worthOf(state, 0, known), cardsLeft(me), cardsLeft(them), me.deck.length, them.deck.length, 0, 0, 0, 0])
    }
    const [seat] = warot.waitingFor(state)
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(views[seat], memories[seat], minds[seat])
      memories[seat] = chosen.memory
      action = chosen.action
      if (state.phase === 'playing' && !state.pending && rnd() < WHIMS) {
        const all = views[seat].actions.filter(({ type }) => type !== 'askDraw')
        action = all[Math.floor(rnd() * all.length)] ?? action
      }
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: ${result.reason}`)
    const was = state.phase
    state = result.state
    if (was !== state.phase && (state.phase === 'roundEnd' || state.phase === 'gameOver')) {
      const [mine, theirs] = state.players.map(cardsLeft)
      for (; open < rows.length; open++) {
        const row = rows[open]
        const end = row.length - at
        row[end + 5] = state.winner === null ? 0.5 : +(state.winner === 0)
        row[end + 6] = mine
        row[end + 7] = theirs
      }
    }
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
