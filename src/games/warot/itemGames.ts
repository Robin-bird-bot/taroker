/** Checks whole games with gems, auctions, spells and War items. The tests share it, so that several parts can run at the same time. */
import { expect } from 'vitest'
import { everyPlayingCard } from '../../engine/cards'
import { playBotGame, WILD } from './bots'
import type { OwnDeck } from './decks'
import { goodsOf } from './goods'
import type { LogEntry } from './log'
import { createGame, legalActions, warot } from './rules'
import { STANDARD, type WarotSettings } from './settings'
import type { Player, Ware, WarotState } from './state'
import { everyCard } from './testing'
import { playBotTournament } from './tournamentBots'

/** How many games there are of each kind. With `GAMES=1000 npm test` it is a thousand, which takes some minutes. */
export const SOME = Number(process.env.GAMES) || 40

/** Everything that can be counted about what somebody has. */
const countOf = (state: WarotState, seat: number) => {
  const { gems, tomes, items, spoils } = goodsOf(state.players[seat])
  return { gems: gems.length, tomes: tomes.length, items: items.length, spoils: spoils.length, cards: everyCard(state, seat).length }
}
type Count = ReturnType<typeof countOf>
const plus = (a: Count, b: Partial<Count>): Count => ({ gems: a.gems + (b.gems ?? 0), tomes: a.tomes + (b.tomes ?? 0), items: a.items + (b.items ?? 0), spoils: a.spoils + (b.spoils ?? 0), cards: a.cards + (b.cards ?? 0) })
const inWare = (ware: Ware): Partial<Count> => ('spell' in ware ? { tomes: ware.copies } : 'item' in ware ? { items: 1 } : 'cards' in ware ? { cards: ware.cards.length } : {})
const FORTUNES: Record<string, number> = { minor: 2, good: 3, major: 5 }

/** What the log says that somebody got or gave away. */
function toldOf(entry: LogEntry, seat: number): Partial<Count> {
  if (entry.type === 'lot') return entry.winner === seat ? inWare(entry.got ?? entry.ware) : {}
  if (entry.type === 'handed' && entry.to !== entry.seat) return entry.seat === seat ? { cards: -entry.cards.length } : entry.to === seat ? { cards: entry.cards.length } : {}
  if (!('seat' in entry) || entry.seat !== seat) return {}
  switch (entry.type) {
    case 'paid':
      return { gems: entry.won.length + entry.lost.length }
    case 'cast':
      return entry.stays ? {} : { tomes: -1 }
    case 'item':
      return entry.kept ? {} : { items: -1 }
    case 'spoil':
      return { spoils: -1, gems: FORTUNES[entry.spoil] ?? 0 }
    case 'unpacked':
      return { tomes: entry.kept!.filter((one) => 'spell' in one).length, cards: entry.kept!.filter((one) => 'card' in one && !one.key).length }
    default:
      return {}
  }
}

/** Follows a game, and complains as soon as something appears or disappears that no rule speaks of. */
export function bookkeeper() {
  let last: { state: WarotState; counts: Count[] } | null = null
  return (state: WarotState) => {
    const counts = state.players.map((_, seat) => countOf(state, seat))
    if (last && last.state.players.length === counts.length && state.log.length >= last.state.log.length) {
      const before = last
      const news = state.log.slice(before.state.log.length)
      counts.forEach((count, seat) => {
        let expected = news.reduce((sum, entry) => plus(sum, toldOf(entry, seat)), before.counts[seat])
        // A gem that was bid lies on its lot.
        const laid = (one: WarotState) => one.auction?.lots.flatMap(({ bids, tied }) => (tied && one.auction!.stage === 'viewing' ? [] : bids)).filter(({ by, gem, open }) => by === seat && gem > 0 && !open).length ?? 0
        if (state.auction && state.auction.stage !== 'viewing') expected = plus(expected, { gems: laid(before.state) - laid(state) })
        // Spoils are drawn when the auction begins.
        if (news.some(({ type }) => type === 'auction')) expected = { ...expected, spoils: count.spoils }
        if (JSON.stringify(count) !== JSON.stringify(expected)) throw new Error(`Player ${seat} has ${JSON.stringify(count)} and not ${JSON.stringify(expected)} after ${JSON.stringify(news.map(({ type }) => type))}`)
      })
    }
    last = { state, counts }
  }
}

