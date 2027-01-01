import { isJoker, type SuitedCard } from '../../engine/cards'
import { shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { keyOf, mark, open, turnInto, type TableCard } from './cards'
import { constellation } from './constellations'
import { having, RITUALS, sumOf, worksOf } from './rituals'
import { noteRitual, withPlayer, type Active, type Player, type RitualId, type TarokerState, type Work } from './state'

/*
 * Moving cards and Tarots between a player's piles and their hand. Every card that is drawn comes through here,
 * because Rituals can change it on the way.
 */

export const worksFor = (state: TarokerState, seat: Seat): Work[] => worksOf(state.players[seat].active)

/** How many cards a player draws back up to. */
export function handSizeOf({ active, wins, sky: { grown } }: Pick<Player, 'active' | 'wins' | 'sky'>, { settings, constellation: sky }: Pick<TarokerState, 'settings' | 'constellation'>): number {
  const { holds = settings.handSize, extraCards = 0, slots } = constellation(sky)
  return Math.max(1, holds + extraCards + grown + (slots?.({ wins }) ?? 0) + sumOf(worksOf(active), 'holds'))
}

/** How many hands a player plays in one turn. */
export const handsPerTurn = ({ active }: Pick<Player, 'active'>) => Math.max(1, ...worksOf(active).map(({ id }) => RITUALS[id].handsPerTurn ?? 1))

/** Points for the player, not for one of their hands. */
export function gain(state: TarokerState, seat: Seat, ritual: RitualId, points: number, cards?: TableCard[]): TarokerState {
  if (points === 0) return state
  const next = withPlayer(state, seat, ({ gains }) => ({
    gains: gains.some((each) => each.ritual === ritual)
      ? gains.map((each) => (each.ritual === ritual ? { ritual, points: each.points + points } : each))
      : [...gains, { ritual, points }],
  }))
  return noteRitual(next, seat, ritual, 'gave', { points, ...(cards && { cards: cards.length, own: { cards } }) })
}

// ---- playing cards

/** Cards leave the draw pile for the hand. Some Rituals turn them into other cards on the way. */
function takeTop(state: TarokerState, seat: Seat, count: number): TarokerState {
  const { hand, draw } = state.players[seat]
  const works = having(worksFor(state, seat), 'turns')
  let { seed } = state
  const came = draw.slice(0, count).map((drawn) => {
    if (isJoker(drawn)) return drawn
    let card: TableCard = drawn
    for (const work of works) {
      const [face, next] = RITUALS[work.id].turns!(card as TableCard & SuitedCard, drawn, work, seed)
      seed = next
      if (face !== card) card = turnInto(card, face)
    }
    return card
  })
  return withPlayer({ ...state, seed }, seat, () => ({ hand: [...hand, ...came], draw: draw.slice(count) }))
}

/** Makes a hand into what its player's Rituals want of it. Needed whenever cards have come into it. */
export function settle(state: TarokerState, seat: Seat): TarokerState {
  const works = worksFor(state, seat)
  for (const { id } of having(works, 'eats')) {
    for (;;) {
      const eaten = state.players[seat].hand.filter(RITUALS[id].eats!)
      if (eaten.length === 0) break
      state = withPlayer(state, seat, ({ hand, away }) => ({ hand: hand.filter((card) => !eaten.includes(card)), away: [...away, ...eaten.map(open)] }))
      state = takeTop(gain(state, seat, id, eaten.length, eaten), seat, eaten.length)
    }
  }
  for (const { id } of having(works, 'settles')) state = RITUALS[id].settles!(state, seat)
  return state
}

/** Draws cards, however many are held already. */
export const drawCards = (state: TarokerState, seat: Seat, count: number): TarokerState => (count > 0 ? settle(takeTop(state, seat, count), seat) : state)
/** Draws up to a full hand, with nothing to choose. */
export function refill(state: TarokerState, seat: Seat): TarokerState {
  const player = state.players[seat]
  return drawCards(state, seat, handSizeOf(player, state) - player.hand.length)
}
/** A card comes into the hand from somewhere else. */
export const takeIn = (state: TarokerState, seat: Seat, cards: TableCard[]): TarokerState =>
  // What was Sanguine in a played hand is so in this hand only if its new holder is.
  settle(withPlayer(state, seat, ({ hand }) => ({ hand: [...hand, ...cards.map((card) => (card.marks?.thirst ? mark(card, { thirst: undefined }) : card))] })), seat)

/** Takes these cards out of a player's deck and hand for the rest of the round. What left the hand is drawn again. */
export function banish(state: TarokerState, seat: Seat, isGone: (card: SuitedCard) => boolean): TarokerState {
  const goes = (card: TableCard) => !isJoker(card) && isGone(card)
  const lost = state.players[seat].hand.filter(goes).map(open)
  const next = withPlayer(state, seat, ({ hand, draw, away }) => ({
    hand: hand.filter((card) => !goes(card)),
    draw: draw.filter((card) => !goes(card)),
    away: [...away, ...lost, ...draw.filter(goes)],
  }))
  return drawCards(next, seat, lost.length)
}

/** Puts a draw pile in the order its player's Rituals want. */
export function arrange(state: TarokerState, seat: Seat): TarokerState {
  for (const { id } of having(worksFor(state, seat), 'arranges')) {
    const [draw, seed] = RITUALS[id].arranges!(state.players[seat].draw, state.seed)
    state = withPlayer({ ...state, seed }, seat, () => ({ draw }))
  }
  return top(state, seat)
}
export function top(state: TarokerState, seat: Seat): TarokerState {
  for (const { id } of having(worksFor(state, seat), 'tops')) {
    state = withPlayer(state, seat, ({ draw }) => {
      const card = draw.find(RITUALS[id].tops!)
      return card ? { draw: [card, ...draw.filter((other) => other !== card)] } : {}
    })
  }
  return state
}

/** Throws cards from the hand on the discard pile, without anything coming of it. */
export const dropCards = (state: TarokerState, seat: Seat, keys: string[]): TarokerState =>
  withPlayer(state, seat, ({ hand, discards }) => ({
    hand: hand.filter((card) => !keys.includes(keyOf(card))),
    discards: [...discards, ...hand.filter((card) => keys.includes(keyOf(card))).map(open)],
  }))
/** Throws cards from the hand on the discard pile. Potions and Tomes can do something with that. */
export function throwOut(state: TarokerState, seat: Seat, keys: string[], isTurn: boolean): TarokerState {
  const cards = state.players[seat].hand.filter((card) => keys.includes(keyOf(card))).map(open)
  let next = dropCards(state, seat, keys)
  for (const { id } of having(worksFor(state, seat), 'discarded')) next = RITUALS[id].discarded!(next, seat, cards, isTurn)
  return next
}

// ---- Tarots

/** Draws Tarots. The used ones are shuffled back in when there are not enough. Holding all 22, there is nothing left. */
export function drawTarots(state: TarokerState, seat: Seat, count: number): TarokerState {
  let { tarotDeck, usedTarots } = state.players[seat]
  let { seed } = state
  if (tarotDeck.length < count && usedTarots.length > 0) {
    let more
    ;[more, seed] = shuffle(usedTarots, seed)
    tarotDeck = [...tarotDeck, ...more]
    usedTarots = []
  }
  return withPlayer({ ...state, seed }, seat, ({ tarots }) => ({ tarots: [...tarots, ...tarotDeck.slice(0, count)], tarotDeck: tarotDeck.slice(count), usedTarots }))
}
/** The same, because of a Ritual. */
export function payTarots(state: TarokerState, seat: Seat, ritual: RitualId, count = 1): TarokerState {
  const next = drawTarots(state, seat, count)
  const tarots = next.players[seat].tarots.length - state.players[seat].tarots.length
  return tarots > 0 ? noteRitual(next, seat, ritual, 'gave', { tarots }) : state
}

// ---- Rituals

/** Takes one from the top of the Ritual deck into the hand. The used ones are shuffled when it runs out. */
export function drawRituals(state: TarokerState, seat: Seat, count: number): TarokerState {
  for (let i = 0; i < count; i++) {
    let { ritualDeck, usedRituals } = state.players[seat]
    let { seed } = state
    if (ritualDeck.length === 0) {
      ;[ritualDeck, seed] = shuffle(usedRituals, seed)
      usedRituals = []
    }
    state = withPlayer({ ...state, seed }, seat, ({ rituals }) => ({ rituals: [...rituals, ...ritualDeck.slice(0, 1)], ritualDeck: ritualDeck.slice(1), usedRituals }))
  }
  return state
}

/** Changes one Ritual in play, wherever it is attached. */
export function changeActive(state: TarokerState, seat: Seat, id: RitualId, change: (active: Active) => Partial<Active>): TarokerState {
  const apply = (each: Active): Active => {
    if (each.id === id) return { ...each, ...change(each) }
    return each.with ? { ...each, with: apply(each.with) } : each
  }
  return withPlayer(state, seat, ({ active }) => ({ active: active.map(apply) }))
}
export const activeOf = (state: TarokerState, seat: Seat, id: RitualId): Active | undefined =>
  state.players[seat].active.flatMap((each) => [each, ...(each.with ? [each.with] : [])]).find((each) => each.id === id)
