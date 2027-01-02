import { BOT_KINDS } from '../../../data'
import { measuring, playBotGame } from '../bots'
import { goodsOf, itemText } from '../goods'
import { createGame } from '../rules'
import { cardsLeft } from '../rounds'
import { STANDARD, type WarotSettings } from '../settings'
import type { Seat } from '../../../engine/turns'
import type { Ware, WarotState } from '../state'
import type { TournamentState } from '../tournament'
import { playBotTournament } from '../tournamentBots'

/*
 * The other half of the balance test: whole games with everything switched on. How long they last, what is sold for how much,
 * how often things are used when somebody has them, and whether whoever wins the first rounds wins anyway.
 */

/** How often something happened, by name. Two of them can be added up. */
export type Counts = Record<string, number>
export const addCounts = (a: Counts, b: Counts): Counts => Object.entries(b).reduce((sum, [name, value]) => ({ ...sum, [name]: (sum[name] ?? 0) + value }), a)

export const wareName = (ware: Ware): string =>
  'each' in ware ? `any ${ware.each}` : 'spell' in ware ? `spell ${ware.spell}` : 'item' in ware ? `item ${ware.item}` : 'pack' in ware ? `pack ${ware.pack}` : 'cards' in ware ? 'cards' : 'perk' in ware ? `perk ${ware.perk.id}` : `tarot ${ware.tarot}`

/** Somebody who looks at every game of a table after every move, and counts each thing once. */
function counter(counts: Counts) {
  const add = (name: string, by = 1) => void (counts[name] = (counts[name] ?? 0) + by)
  const seen = new Set<string>()
  const isNew = (key: string) => !seen.has(key) && seen.add(key) !== undefined

  function begins({ players }: WarotState) {
    add('rounds')
    for (const { slots, goods } of players) {
      const { tomes = [], items = [] } = goods ?? {}
      if (slots) {
        add('dealt')
        if (slots.every((key) => key === null)) add('dealt nothing')
        for (const key of slots) if (key) add(`spell ${tomes.find((tome) => tome.key === key)!.id} dealt`)
      }
      add('tomes', tomes.length)
      add('items', items.length)
      for (const id of new Set(items)) add(`item ${id} held`)
    }
  }
  function ends({ log, winner, players }: WarotState) {
    const round = log.slice(log.findLastIndex(({ type }) => type === 'round'))
    const score = (seat: Seat) => (winner === null ? 0.5 : +(winner === seat))
    add('turns', round.filter(({ type }) => type === 'turn').length)
    if (winner === null) add('rounds nobody won')
    if (winner === round.flatMap((entry) => (entry.type === 'round' ? [entry.first] : []))[0]) add('rounds the first won')
    for (const entry of round) {
      if (entry.type === 'cast') {
        add(`spell ${entry.spell} used`)
        add(`spell ${entry.spell} won`, score(entry.seat))
      }
      if (entry.type === 'item' && !entry.kept) {
        add(`item ${entry.item} used`)
        add(`item ${entry.item} won`, score(entry.seat))
      }
    }
    const fields = round.flatMap((entry) => (entry.type === 'item' && itemText(entry.item).kind === 'battlefield' ? [entry.seat] : []))
    if (fields.length > 0) add('rounds with a Battlefield')
    if (new Set(fields).size > 1) add('rounds with two Battlefields')
    if (players.some((player) => goodsOf(player).banners.length > 0)) add('rounds with a banner')
  }
  function sold({ auction, players, log }: WarotState) {
    add('auctions')
    for (const { ware, bids, end } of auction!.lots) {
      const totals = new Map<Seat, number>()
      for (const { by, gem, worth } of bids) if (gem > 0) totals.set(by, (totals.get(by) ?? 0) + worth)
      const name = wareName(ware)
      const sorted = [...totals.values()].sort((a, b) => b - a)
      for (const what of ['lots', name]) {
        add(`${what} ${end!.how}`)
        add(`${what} bidders`, totals.size)
        if (totals.size > 1) add(`${what} fought`)
        if (end!.how === 'won') {
          add(`${what} paid`, end!.total)
          add(`${what} paid by others`, sorted.slice(1).reduce((sum, total) => sum + total, 0))
        }
      }
    }
    const today = log.slice(log.findLastIndex(({ type }) => type === 'auction'))
    for (const entry of today) if (entry.type === 'spoil') add(`spoil ${entry.spoil} used`)
    for (const entry of today) if (entry.type === 'spoil') add(`spoil ${entry.spoil} held`)
    for (const player of players) {
      for (const id of new Set(goodsOf(player).spoils)) add(`spoil ${id} held`)
      add('gems kept', goodsOf(player).gems.reduce((sum, gem) => sum + gem, 0))
      add('bidders')
    }
  }
  return (games: { id: string; state: WarotState }[]) => {
    for (const { id, state } of games) {
      const key = `${id} ${state.round}`
      if ((state.phase === 'arming' || state.phase === 'placing') && isNew(`${key} begins`)) begins(state)
      if (state.phase === 'roundEnd' || state.phase === 'gameOver') if (isNew(`${key} ends`)) ends(state)
      if (state.auction?.stage === 'over' && state.auction.lots.every(({ end }) => end) && isNew(`${key} sold`)) sold(state)
    }
  }
}