function checkState(state: WarotState, settings: WarotSettings) {
  state.players.forEach((player: Player, seat) => {
    const { tomes, banners, spoils } = goodsOf(player)
    const keys = everyCard(state, seat).map(({ key }) => key)
    if (new Set(keys).size !== keys.length) throw new Error(`Player ${seat} has a card twice`)
    if (new Set(tomes.map(({ key }) => key)).size !== tomes.length) throw new Error(`Player ${seat} has a tome twice`)
    const slots = player.slots ?? []
    if (!slots.every((key) => key === null || tomes.some((tome) => tome.key === key))) throw new Error('There is a slot with a tome nobody has')
    if (slots.length > settings.slots + 1 || banners.length > 3 || spoils.length > 5) throw new Error('Too much of something')
    if (state.phase !== 'playing' && state.phase !== 'placing' && state.phase !== 'arming' && (player.plans || player.ground || player.asleep || player.smoke || player.slots || (player.slept && state.phase === 'between'))) throw new Error('Something of the last round is still there')
  })
  const all = new Set(state.players.flatMap((_, seat) => everyCard(state, seat).map(({ key }) => key)))
  if (all.size !== state.players.reduce((sum, _, seat) => sum + everyCard(state, seat).length, 0)) throw new Error('Two players have the same card')
}

/** Nobody ever has more left of a card than they have brought, and what they see in a lot is of the right kind. */
function checkDecks({ players, auction, unsold = [] }: WarotState, decks: (OwnDeck | undefined)[]) {
  players.forEach(({ own }, seat) => {
    const deck = decks[seat]
    if (!own !== !deck) throw new Error(`Player ${seat} has a deck, or has none`)
    if (!own || !deck) return
    for (const kind of ['tarots', 'perks', 'spells', 'items'] as const) for (const [id, count] of Object.entries(own[kind])) {
      if (count < 1 || count > ((deck[kind] as Record<string, number>)[id] ?? 0)) throw new Error(`Player ${seat} has ${count} of ${id}`)
    }
  })
  for (const { ware, theirs } of [...(auction?.lots ?? []), ...unsold]) {
    if ('each' in ware !== (theirs !== undefined)) throw new Error('A lot is the same for everybody and not')
    if ('each' in ware && auction?.lots.some((lot) => lot.theirs === theirs) && theirs!.length !== players.length) throw new Error('Somebody sees nothing in a lot')
    if ('each' in ware && !theirs!.every((one) => one === null || ware.each in one)) throw new Error(`There is something else in a lot with ${ware.each}`)
  }
}

/** Plays games between two computer players with these settings. They all end, and nothing is ever wrong on the way. */
export function checkItemGames(from: number, to: number, settings: Partial<WarotSettings> = {}, decksFor?: (game: number, seat: number) => OwnDeck): WarotState[] {
  const all = { ...STANDARD, ...settings }
  const games: WarotState[] = []
  for (let i = from; i < to; i++) {
    const check = bookkeeper()
    const isClose = i % 20 === 0
    const decks = decksFor && [0, 1].map((seat) => decksFor(i, seat))
    const game = playBotGame(i * 7919, (state) => {
      check(state)
      checkState(state, all)
      if (decks) checkDecks(state, decks)
      if (!isClose) return
      for (const seat of [0, 1]) expect(legalActions(state, seat).length > 0).toBe(warot.waitingFor(state).includes(seat))
      expect(JSON.parse(JSON.stringify(state))).toEqual(state)
    }, createGame(['Bot 1', 'Bot 2'], i * 7919, all, decks), WILD)
    expect(game.phase).toBe('gameOver')
    games.push(game)
  }
  return games
}

/** The same for a tournament of so many players. */
export function checkItemTournaments(players: number, from: number, to: number, settings: Partial<WarotSettings> = {}, decksFor?: (game: number, seat: number) => OwnDeck) {
  const all = { ...STANDARD, ...settings }
  const most = everyPlayingCard().length
  expect(all.deck).toBeLessThanOrEqual(most)
  for (let i = from; i < to; i++) {
    const books = new Map<string, ReturnType<typeof bookkeeper>>()
    const decks = decksFor && Array.from({ length: players }, (_, seat) => decksFor(i, seat))
    const end = playBotTournament(players, i * 7919, (state) => {
      const games = [...state.duels.map(({ seats, game }) => ({ seats, game, what: 'duel' })), ...(state.halls ?? []).map(({ seats, game }) => ({ seats, game, what: 'hall' }))]
      for (const { seats, game, what } of games) {
        const name = `${what} ${state.round} ${seats.join()}`
        if (!books.has(name)) books.set(name, bookkeeper())
        books.get(name)!(game)
        checkState(game, all)
        // The Reaper has none.
        if (decks) checkDecks(game, seats.map((seat) => decks[seat]))
      }
    }, all, WILD, decks)
    expect(end.phase).toBe('over')
  }
}
