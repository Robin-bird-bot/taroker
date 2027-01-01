import { expect, it } from 'vitest'
import { chooseMove, newMemory, onAWhim, watch, WILD } from './bots'
import { createGame, warot } from './rules'
import { inPlay, type WarotState } from './state'
import { act, attack, seen, table } from './testing'

const left = ({ players }: WarotState) => players.map((player) => player.deck.length + player.hand.length + inPlay(player).length)

it('the cards each had when a round began, what they have left after it, and the rounds each has won are right all through whole games', { timeout: 60_000 }, () => {
  const seenEnds = { won: 0, nobody: 0, gained: 0, lost: 0 }
  for (let seed = 1; seed <= 60; seed++) {
    let state = createGame(['One', 'Two'], seed)
    const memories = [newMemory(seed), newMemory(seed + 1)]
    const wins = [0, 0]
    expect([state.had, state.wins, left(state)]).toEqual([[0, 0], wins, [30, 30]])
    let began = left(state)
    let after = began
    for (let moves = 0; state.phase !== 'gameOver' && moves < 5000; moves++) {
      const { round, phase } = state
      if (phase === 'roundEnd') state = act(state, { type: 'nextRound' })
      else {
        const [seat] = warot.waitingFor(state)
        const view = warot.viewFor(state, seat)
        const { action, memory } = chooseMove(view, watch(memories[seat], view), WILD.mind)
        memories[seat] = memory
        state = act(state, onAWhim(view.actions, WILD.whim!, memory.seed) ?? action)
      }
      if (state.round !== round) {
        // Temperance and Judgement can have changed how many there are, between the rounds.
        began = left(state)
        if (round > 0) began.forEach((many, seat) => (seenEnds[many > after[seat] ? 'gained' : 'lost'] += many === after[seat] ? 0 : 1))
        expect(state.had).toEqual(began)
      }
      if (phase === 'playing' && (state.phase === 'roundEnd' || state.phase === 'gameOver')) {
        if (state.winner !== null) wins[state.winner]++
        seenEnds[state.winner === null ? 'nobody' : 'won']++
        after = left(state)
        expect([state.had, state.wins]).toEqual([began, wins])
        // Everything is back in the pile or lost, unless they agreed on a draw and keep their hands.
        for (const you of [0, 1]) {
          const view = warot.viewFor(state, you)
          expect(view).toMatchObject({ had: began, wins })
          expect(view.players.map(({ cardsInDeck, cardsInHand }) => cardsInDeck + cardsInHand)).toEqual(after)
        }
      }
    }
    expect(state.phase).toBe('gameOver')
  }
  for (const many of Object.values(seenEnds)) expect(many).toBeGreaterThan(0)
})

it('a round nobody wins counts for nobody, and a hand that is kept after an agreed draw is still theirs', () => {
  const both = seen(act(table({ lanes: ['7S'] }, { lanes: ['7P'] }), attack(0, 0), { type: 'tie', seat: 0, choice: 'die' }))
  expect(both).toMatchObject({ phase: 'roundEnd', winner: null, wins: [0, 0] })
  const agreed = act(table({ lanes: ['7S'], hand: ['5S', '6S'], deck: ['3C'] }, { lanes: ['7P'], hand: ['5P'], deck: ['3C', '4C'] }), { type: 'askDraw', seat: 0, on: true }, { type: 'askDraw', seat: 1, on: true })
  expect(agreed).toMatchObject({ phase: 'roundEnd', winner: null, wins: [0, 0] })
  expect(left(agreed)).toEqual([3, 3])
  expect(warot.viewFor(agreed, 0).players.map(({ cardsInDeck, cardsInHand }) => cardsInDeck + cardsInHand)).toEqual([3, 3])
})
