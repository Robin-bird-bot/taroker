import { everyPlayingCard, isJoker, RANKS, SUITS, type Rank, type Suit, type SuitedCard } from '../../../engine/cards'
import { randomBelow, shuffle } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { isBlind, keyOf, nameOf, open, turnInto, type TableCard } from '../cards'
import { drawCards, drawTarots, dropCards, handsPerTurn, settle, takeIn, throwOut } from '../drawing'
import { LONE_JOKER, rankPoints } from '../hands'
import type { PowerUse } from '../rituals/effect'
import { handsFrom } from '../scoring'
import { isCopy, note, noteSky, withPlayer, withSky, type Gain, type HeldTarot, type TarokerState } from '../state'
import { payBounties } from '../playing'
import { settingOf, tableHands, type TarokerView } from '../view'

/* What Constellations do during a round. Everything here goes by the player it happens to. */

const sameSeat = (gain: Gain, state: TarokerState) => gain.sky === state.constellation
/** Sets the points that the Constellation has given a player, or taken from them. */
const setPoints = (state: TarokerState, seat: Seat, points: number): TarokerState =>
  withPlayer(state, seat, ({ gains }) => {
    const others = gains.filter((gain) => !sameSeat(gain, state))
    return { gains: points === 0 ? others : [...others, { sky: state.constellation, points }] }
  })

/** More places in the hand, until the round ends. */
export const grow = (state: TarokerState, seat: Seat, places: number): TarokerState =>
  places > 0 ? noteSky(withSky(state, seat, ({ grown }) => ({ grown: grown + places })), seat, 'gave', { places }) : state
export function playMoreTurns(state: TarokerState, seat: Seat, most: number): TarokerState {
  if (state.players[seat].sky.plays >= most) return state
  const more = withPlayer(state, seat, (player) => ({ handsLeft: player.handsLeft + handsPerTurn(player), sky: { ...player.sky, plays: player.sky.plays + 1 } }))
  return noteSky(more, seat, 'gave', { plays: 1 })
}
/** Cards that come once they have drawn back up. */
export const drawLater = (state: TarokerState, seat: Seat, count: number): TarokerState => withSky(state, seat, ({ extra }) => ({ extra: extra + count }))
export const wishLater = (state: TarokerState, seat: Seat): TarokerState => withSky(state, seat, ({ wishes }) => ({ wishes: wishes + 1 }))

/** Virgo: a card of the rank they chose. If there is none left to draw, a new one is made. */
export function grantWish(state: TarokerState, { seat }: { seat: Seat }, [rank]: string[]): TarokerState {
  const card = state.players[seat].draw.find((each) => !isJoker(each) && each.rank === rank)
  if (card) {
    const next = noteSky(state, seat, 'gave', { cards: 1, rank: rank as Rank, own: { cards: [card] } })
    return drawCards(withPlayer(next, seat, ({ draw }) => ({ draw: [card, ...draw.filter((each) => each !== card)] })), seat, 1)
  }
  const [at, seed] = randomBelow(SUITS.length, state.seed)
  const made: TableCard = { suit: SUITS[at], rank: rank as Rank, extra: state.log.length }
  return takeIn(noteSky({ ...state, seed }, seat, 'gave', { cards: 1, rank: rank as Rank, own: { cards: [made] } }), seat, [made])
}

// ---- before drawing back up

