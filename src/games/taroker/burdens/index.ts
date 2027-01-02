import { cardId, everyPlayingCard, isJoker, type SuitedCard } from '../../../engine/cards'
import { random, randomBelow, shuffle, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { isBlind, mark, open, turnBack, turnInto, type TableCard } from '../cards'
import { settle, worksFor } from '../drawing'
import { isSafe } from '../rituals'
import { withPlayer, type Burden, type TarokerState } from '../state'
import type { Theme } from '../themes'
import type { BurdenEffect } from './effect'

/** More stacks than this only make a Burden last longer. */
export const MOST_STACKS = 5
export const byStacks = (list: readonly number[], stacks: number) => list[Math.min(stacks, MOST_STACKS) - 1]

/** How likely infected cards are to infect each card beside them, every turn. */
const SPREAD = [0.25, 0.3, 0.35, 0.4, 0.45]
/** Someone can have infected cards without the Burden. Then they spread as with one stack. */
export const spreadOf = (burden: Burden | undefined) => byStacks(SPREAD, burden?.stacks ?? 1)
/** What Sanguine cards take from each card of another suit beside them. */
export const drainOf = ({ stacks }: Burden) => Math.min(stacks, MOST_STACKS)

/** Changes some cards in a hand by chance. Each that `fits` gets its own throw of the dice. */
function strike(state: TarokerState, seat: Seat, chance: number, fits: (card: TableCard) => boolean, change: (card: TableCard, seed: Seed) => [TableCard, Seed]) {
  let { seed } = state
  const hand = state.players[seat].hand.map((card) => {
    if (!fits(card)) return card
    let luck: number
    ;[luck, seed] = random(seed)
    if (luck < chance) [card, seed] = change(card, seed)
    return card
  })
  return withPlayer({ ...state, seed }, seat, () => ({ hand }))
}

const isBurnt = (card: TableCard) => card.marks?.burnt === true
const isInfected = (card: TableCard) => card.marks?.infected !== undefined
const infect = (card: TableCard) => mark(card, { infected: 1 })
/** The infection gets worse in a row of cards, and reaches some of those beside it. What burned up is left alone. */
function fester(row: readonly TableCard[], spread: number, seed: Seed): [TableCard[], Seed] {
  const wasSick = row.map((card) => isInfected(card) && !isBurnt(card))
  const now = row.map((card, i) => {
    if (wasSick[i]) return mark(card, { infected: card.marks!.infected! + 1 })
    if (isBurnt(card)) return card
    for (const beside of [i - 1, i + 1]) {
      if (!wasSick[beside]) continue
      let luck: number
      ;[luck, seed] = random(seed)
      if (luck < spread) return infect(card)
    }
    return card
  })
  return [now, seed]
}

const SUITED = everyPlayingCard().filter((card): card is SuitedCard => !isJoker(card))
/** Turns a card into any other one. Jokers can be cursed too, but nothing becomes one. */
function curse(card: TableCard, seed: Seed): [TableCard, Seed] {
  const others = SUITED.filter((face) => cardId(face) !== cardId(card))
  const [at, next] = randomBelow(others.length, seed)
  return [mark(turnInto(card, others[at]), { cursed: (card.marks?.cursed ?? 0) + 1 }), next]
}

const isSanguine = (card: TableCard, { suit }: Burden) => !isJoker(card) && card.suit === suit
/** What is left of a row of cards once some of them have taken from those beside them. Sanguine cards spare each other. */
const bitten = (row: readonly TableCard[], bites: (card: TableCard) => boolean, isSpared: (card: TableCard) => boolean, loss: number, isSafe: (card: TableCard) => boolean) =>
  row.map((card, i) => {
    const beside = [row[i - 1], row[i + 1]].filter((other) => other && bites(other)).length
    return beside === 0 || isSpared(card) || isSafe(card) ? card : mark(card, { bled: (card.marks?.bled ?? 0) + beside * loss })
  })
/** Cards somebody plays: the Sanguine ones among them will take from those beside them in that hand, once. */
export const thirsting = (cards: readonly TableCard[], burdens: readonly Burden[]): TableCard[] => {
  const burden = burdenOf(burdens, 'corrupted')
  return cards.map((card) => (burden && isSanguine(card, burden) ? mark(card, { thirst: 1 }) : card.marks?.thirst ? mark(card, { thirst: undefined }) : card))
}
/** In every hand on somebody's table that has not had it yet, the Sanguine cards take from those beside them. Then they are docile. */
export function feast(state: TarokerState, seat: Seat): TarokerState {
  const { played, burdens } = state.players[seat]
  const burden = burdenOf(burdens, 'corrupted')
  const isHungry = (card: TableCard) => card.marks?.thirst === 1
  if (!played.some(({ cards }) => cards.some(({ card }) => isHungry(card)))) return state
  const works = worksFor(state, seat)
  return withPlayer(state, seat, () => ({
    played: played.map((each) => {
      const row = bitten(each.cards.map(({ card }) => card), isHungry, ({ marks }) => marks?.thirst !== undefined, burden ? drainOf(burden) : 0, (card) => isSafe(card, works))
      return { ...each, cards: each.cards.map((scored, i) => ({ ...scored, card: isHungry(row[i]) ? mark(row[i], { thirst: 2 }) : row[i] })) }
    }),
  }))
}

/** What each Burden does. They go by the name of their theme, because every theme has one. */
export const BURDENS: Record<Theme, BurdenEffect> = {
  /* Burned */ fiery: {
    odds: [0.18, 0.3, 0.42, 0.54, 0.65],
    goesOn: (state, seat) => withPlayer(state, seat, ({ hand }) => ({ hand: hand.map((card) => (card.marks?.fire ? mark(card, { fire: undefined, burnt: true }) : card)) })),
    strikes: (state, seat, { stacks }) => strike(state, seat, chanceOf('fiery', stacks), (card) => !isBurnt(card), (card, seed) => [mark(card, { fire: true }), seed]),
    gives: ({ marks }) => (marks?.fire ? 2 : 0),
    takes: ({ marks }, points) => (marks?.burnt ? points : 0),
    // A fire in the hand goes out before it can burn the card. One that was played has paid already.
    heals: (card, lies) => mark(card, { burnt: undefined, ...(!lies && { fire: undefined }) }),
  },
  /* Blind works while cards are drawn: see `goBlind`. */ celestial: { odds: [0.08, 0.12, 0.16, 0.2, 0.24], heals: open },
  /* Sanguine */ corrupted: {
    strikes(before, seat, burden) {
      const state = feast(before, seat)
      const works = worksFor(state, seat)
      const isThirsty = (card: TableCard) => isSanguine(card, burden)
      return withPlayer(state, seat, ({ hand }) => ({ hand: bitten(hand, isThirsty, isThirsty, drainOf(burden), (card) => isSafe(card, works)) }))
    },
    takes: ({ marks }) => marks?.bled ?? 0,
    // A card in a played hand is docile then, without a bite.
    heals: (card, lies) => mark(card, { bled: undefined, thirst: lies && card.marks?.thirst ? 2 : undefined }),
  },
  /* Infected */ plagued: {
    odds: [0.08, 0.14, 0.19, 0.24, 0.29],
    goesOn(state, seat, burden) {
      const { hand, played } = state.players[seat]
      const spread = spreadOf(burden)
      let { seed } = state
      const go = (row: readonly TableCard[]) => {
        let now: TableCard[]
        ;[now, seed] = fester(row, spread, seed)
        return now
      }
      const held = go(hand)
      // It does not stop when a hand is played.
      const lying = played.map((each) => {
        const row = go(each.cards.map(({ card }) => card))
        return { ...each, cards: each.cards.map((scored, i) => ({ ...scored, card: row[i] })) }
      })
      return withPlayer({ ...state, seed }, seat, () => ({ hand: held, played: lying }))
    },
    strikes: (state, seat, { stacks }) =>
      strike(state, seat, chanceOf('plagued', stacks), (card) => !isBurnt(card) && !isInfected(card), (card, seed) => [infect(card), seed]),
    takes: ({ marks }) => marks?.infected ?? 0,
    heals: (card) => mark(card, { infected: undefined }),
  },
  /* Cursed */ hexed: {
    odds: [0.2, 0.35, 0.48, 0.6, 0.6],
    // A Ritual may want something else of the hand it has become.
    strikes: (state, seat, { stacks }) => settle(strike(state, seat, chanceOf('hexed', stacks), () => true, curse), seat),
    takes: ({ marks }) => marks?.cursed ?? 0,
    heals(card, lies) {
      if (!card.marks?.cursed) return card
      const free = mark(card, { cursed: undefined })
      return lies ? free : turnBack(free)
    },
  },
}

/** How likely a Burden is to do something to a card each turn. Sanguine leaves nothing to chance. */
export const chanceOf = (id: Theme, stacks: number) => (BURDENS[id].odds ? byStacks(BURDENS[id].odds, stacks) : 1)
export const burdenOf = (burdens: readonly Burden[], id: Theme) => burdens.find((burden) => burden.id === id)

/** First what was there already gets worse, and new trouble comes after. New fires are last, so there is a whole turn to use them. */
const GOING_ON: Theme[] = ['fiery', 'plagued']
const STRIKING: Theme[] = ['plagued', 'corrupted', 'hexed', 'fiery']

/** What Burdens do at the start of someone's turn, in the order of the rules. */
export function strikeAll(state: TarokerState, seat: Seat): TarokerState {
  const { burdens } = state.players[seat]
  for (const id of GOING_ON) state = BURDENS[id].goesOn!(state, seat, burdenOf(burdens, id))
  for (const id of STRIKING) {
    const burden = burdenOf(burdens, id)
    if (burden) state = BURDENS[id].strikes!(state, seat, burden)
  }
  return state
}

/** The card once its player is cured of these Burdens. Whether it `lies` in a hand on the table makes a difference. */
export const healCard = (card: TableCard, cured: readonly Theme[], lies: boolean): TableCard =>
  cured.reduce((now, id) => (now.marks ? BURDENS[id].heals(now, lies) : now), card)
/** What a cure does for all the cards somebody has, wherever they are. */
export function healAll(state: TarokerState, seat: Seat, cured: readonly Theme[]): TarokerState {
  const loose = (card: TableCard) => healCard(card, cured, false)
  const next = withPlayer(state, seat, ({ hand, draw, discards, aside, played }) => ({
    hand: hand.map(loose), draw: draw.map(loose), discards: discards.map(loose), aside: aside.map(loose),
    played: played.map((each) => ({ ...each, cards: each.cards.map((scored) => ({ ...scored, card: healCard(scored.card, cured, true) })) })),
  }))
  // A Ritual may want something else of the hand it is again.
  return settle(next, seat)
}

// ---- Blind

/** A player can see all their cards again. */
export const openEyes = (state: TarokerState, seat: Seat): TarokerState => withPlayer(state, seat, ({ hand }) => ({ hand: hand.map(open) }))

/** So many cards can be blind at once, with one stack to five. */
export const MOST_BLIND = [1, 1, 2, 2, 2]
/**
 * Some of a Blind player's cards cannot be seen until their next turn is over. This happens while cards are drawn, so
 * nobody sees a new card first. Cards they held already `trade` places with each other in the dark.
 */
export function goBlind(state: TarokerState, seat: Seat, which: (card: TableCard) => boolean, trade: boolean): TarokerState {
  const { burdens, handsLeft, hand } = state.players[seat]
  const burden = burdenOf(burdens, 'celestial')
  if (!burden || handsLeft === 0) return state
  const struck = strike(state, seat, chanceOf('celestial', burden.stacks), (card) => !isBlind(card) && which(card), (card, seed) => [mark(card, { blind: 1 }), seed])
  const room = Math.max(0, byStacks(MOST_BLIND, burden.stacks) - hand.filter(isBlind).length)
  const went = struck.players[seat].hand.flatMap((card, i) => (isBlind(card) && !isBlind(hand[i]) ? [i] : []))
  if (went.length === 0) return struck
  let { seed } = struck
  let places = went
  if (went.length > room) [places, seed] = shuffle(went, seed)
  places = places.slice(0, room).sort((a, b) => a - b)
  const now = struck.players[seat].hand.map((card, i) => (went.includes(i) && !places.includes(i) ? hand[i] : card))
  let there = places.map((i) => now[i])
  if (trade) [there, seed] = shuffle(there, seed)
  // They are numbered as they lie there, and no number comes back later in the game.
  const first = Math.max(state.log.length * 100, ...hand.map(({ marks }) => (marks?.blind ?? 0) + 1))
  return withPlayer({ ...struck, seed }, seat, () => ({
    hand: now.map((card, i) => (places.includes(i) ? mark(there[places.indexOf(i)], { blind: first + places.indexOf(i) }) : card)),
  }))
}
