/** Shared by the tests. Nothing in the game uses this. */
import { everyPlayingCard, type Rank, type Suit } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { keyOf, type TableCard } from './cards'
import { CONSTELLATION_IDS, type ConstellationId } from './constellations'
import { createGame, taroker, type TarokerAction } from './rules'
import { handsFrom } from './scoring'
import { TAROT_IDS, withPlayer, type Attached, type TarokerState, type TarotId } from './state'
import { tableHands } from './view'

const SUIT: Record<string, Suit> = { p: 'pentagrams', c: 'cups', s: 'swords', w: 'wands' }
/** "Qs 9c *" is the Queen of Swords, the 9 of Cups and a Joker. */
export const cards = (text: string): TableCard[] => {
  let jokers = 0
  return text.split(' ').filter(Boolean).map((word) =>
    word === '*' ? { joker: ++jokers as 1 | 2 } : { rank: word.slice(0, -1) as Rank, suit: SUIT[word.slice(-1)] },
  )
}

/** One that does nothing unless somebody plays a flush. */
export const QUIET: ConstellationId = 'canis-major'
/** A new game where every round has the same Constellation, quiet unless you name another. */
export function start(seats = 3, seed = 5, sky: ConstellationId = QUIET): TarokerState {
  const state = createGame(['You', 'Ash', 'Vesper', 'Rook'].slice(0, seats), seed, [sky])
  return { ...state, constellationDeck: Array(40).fill(sky) }
}

export const act = (state: TarokerState, action: TarokerAction): TarokerState => {
  const result = taroker.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
export const refusal = (state: TarokerState, action: TarokerAction) => {
  const result = taroker.applyAction(state, action)
  return result.ok ? null : result.reason
}

/** Gives a player these cards and Tarots to hold. Their other cards go on top of their draw pile. */
export function hold(state: TarokerState, seat: Seat, text: string, tarots: TarotId[] = []): TarokerState {
  const wanted = cards(text)
  const keys = wanted.map(keyOf)
  return withPlayer(state, seat, (player) => ({
    hand: wanted,
    draw: [...player.hand, ...player.draw].filter((card) => !keys.includes(keyOf(card))),
    tarots,
    tarotDeck: TAROT_IDS.filter((id) => !tarots.includes(id) && !player.usedTarots.includes(id)),
  }))
}
/** Puts these on top of a player's draw pile. */
export const stack = (state: TarokerState, seat: Seat, text: string): TarokerState => {
  const top = cards(text)
  const keys = top.map(keyOf)
  return withPlayer(state, seat, ({ draw }) => ({ draw: [...top, ...draw.filter((card) => !keys.includes(keyOf(card)))] }))
}
/** Puts a hand on the table for a player, as if they had played it, with these Tarots of theirs on it. */
export function table(state: TarokerState, seat: Seat, text: string, tarots: TarotId[] = []): TarokerState {
  const wanted = cards(text)
  const keys = wanted.map(keyOf)
  const made = handsFrom(wanted, state.constellation)[0]
  const attached = tarots.map((tarot): Attached => ({ tarot, by: seat, cards: [], at: state.log.length }))
  return withPlayer(state, seat, (player) => ({
    hand: player.hand.filter((card) => !keys.includes(keyOf(card))),
    draw: player.draw.filter((card) => !keys.includes(keyOf(card))),
    handsLeft: player.handsLeft - 1,
    played: [...player.played, { hand: made.hand, cards: made.cards, tarots: attached }],
    tarots: player.tarots.filter((id) => !tarots.includes(id)),
    tarotDeck: player.tarotDeck.filter((id) => !tarots.includes(id)),
  }))
}

/** Each hand's total for one player. */
export const totals = (state: TarokerState, seat: Seat) => tableHands(state.players[seat], state.constellation).map(({ total }) => total)

/** Says what is wrong if a card, a Tarot or a Constellation has been lost or copied. */
export function missing(state: TarokerState): string | null {
  const cardsOf = state.players.map((): string[] => [])
  const tarotsOf = state.players.map(({ tarots, tarotDeck, usedTarots }) => [...tarots, ...tarotDeck, ...usedTarots])
  const own = (list: TableCard[], holder: Seat) => {
    for (const { from = holder, ...card } of list) if (card.extra === undefined) cardsOf[from].push(keyOf(card))
  }
  const everywhere = state.players.flatMap((player) => [...player.hand, ...player.discards, ...player.played.flatMap((hand) => hand.cards.map(({ card }) => card))])
  state.players.forEach((player, seat) => {
    own([...player.hand, ...player.draw, ...player.discards, ...player.played.flatMap((hand) => hand.cards.map(({ card }) => card))], seat)
    if (new Set(player.hand.map(keyOf)).size !== player.hand.length) return
    for (const { tarot, by, cards: burning } of player.played.flatMap((hand) => hand.tarots)) {
      tarotsOf[by].push(tarot)
      own(burning, by)
    }
  })
  if (everywhere.some((card) => card.from !== undefined && !state.players[card.from])) return 'a card has no owner'
  const deck = everyPlayingCard().map(keyOf).sort().join()
  for (const [seat, list] of cardsOf.entries()) if (list.sort().join() !== deck) return `player ${seat} has ${list.length} cards`
  const all = [...TAROT_IDS].sort().join()
  for (const [seat, list] of tarotsOf.entries()) if (list.sort().join() !== all) return `player ${seat} has ${list.length} Tarots`
  for (const player of state.players) {
    if (new Set(player.hand.map(keyOf)).size !== player.hand.length) return 'two cards in a hand share a name'
    if (player.constellations.length !== player.wins || !player.constellations.every((id) => CONSTELLATION_IDS.includes(id))) return 'the Constellations kept do not match the wins'
  }
  return null
}