/** Throws cards away that are not needed. That is no discard turn, so Rituals do not see it. */
export function dropAll(state: TarokerState, { seat }: { seat: Seat }, picks: string[]): TarokerState {
  const cards = state.players[seat].hand.filter((card) => picks.includes(keyOf(card))).map(open)
  return noteSky(dropCards(state, seat, picks), seat, 'threw', { cards: cards.length, own: { cards } })
}
/** Throws away this many cards of their choice, or all of them if there are not more. */
export function shed(state: TarokerState, seat: Seat, count: number): TarokerState {
  const { hand, handsLeft } = state.players[seat]
  if (handsLeft === 0 || hand.length === 0) return state
  const options = hand.map(keyOf)
  if (hand.length <= count) return dropAll(state, { seat }, options)
  return { ...state, pending: { type: 'pick', sky: state.constellation, seat, of: 'hand', options, min: count, max: count } }
}
/** A random card of their hand is played as a High Card. One they cannot see stays where it is. */
export function playByItself(state: TarokerState, seat: Seat): TarokerState {
  const hand = state.players[seat].hand.filter((card) => !isBlind(card))
  if (hand.length === 0) return state
  const [at, seed] = randomBelow(hand.length, state.seed)
  const card = hand[at]
  const setting = settingOf(state, seat)
  const made = handsFrom([card], state.constellation, { ...setting, bars: undefined }).find((each) => each.hand === 'high-card')
  if (!made) return state
  const id = state.log.length
  let next = withPlayer({ ...state, seed }, seat, (player) => ({
    hand: player.hand.filter((each) => each !== card),
    played: [...player.played, { id, hand: made.hand, cards: made.cards, tarots: [], size: 1 }],
  }))
  next = note(next, { type: 'play', round: state.round, seat, hand: tableHands(next.players[seat], next).at(-1)!, isBySky: true })
  return payBounties(next, { seat, id, hand: made.hand, cards: [card] })
}

// ---- at the start of a turn

type Changed = (card: TableCard & SuitedCard, seed: number) => [{ suit: Suit; rank: Rank }, number]
/** Turns some cards of a hand into others. */
function changeCards(state: TarokerState, seat: Seat, which: readonly TableCard[], into: Changed): TarokerState {
  let { seed } = state
  let count = 0
  const hand = state.players[seat].hand.map((card) => {
    if (isJoker(card) || !which.includes(card)) return card
    let face
    ;[face, seed] = into(card, seed)
    if (face.suit === card.suit && face.rank === card.rank) return card
    count++
    return turnInto(card, face)
  })
  const next = withPlayer({ ...state, seed }, seat, () => ({ hand }))
  return count > 0 ? noteSky(settle(next, seat), seat, 'changed', { cards: count }) : { ...state, seed }
}
/** Jokers never change, and neither does a card nobody can see. */
const changeable = (state: TarokerState, seat: Seat) => state.players[seat].hand.filter((card) => !isJoker(card) && !isBlind(card))

/** Cards of a suit that were there at the start of the turn before are of another suit now. */
export const turnOld = (from: Suit, to: Suit) => (state: TarokerState, seat: Seat): TarokerState => {
  const { hand, sky } = state.players[seat]
  const old = hand.filter((card) => !isJoker(card) && card.suit === from && sky.held.includes(nameOf(card)))
  return changeCards(state, seat, old, ({ rank }, seed) => [{ suit: to, rank }, seed])
}
/** From a 2 up to an Ace. */
const UPWARD: Rank[] = [...RANKS.slice(1), 'A']
/** Each card goes up or down in rank, from their second turn on. An Ace cannot go up, and a 2 cannot go down. */
export const shiftRanks = (by: Record<Suit, number>) => (state: TarokerState, seat: Seat): TarokerState =>
  state.players[seat].turns < 2 ? state : changeCards(state, seat, state.players[seat].hand, ({ suit, rank }, seed) => [{ suit, rank: UPWARD[UPWARD.indexOf(rank) + by[suit]] ?? rank }, seed])
export const randomSuits = (state: TarokerState, seat: Seat): TarokerState =>
  changeCards(state, seat, state.players[seat].hand, ({ rank }, seed) => {
    const [at, next] = randomBelow(SUITS.length, seed)
    return [{ suit: SUITS[at], rank }, next]
  })
/** This many cards become copies of as many others. */
export function copyCards(state: TarokerState, seat: Seat, count: number): TarokerState {
  const [mixed, seed] = shuffle(changeable(state, seat) as (TableCard & SuitedCard)[], state.seed)
  if (mixed.length < count * 2) return state
  return changeCards({ ...state, seed }, seat, mixed.slice(0, count), (card, next) => {
    const { suit, rank } = mixed[mixed.indexOf(card) + count]
    return [{ suit, rank }, next]
  })
}
const SUITED = everyPlayingCard().filter((card): card is SuitedCard => !isJoker(card))
/** Some cards, up to this many, become any others. */
export function randomCards(state: TarokerState, seat: Seat, most: number): TarokerState {
  const [mixed, first] = shuffle(changeable(state, seat), state.seed)
  const [count, seed] = randomBelow(most + 1, first)
  return changeCards({ ...state, seed }, seat, mixed.slice(0, count), (_, before) => {
    const [at, next] = randomBelow(SUITED.length, before)
    return [SUITED[at], next]
  })
}
/** A lot of cards come in one of their turns, or in their last one if that comes before. */
export function burst(state: TarokerState, seat: Seat, turn: number, count: number): TarokerState {
  const player = state.players[seat]
  const isLastTurn = player.discardsLeft === 0 && player.handsLeft <= handsPerTurn(player)
  if (player.sky.burst || (player.turns < turn && !isLastTurn)) return state
  const cards = Math.min(count, player.draw.length)
  return drawCards(noteSky(withSky(state, seat, () => ({ burst: true })), seat, 'gave', { cards }), seat, cards)
}

