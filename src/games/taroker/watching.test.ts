import { describe, expect, it } from 'vitest'
import { WATCHER, type Seat } from '../../engine/turns'
import { more } from '../../engine/watching.testing'
import { chooseMove, chooseThemes, playBotGame } from './bots'
import type { TableCard } from './cards'
import { createGame, taroker, type TarokerAction } from './rules'
import type { LogEntry, Player, TableHand, TarokerState } from './state'
import { wildPlayer, wildStep } from './wild.testing'
import type { TarokerView } from './view'

/*
 * A watcher often sits in the same room as the players. So they are only ever sent what every one of them sees: never a
 * hand, a face-down card, a deck, what somebody chooses, or the Constellation that comes next.
 */

/** What belongs to whoever is looking. A watcher has none of it. */
const OWN = { hand: [], blind: [], themes: null, tarots: [], tarotsToDraw: 0, rituals: [], altar: [], ritualDeck: [], usedRituals: [], nextCards: [], discards: [] }
const isRunning = ({ phase }: TarokerState) => phase !== 'roundEnd' && phase !== 'gameOver'

/** What is known to everyone of a hand that lies face down. Its owner is told more, and that must not be here. */
const down = ({ id, size }: TableHand) => ({ id, hand: 'high-card', name: 'Face down', cards: [], steps: [], total: 0, tarots: [], size, faceDown: true })
/** The view of a player, but with their own secrets as the others are told about them. */
function asToldToAll(view: TarokerView, state: TarokerState): object {
  const { you } = view
  const began = state.log.findLastIndex(({ type }) => type === 'round')
  const other = taroker.viewFor(state, (you + 1) % state.players.length)
  const mine = view.players[you]
  // Points of a hand that lies face down, and what somebody lays on their altar before everyone is ready.
  const isHiding = mine.played.some(({ faceDown }) => faceDown) || state.players[you].choosing !== null
  return {
    ...view,
    players: isHiding && isRunning(state) ? view.players.with(you, other.players[you]) : view.players,
    soFar: other.turn === you ? other.soFar : view.soFar,
    log: view.log.map((entry, at) => (isRunning(state) && at > began && entry.type === 'play' && entry.seat === you && entry.hand.faceDown ? { ...entry, hand: down(entry.hand) } : entry)),
  }
}

/** What a watcher of this game is told that one of the players is not. */
function leaksOf(state: TarokerState): string[] {
  // What would be their own is always empty: see below. And they hold as many cards as anyone without Rituals.
  const { you: _, watching: __, handSize: ___, tarotsToDraw: ____, ...view } = taroker.watch(state)
  return state.players.flatMap((_, seat) => more(view, asToldToAll(taroker.viewFor(state, seat), state), `to ${seat}`))
}

/** The same game, but with something else for everything that not everyone may see. */
function otherwise(state: TarokerState): TarokerState {
  const other = <Card extends TableCard>(card: Card): Card => ({ ...card, suit: 'cups', rank: 'A' }) as Card
  const isDown = (hand: { faceDown?: true }) => hand.faceDown === true && isRunning(state)
  const began = state.log.findLastIndex(({ type }) => type === 'round')
  const players = state.players.map((player): Player => ({
    ...player,
    hand: player.hand.map(other),
    draw: player.draw.map(other),
    discards: player.discards.map(other),
    aside: player.aside.map(other),
    away: player.away.map(other),
    tarots: player.tarots.map(() => 'fool'),
    tarotDeck: ['sun'],
    usedTarots: ['moon'],
    themes: player.themes && [],
    rituals: player.rituals.map(() => 1),
    ritualDeck: [2, 3],
    usedRituals: [4],
    kept: ['A-cups'],
    choosing: player.choosing && { ...player.choosing, altar: [] },
    played: player.played.map((hand) => (isDown(hand) ? { ...hand, cards: hand.cards.map((each) => ({ ...each, card: other(each.card) })) } : hand)),
  }))
  const log = state.log.map((entry, at): LogEntry => {
    if (entry.type === 'discard') return { ...entry, cards: entry.cards.map(other) }
    if (entry.type === 'play' && at > began && isDown(entry.hand)) return { ...entry, hand: { ...entry.hand, name: 'A secret', total: 777, steps: [], cards: [] } }
    return 'own' in entry && entry.own ? ({ ...entry, own: { cards: [], note: 'A secret' } } as unknown as LogEntry) : entry
  })
  return { ...state, seed: 1, veiled: {}, players, log }
}

/** Many games: half between the computer players, half where everybody does anything that is allowed. */
function everyStep(first: number, last: number, look: (state: TarokerState) => void) {
  for (let seed = first; seed <= last; seed++) {
    const seats: number = 2 + (seed % 3)
    if (seed % 2) playBotGame(seats, seed, undefined, look)
    else {
      let state = createGame(Array.from({ length: seats }, (_, seat: Seat) => `Bot ${seat}`), seed)
      const wild = wildPlayer(seed)
      const choose = (view: TarokerView): TarokerAction => (view.phase === 'themes' ? { type: 'themes', seat: view.you, themes: chooseThemes(seed + view.you) } : wild(view))
      for (let step = 0; step < 300 && state.phase !== 'gameOver'; step++) {
        try {
          ;[state] = wildStep(state, choose)
        } catch {
          // Under some Constellations they find nothing that is allowed. Then they do what the computer would.
          ;[state] = wildStep(state, chooseMove)
        }
        look(state)
      }
    }
  }
}

describe('somebody who watches a game of Taroker', () => {
  it('is told nothing that not every player is told, at every step of many games', () => {
    const found = new Set<string>()
    const seen = new Set<string>()
    everyStep(1, 16, (state) => {
      for (const leak of leaksOf(state)) found.add(leak)
      seen.add(state.phase)
      if (state.pending) seen.add(state.pending.type)
      if (state.players.some(({ played }) => played.some(({ faceDown }) => faceDown))) seen.add('face down')
      if (state.players.some(({ choosing }) => choosing?.isReady)) seen.add('altar')
      if (state.log.some((entry) => 'own' in entry && entry.own)) seen.add('own')
    })
    expect([...found].slice(0, 12)).toEqual([])
    // All of that has really come up.
    for (const what of ['themes', 'rituals', 'playing', 'roundEnd', 'gameOver', 'face down', 'altar', 'pick', 'own']) expect(seen).toContain(what)
  }, 60_000)

  it('is sent the very same thing if everything hidden were something else', () => {
    let looked = 0
    everyStep(101, 116, (state) => {
      looked++
      const told = JSON.stringify(taroker.watch(state))
      if (told !== JSON.stringify(taroker.watch(otherwise(state)))) expect(taroker.watch(otherwise(state))).toEqual(taroker.watch(state))
    })
    expect(looked).toBeGreaterThan(1500)
  }, 60_000)

  it('has nothing of their own, and may do nothing', () => {
    everyStep(201, 206, (state) => {
      const view = taroker.watch(state)
      expect(view).toMatchObject({ watching: true, you: WATCHER, ...OWN })
      if (view.pending?.type === 'pick') expect([view.pending.options, view.pending.cards]).toEqual([[], []])
    })
  }, 60_000)
})
