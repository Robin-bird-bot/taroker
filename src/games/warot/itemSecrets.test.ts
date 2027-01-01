import { expect, it } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { WATCHER } from '../../engine/turns'
import { playBotGame } from './bots'
import { isOpen } from './cards'
import { goodsOf } from './goods'
import { createGame, warot } from './rules'
import { STANDARD } from './settings'
import { withPlayer, type Lot, type Player, type WarotState } from './state'
import { createTournament, tournament, type TournamentState } from './tournament'
import { chooseMove, newMemory, watch } from './tournamentBots'
import * as cards from './wholeGames'

/*
 * What a player is sent must be the same, whatever the others have that they may not know. So every state of a game is
 * changed in all the secret places, and the view has to stay as it was.
 */

const ACE: PlayingCard = { rank: 'A', suit: 'wands' }
const swap = (id: string, a: string, b: string) => (id === a ? b : a)

/** The same player, but with other gems, spells, War items and spoils, and as many as before where the number is known. */
function otherPlayer(player: Player): Player {
  const goods = goodsOf(player)
  const [step, ...todo] = player.todo
  return {
    ...player,
    chosen: player.chosen && (player.chosen.length > 0 ? [] : [{ item: 'holy' }]),
    deck: player.deck.map((held) => ({ ...held, card: ACE })),
    todo: step?.type === 'pack' ? [{ ...step, options: step.options?.map(() => ({ card: ACE })) }, ...todo] : player.todo,
    goods: {
      ...goods,
      gems: goods.gems.map((gem) => (gem === 100 ? 25 : 100)),
      tomes: [...goods.tomes.map((tome) => ({ key: tome.key, id: swap(tome.id, 'arrow', 'warp'), ...(!tome.spent && { spent: true as const }) })), { key: 'one more', id: 'gale' }],
      items: [...goods.items.map((id) => swap(id, 'holy', 'battle')), 'tactics'],
      spoils: goods.spoils.map((id) => swap(id, 'minor', 'sight')),
      // They only hear of their own pay.
      owed: [],
      draws: goods.draws + 1,
    },
  }
}
/** A pouch of somebody else, with something else in it. */
const otherLot = (lot: Lot, you: number, sees: string[]): Lot => ({
  ...lot, bids: lot.bids.map((bid) => (bid.by === you || bid.open || sees.includes(lot.key) ? bid : { ...bid, gem: bid.gem === 0 ? 75 : 0, worth: bid.worth === 0 ? 75 : 0 })),
})
function otherwise(state: WarotState, you: number): WarotState {
  let next: WarotState = { ...state, unsold: state.unsold?.map((lot) => ({ ...lot, ware: { item: 'holy' }, bids: [] })) }
  state.players.forEach((player, seat) => {
    if (seat !== you) next = withPlayer(next, seat, otherPlayer(player))
  })
  const { auction } = state
  if (auction && auction.stage !== 'over') {
    const sees = auction.bidders[you]?.sees ?? []
    next = { ...next, auction: { ...auction, lots: auction.lots.map((lot) => otherLot(lot, you, sees)), bidders: auction.bidders.map((bidder, seat) => (seat === you ? bidder : { ...bidder, minimum: -50, sees: auction.lots.map(({ key }) => key) })) } }
  }
  return next
}
/** Judgement looks at the top of the other deck. */
const mayLook = ({ players }: WarotState, you: number) => players[you]?.todo[0]?.type === 'judge'
const viewOf = (state: WarotState, you: number) => JSON.stringify(you === WATCHER ? warot.watch(state) : warot.viewFor(state, you))

it('nobody is sent what gems, spells, War items and spoils the others have, what is in a pouch, or in a pack', () => {
  let compared = 0
  let told = 0
  for (let i = 1; i <= 14; i++) {
    playBotGame(i * 4241, (state) => {
      for (const you of [0, 1, WATCHER]) {
        if (mayLook(state, you)) continue
        compared++
        if (viewOf(otherwise(state, you), you) !== viewOf(state, you)) expect(JSON.parse(viewOf(otherwise(state, you), you))).toEqual(JSON.parse(viewOf(state, you)))
        // And what the cards are that lie face down, or are in the hand.
        if (you === WATCHER || cards.shows(state, you) || state.players[1 - you].hand.some(isOpen)) continue
        const other = cards.otherwise(state, you)
        if (viewOf(other, you) !== viewOf(state, you)) expect(JSON.parse(viewOf(other, you))).toEqual(JSON.parse(viewOf(state, you)))
        // Whoever has all of it does see it.
        if (viewOf(otherwise(state, you), 1 - you) !== viewOf(state, 1 - you)) told++
      }
    }, createGame(['You', 'Ash'], i * 4241, STANDARD))
  }
  expect(compared).toBeGreaterThan(5000)
  expect(told).toBeGreaterThan(2000)
}, 60_000)

it('the same at the auctions of a tournament, and for those who are at the other one', () => {
  for (const count of [4, 7]) {
    let state: TournamentState = createTournament(Array.from({ length: count }, (_, i) => `P${i}`), count * 37, { ...STANDARD, every: 1 })
    const memories = Array.from({ length: count + 1 }, (_, seat) => newMemory(seat))
    let compared = 0
    for (let step = 0; state.round < 4 && state.phase !== 'over'; step++) {
      if (state.phase === 'auction') {
        for (let you = 0; you < count; you++) {
          const halls = state.halls!.map(({ seats, game }) => ({ seats, game: otherwise(game, seats.indexOf(you)) }))
          expect(JSON.stringify(tournament.viewFor({ ...state, halls, unsold: [] }, you))).toBe(JSON.stringify(tournament.viewFor(state, you)))
          compared++
        }
      }
      const waiting = tournament.waitingFor(state)
      const seat = waiting[step % waiting.length]
      const view = tournament.viewFor(state, seat)
      const { action, memory } = chooseMove(view, watch(memories[seat], view))
      memories[seat] = memory
      const result = tournament.applyAction(state, action)
      if (!result.ok) throw new Error(result.reason)
      state = result.state
    }
    expect(compared).toBeGreaterThan(100)
  }
}, 60_000)

it('the log never says more than it may', () => {
  for (let i = 1; i <= 25; i++) {
    const end = playBotGame(i * 977, undefined, createGame(['You', 'Ash'], i * 977, STANDARD))
    for (const you of [0, 1]) {
      const { log } = warot.viewFor(end, you)
      for (const entry of log) {
        if (!('seat' in entry) || entry.seat === you) continue
        if (entry.type === 'paid') expect([...entry.won, ...entry.lost].every((gem) => gem === null)).toBe(true)
        if (entry.type === 'unpacked') expect(entry.kept).toBeNull()
        if (entry.type === 'morphed') expect([entry.card, ...entry.cards].every((card) => card === null)).toBe(true)
        if (entry.type === 'handed' && entry.to !== you) expect(entry.cards.every((card) => card === null)).toBe(true)
        if (entry.type === 'cast') {
          for (const { lane, from, to, fromOpen, toOpen, seat } of entry.changed ?? []) {
            if (seat === you) continue
            expect(lane).not.toBeNull()
            if (!fromOpen) expect(from).toBeNull()
            if (!toOpen) expect(to).toBeNull()
          }
        }
      }
    }
  }
}, 60_000)