// ---- powers

/** Sagittarius: every Sword they can see, for every hand of a rival that has something to lose. */
export const swordTargets = (view: TarokerView): PowerUse[] =>
  view.hand.filter((card) => !isJoker(card) && card.suit === 'swords').flatMap((card) =>
    view.inRound.filter((seat) => seat !== view.you).flatMap((seat) =>
      view.players[seat].played.flatMap(({ faceDown, total }, hand) => (faceDown || total <= 0 ? [] : [{ cards: [keyOf(card)], on: { seat, hand } }])),
    ),
  )
export function sword(state: TarokerState, seat: Seat, { cards: [key], on }: PowerUse): TarokerState {
  const card = state.players[seat].hand.find((each) => keyOf(each) === key) as TableCard & SuitedCard
  const points = rankPoints(card.rank)
  const next = noteSky(throwOut(state, seat, [key], false), seat, 'took', { points, on, own: { cards: [open(card)] } })
  return withPlayer(next, on!.seat, ({ played }) => ({ played: played.map((hand, i) => (i === on!.hand ? { ...hand, struck: (hand.struck ?? 0) + points } : hand)) }))
}

// ---- points, Tarots and the end of the round

/** Mars: a part of all they have thrown away in discard turns comes off their score. */
export function tax(state: TarokerState, seat: Seat, cards: TableCard[], part: number): TarokerState {
  const value = cards.reduce((sum, card) => sum + (isJoker(card) ? LONE_JOKER : rankPoints(card.rank)), 0)
  const before = Math.floor(state.players[seat].sky.tossed / part)
  const next = withSky(state, seat, ({ tossed }) => ({ tossed: tossed + value }))
  const now = Math.floor(next.players[seat].sky.tossed / part)
  return now > before ? noteSky(setPoints(next, seat, -now), seat, 'took', { points: now - before }) : next
}
/** Libra: points for whoever has played exactly as many cards of these suits as of the others. Jokers do not count. */
export function balance(state: TarokerState, seat: Seat, suits: Suit[], points: number): TarokerState {
  const played = state.players[seat].played.flatMap(({ cards }) => cards.flatMap(({ card }) => (isJoker(card) ? [] : [card.suit])))
  const count = played.filter((suit) => suits.includes(suit)).length
  return played.length > 0 && count * 2 === played.length ? noteSky(setPoints(state, seat, points), seat, 'gave', { points }) : state
}
/** A Tarot for every full so many points. */
export function payTarotsFor(state: TarokerState, seat: Seat, score: number, each: number): TarokerState {
  const count = Math.max(0, Math.floor(score / each))
  if (count === 0) return state
  const next = drawTarots(state, seat, count)
  const tarots = next.players[seat].tarots.length - state.players[seat].tarots.length
  return tarots > 0 ? noteSky(next, seat, 'gave', { tarots }) : state
}
/** They lose this many Tarots by chance. Those go back to their deck. */
export function stealTarots(state: TarokerState, seat: Seat, count: number): TarokerState {
  const [mixed, seed] = shuffle(state.players[seat].tarots, state.seed)
  const lost: HeldTarot[] = mixed.slice(0, count)
  if (lost.length === 0) return state
  const next = withPlayer({ ...state, seed }, seat, ({ tarots, usedTarots }) => ({ tarots: tarots.filter((held) => !lost.includes(held)), usedTarots: [...usedTarots, ...lost.filter((held) => !isCopy(held))] }))
  return noteSky(next, seat, 'took', { tarots: lost.length, own: { tarots: lost } })
}