/** Plays a whole game with so many players, and counts. */
export function playEconomy(players: number, seed: number, care: number, settings: WarotSettings = STANDARD): Counts {
  const counts: Counts = { games: 1 }
  const look = counter(counts)
  // Everybody plays hard, and the archetypes take turns.
  const { archetypes } = BOT_KINDS.warot
  const style = { mind: measuring(care), brains: Array.from({ length: players }, (_, seat) => ({ level: 'hard', archetype: archetypes[(Math.floor(seed / 7919) * (seat + 1) + seat) % archetypes.length].id })) }
  if (players === 2) {
    const firsts: (Seat | null)[] = []
    /** The chance somebody had to win by the cards they had, and whether they did, is what `ahead` is for. */
    const left: number[][] = []
    const end = playBotGame(seed, (state) => {
      look([{ id: 'game', state }])
      if ((state.phase === 'roundEnd' || state.phase === 'gameOver') && firsts.length < state.round) {
        firsts.push(state.winner)
        left.push(state.players.map(cardsLeft))
      }
    }, createGame(['A', 'B'], seed, settings), style)
    counts['rounds of a game'] = end.round
    early(counts, firsts, end.champion)
    ahead(counts, left, end.champion)
    return counts
  }
  const firsts: (Seat | null)[][] = Array.from({ length: players }, () => [])
  const end = playBotTournament(players, seed, (state: TournamentState) => {
    look([
      ...state.duels.map(({ seats, game, end: over }) => ({ id: `duel ${seats.join()}`, state: over?.game ?? game })),
      ...(state.halls ?? []).map(({ seats, game }) => ({ id: `hall ${seats.join()}`, state: game })),
    ])
    for (const { seats, end: over } of state.duels) {
      if (!over) continue
      for (const [i, seat] of seats.entries()) if (seat < players && firsts[seat].length < state.round) firsts[seat].push(over.game.winner === null ? null : +(over.game.winner !== i))
    }
  }, settings, style)
  counts['rounds of a game'] = end.round
  // Whoever won both of their first rounds: how often do they win it all?
  for (const [seat, rounds] of firsts.entries()) {
    const won = rounds.slice(0, 2).filter((winner) => winner === 0).length
    counts[`won ${won} of 2`] = (counts[`won ${won} of 2`] ?? 0) + 1
    counts[`won ${won} of 2 and the game`] = (counts[`won ${won} of 2 and the game`] ?? 0) + +(end.champion === seat)
  }
  return counts
}
/** Does whoever wins the first rounds win anyway? */
function early(counts: Counts, winners: (Seat | null)[], champion: Seat | null) {
  const add = (name: string, by = 1) => void (counts[name] = (counts[name] ?? 0) + by)
  for (const many of [1, 2, 3]) {
    const [first] = winners
    if (first === null || winners.length < many || !winners.slice(0, many).every((winner) => winner === first)) continue
    add(`won the first ${many}`)
    add(`won the first ${many} and the game`, champion === null ? 0.5 : +(champion === first))
  }
}
/** How often somebody who had so many more cards after a round won the game. */
function ahead(counts: Counts, left: number[][], champion: Seat | null) {
  for (const [mine, theirs] of left.slice(0, -1)) {
    if (mine === theirs || mine === 0 || theirs === 0) continue
    const [more, less] = [Math.max(mine, theirs), Math.min(mine, theirs)]
    const name = `ahead ${Math.min(4, Math.ceil((more - less) / 5))}`
    counts[name] = (counts[name] ?? 0) + 1
    counts[`${name} and the game`] = (counts[`${name} and the game`] ?? 0) + (champion === null ? 0.5 : +(champion === (mine > theirs ? 0 : 1)))
  }
}
