import { describe, expect, it } from 'vitest'
import { isJoker, RANKS } from '../../engine/cards'
import { shuffle } from '../../engine/random'
import { WATCHER } from '../../engine/turns'
import { playBotGame } from './bots'
import { cardsLeft, endRound } from './rounds'
import { warot } from './rules'
import type { WarotState } from './state'
import { act, attack, seen, table } from './testing'
import { tournament } from './tournament'
import { playBotTournament } from './tournamentBots'

/** Your numbers on the screen for placing perks, as "A:1 7:3". Null while there is no such screen. */
function left(state: WarotState, seat = 0): string | null {
  const { step } = warot.viewFor(state, seat)
  return step?.type === 'arrange' ? RANKS.flatMap((rank, i) => (step.left[i] ? [`${rank}:${step.left[i]}`] : [])).join(' ') : null
}
const next = (state: WarotState) => act(state, { type: 'nextRound' })

describe('your deck by rank, while you choose a card and place perks', () => {
  const won = next(seen(act(table({ lanes: ['KS', '7C'], hand: ['7S', 'AP'], deck: ['KW', '10C', 'J1'] }, { lanes: ['3C'], hand: ['QC'], deck: ['5C', '5S'] }), attack(0, 0))))

  it('has every card you still own, those of the round too, and no Joker', () => {
    expect(left(won)).toBe('A:1 7:2 10:1 K:2')
    // The loser lost what was in play and in the hand.
    expect(left(won, 1)).toBe('5:2')
  })
  it('stays there once a card is taken, and while a perk waits for an answer', () => {
    expect(left(act(won, { type: 'pick', seat: 0, option: 0 }))).toBe('A:1 7:2 10:1 K:2')
  })
  it('has what you kept in your hand after a draw both agreed on', () => {
    const state = next(endRound(table({ lanes: ['KS'], hand: ['7S', '9S'], deck: ['KW'] }, { lanes: ['3C'], hand: ['QC'], deck: ['5C'] }), null, 'asked'))
    expect([left(state), left(state, 1)]).toEqual(['7:1 9:1 K:1', '5:1 Q:1'])
  })
  it('counts a card that a 2 became as what it is now', () => {
    const state = table({ lanes: ['KS'], deck: ['2C', '2S', '9S'] }, { lanes: ['3C'] })
    const became = { ...state, players: state.players.map((player, seat) => (seat ? player : { ...player, deck: player.deck.map((held, i) => (i ? held : { ...held, card: { rank: 'Q' as const, suit: 'cups' as const } })) })) }
    expect(left(next(seen(act(became, attack(0, 0)))))).toBe('2:1 9:1 Q:1 K:1')
  })

  it('adds up with your Jokers to the cards you have left, says nothing about their order, and is told to nobody else', () => {
    let looks = 0
    for (let seed = 1; seed <= 16; seed++) {
      playBotGame(seed * 6151, (state) => {
        expect(JSON.stringify([warot.watch(state).step, WATCHER])).toBe('[null,-1]')
        for (const seat of [0, 1]) {
          const view = warot.viewFor(state, seat)
          // When a card is taken and when perks are placed, which with an auction are two steps.
          const left = view.step && 'left' in view.step ? view.step.left : undefined
          if (!left) {
            expect(view.step?.type).not.toBe('arrange')
            expect(JSON.stringify(view)).not.toContain('"left":')
            continue
          }
          looks++
          const { deck, hand } = state.players[seat]
          const jokers = [...deck, ...hand].filter(({ card }) => isJoker(card)).length
          expect(left).toHaveLength(RANKS.length)
          expect(left.reduce((sum, count) => sum + count, jokers)).toBe(cardsLeft(state.players[seat]))
          // In any other order, exactly the same is sent.
          const players = state.players.map((player, i) => (i === seat ? { ...player, deck: shuffle(player.deck, seed)[0] } : player))
          expect(JSON.stringify(warot.viewFor({ ...state, players }, seat))).toBe(JSON.stringify(view))
          // Each card has a name of its own, and none of them is in there either. Of those you got back from a pack you know.
          for (const { key } of deck) expect(JSON.stringify({ ...view, log: [] })).not.toContain(`"${key}"`)
        }
      })
    }
    expect(looks).toBeGreaterThan(300)
  }, 60_000)

  it('adds up to the cards on the board of a tournament', () => {
    let looks = 0
    for (let seed = 1; seed <= 6; seed++) {
      playBotTournament(3 + (seed % 2), seed * 7177, (state) => {
        expect(JSON.stringify(tournament.viewFor(state, WATCHER))).not.toContain('"left":')
        state.entrants.forEach((_, seat) => {
          const { duel, rows } = tournament.viewFor(state, seat)
          if (duel?.step?.type !== 'arrange') return
          looks++
          const { deck, hand } = state.duels.flatMap(({ seats, game }) => (seats.indexOf(seat) < 0 ? [] : [game.players[seats.indexOf(seat)]]))[0]
          const jokers = [...deck, ...hand].filter(({ card }) => isJoker(card)).length
          expect(duel.step.left.reduce((sum, count) => sum + count, jokers)).toBe(rows[seat].cards)
        })
      })
    }
    expect(looks).toBeGreaterThan(100)
  }, 60_000)
})
