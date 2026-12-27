import { everyPlayingCard } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { drawTo, takeCards } from '../../engine/piles'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import { firstAble, leftOf, type Seat } from '../../engine/turns'
import { handOver, keyOf, type TableCard } from './cards'
import { constellation, CONSTELLATION_IDS, type ConstellationId } from './constellations'
import type { HandId } from './hands'
import { handsFrom } from './scoring'
import {
  FIRST_TAROTS,
  TAROT_IDS,
  TAROTS_PER_ROUND,
  withPlayer,
  type Attached,
  type LogEntry,
  type Player,
  type TarokerState,
  type TarotId,
} from './state'
import { TAROTS, type Answer } from './tarots'
import { noTarotsNow, roundLimits, roundScore, stillTied, tableHands, tarotRefusal, viewFor, type Aim, type TarokerView } from './view'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4

export type TarokerAction =
  /**
   * `as` is the hand to make of them, when Jokers allow more than one. Left out, it is the best.
   * `tarots` are played as part of the hand and work in the order given.
   */
  | { type: 'play'; seat: Seat; cards: string[]; as?: HandId; tarots?: TarotId[] }
  | { type: 'discard'; seat: Seat; cards: string[] }
  /** A Tarot played by itself, on a hand already on the table, or at a player. */
  | ({ type: 'tarot'; seat: Seat; tarot: TarotId } & Aim)
  /** The answer to what a Tarot asked. */
  | ({ type: 'choose'; seat: Seat } & Answer)
  | { type: 'nextRound' }
type Move<Type> = Extract<TarokerAction, { type: Type }>

/** `order` sets which Constellations come up first, for trying things out. Left out, the deck is shuffled. */
export function createGame(names: string[], seed: Seed, order: ConstellationId[] = []): TarokerState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw new Error('Taroker needs 2 to 4 players')
  let dealer: Seat
  ;[dealer, seed] = randomBelow(names.length, seed)
  const players = names.map((name): Player => {
    let tarots: TarotId[]
    ;[tarots, seed] = shuffle(TAROT_IDS, seed)
    return {
      name,
      wins: 0,
      constellations: [],
      hand: [],
      draw: everyPlayingCard(),
      discards: [],
      played: [],
      handsLeft: 0,
      discardsLeft: 0,
      extraDraws: 0,
      tarots: tarots.slice(0, FIRST_TAROTS),
      tarotDeck: tarots.slice(FIRST_TAROTS),
      usedTarots: [],
    }
  })
  const [deck, next] = shuffle(CONSTELLATION_IDS, seed)
  const constellationDeck = [...order, ...deck.filter((id) => !order.includes(id))]
  return deal({
    seed: next,
    players,
    dealer,
    round: 1,
    tiebreak: 0,
    inRound: names.map((_, seat) => seat),
    phase: 'playing',
    turn: dealer,
    pending: null,
    constellation: constellationDeck[0],
    constellationDeck,
    winners: [],
    champion: null,
    log: [],
  })
}

/** Sends every card and every used Tarot back to the deck it came from. The Fool's Jokers go away. */
function gather(state: TarokerState): TarokerState {
  const draws: TableCard[][] = state.players.map(({ draw }) => draw)
  const decks = state.players.map(({ tarotDeck, usedTarots }) => [...tarotDeck, ...usedTarots])
  const home = (cards: TableCard[], holder: Seat) => {
    for (const card of cards) {
      const owner = card.from ?? holder
      if (card.extra === undefined) draws[owner] = [...draws[owner], handOver(card, holder, owner)]
    }
  }
  state.players.forEach((player, seat) => {
    home([...player.hand, ...player.discards, ...player.played.flatMap(({ cards }) => cards.map(({ card }) => card))], seat)
    for (const { tarot, by, cards } of player.played.flatMap(({ tarots }) => tarots)) {
      decks[by].push(tarot)
      home(cards, by)
    }
  })
  const players = state.players.map((player, seat) => ({
    ...player,
    hand: [],
    draw: draws[seat],
    discards: [],
    played: [],
    handsLeft: 0,
    discardsLeft: 0,
    extraDraws: 0,
    tarotDeck: decks[seat],
    usedTarots: [],
  }))
  return { ...state, players }
}

/** Takes the top Constellation. If the deck has run out, those nobody has won are shuffled again. */
function reveal(state: TarokerState): TarokerState {
  let { seed, constellationDeck: deck } = state
  if (deck.length === 0) {
    const won = state.players.flatMap((player) => player.constellations)
    const free = CONSTELLATION_IDS.filter((id) => !won.includes(id))
    ;[deck, seed] = shuffle(free.length > 0 ? free : CONSTELLATION_IDS, seed)
  }
  return { ...state, seed, constellation: deck[0], constellationDeck: deck.slice(1) }
}

const drawTarots = (state: TarokerState, seat: Seat, count: number) =>
  withPlayer(state, seat, ({ tarots, tarotDeck }) => ({ tarots: [...tarots, ...tarotDeck.slice(0, count)], tarotDeck: tarotDeck.slice(count) }))

/** Reveals a Constellation, then everyone in the round shuffles all their cards and draws a fresh hand. The dealer goes first. */
function deal(before: TarokerState): TarokerState {
  let state = reveal(gather(before))
  const isFirst = state.log.length === 0
  const { handSize, handsPerRound, discardsPerRound } = roundLimits(state)
  const { extraTarots = 0 } = constellation(state.constellation)
  state.players.forEach((_, seat) => {
    if (!isFirst) {
      const [tarotDeck, seed] = shuffle(state.players[seat].tarotDeck, state.seed)
      state = drawTarots(withPlayer({ ...state, seed }, seat, () => ({ tarotDeck })), seat, TAROTS_PER_ROUND)
    }
    if (!state.inRound.includes(seat)) return
    state = drawTarots(state, seat, extraTarots)
    const [shuffled, seed] = shuffle(state.players[seat].draw, state.seed)
    const { hand, pile } = drawTo(handSize, [], shuffled)
    state = withPlayer({ ...state, seed }, seat, () => ({ hand, draw: pile, handsLeft: handsPerRound, discardsLeft: discardsPerRound }))
  })
  const turn = firstAble(state.dealer, state.players.length, (seat) => state.inRound.includes(seat))!
  return note({ ...state, turn, phase: 'playing', pending: null, winners: [] }, { type: 'round', round: state.round, constellation: state.constellation })
}

const note = (state: TarokerState, entry: LogEntry): TarokerState => ({ ...state, log: [...state.log, entry] })

/** Puts a Tarot on a hand. Strength throws off everything that was there. */
function attach(state: TarokerState, on: { seat: Seat; hand: number }, added: Attached): TarokerState {
  const old = state.players[on.seat].played[on.hand].tarots
  const clears = TAROTS[added.tarot].clears
  const tarots = clears ? [added] : [...old, added]
  let next = withPlayer(state, on.seat, ({ played }) => ({ played: played.map((hand, i) => (i === on.hand ? { ...hand, tarots } : hand)) }))
  if (clears) {
    for (const { tarot, by, cards } of old) {
      next = withPlayer(next, by, (player) => ({ usedTarots: [...player.usedTarots, tarot], discards: [...player.discards, ...cards] }))
    }
  }
  return next
}

const handsOf = (state: TarokerState, seat: Seat) => tableHands(state.players[seat], state.constellation)

function play(state: TarokerState, { seat, cards: keys, as, tarots = [] }: Move<'play'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  if (cards.taken.length === 0) return refused('Pick at least one card.')
  const possible = handsFrom(cards.taken, state.constellation)
  if (possible.length === 0) return refused('That is not a hand.')
  const made = as === undefined ? possible[0] : possible.find(({ hand }) => hand === as)
  if (!made) return refused('Those cards cannot make that hand.')
  if (tarots.length > 0) {
    const never = noTarotsNow(viewFor(state, seat))
    if (never) return refused(never)
    if (new Set(tarots).size !== tarots.length || !tarots.every((id) => player.tarots.includes(id))) return refused('You do not hold that Tarot.')
    if (!tarots.every((id) => TAROTS[id].play === 'on-or-with')) return refused('That Tarot is not played with a hand.')
    if (made.hand !== 'high-card' && tarots.some((id) => TAROTS[id].highCardOnly)) return refused('That only goes on a High Card.')
  }
  const at = state.log.length
  const place = { seat, hand: player.played.length }
  let next = withPlayer(state, seat, ({ played, handsLeft }) => ({
    hand: cards.rest,
    handsLeft: handsLeft - 1,
    played: [...played, { hand: made.hand, cards: made.cards, tarots: [] }],
    tarots: player.tarots.filter((id) => !tarots.includes(id)),
  }))
  for (const tarot of tarots) next = attach(next, place, { tarot, by: seat, cards: [], at })
  return allowed(endTurn(note(next, { type: 'play', round: state.round, seat, hand: handsOf(next, seat)[place.hand] }), seat))
}

function discard(state: TarokerState, { seat, cards: keys }: Move<'discard'>): Outcome<TarokerState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, keys, keyOf)
  if (!cards) return refused('Those cards are not in your hand.')
  // Any single card is a High Card, so only an empty hand leaves nothing to play.
  const isEmpty = player.hand.length === 0
  if (cards.taken.length === 0 && !isEmpty) return refused('Pick at least one card.')
  if (player.discardsLeft === 0 && !isEmpty) return refused('You have no discards left.')
  const cost = player.discardsLeft > 0 ? { discardsLeft: player.discardsLeft - 1 } : { handsLeft: player.handsLeft - 1 }
  const next = withPlayer(state, seat, ({ discards }) => ({ ...cost, hand: cards.rest, discards: [...discards, ...cards.taken] }))
  return allowed(endTurn(note(next, { type: 'discard', round: state.round, seat, cards: cards.taken }), seat))
}

function playTarot(state: TarokerState, { seat, tarot, on, at, cards }: Move<'tarot'>): Outcome<TarokerState> {
  const reason = tarotRefusal(viewFor(state, seat), tarot, { on, at, cards })
  if (reason) return refused(reason)
  const { play: way, use, endsTurn } = TAROTS[tarot]
  const entry = { type: 'tarot' as const, round: state.round, seat, tarot }
  const spent = withPlayer(state, seat, ({ tarots }) => ({ tarots: tarots.filter((id) => id !== tarot) }))

  if (way === 'alone' || way === 'player') {
    const used = withPlayer(spent, seat, ({ usedTarots }) => ({ usedTarots: [...usedTarots, tarot] }))
    const next = note(use!(used, seat, at ?? seat), { ...entry, ...(way === 'player' && { at }) })
    return allowed(endsTurn ? endTurn(next, seat) : next)
  }
  const burned = takeCards(state.players[seat].hand, cards ?? [], keyOf)!
  const ready = withPlayer(spent, seat, () => ({ hand: burned.rest }))
  const next = attach(ready, on!, { tarot, by: seat, cards: burned.taken, at: state.log.length })
  // The World changes other hands too, so this is what the whole round score gained or lost.
  const change = roundScore(handsOf(next, on!.seat)) - roundScore(handsOf(state, on!.seat))
  return allowed(note(next, { ...entry, on: { seat: on!.seat, hand: state.players[on!.seat].played[on!.hand].hand, change } }))
}

function choose(state: TarokerState, { cards, rank }: Move<'choose'>): Outcome<TarokerState> {
  const { pending } = state
  if (!pending) return refused('There is nothing to choose.')
  const result = TAROTS[pending.tarot].answer!(state, pending, { cards, rank })
  if (typeof result === 'string') return refused(result)
  const { state: next, ...what } = result
  return allowed(note({ ...next, pending: null }, { type: 'chose', round: state.round, seat: pending.seat, tarot: pending.tarot, ...what }))
}

/** Draws back up, then passes the turn left to the next player with a hand to play. */
function endTurn(state: TarokerState, seat: Seat): TarokerState {
  const { handSize } = roundLimits(state)
  const next = withPlayer(state, seat, (player) => {
    const { hand, pile } = drawTo(handSize, player.hand, player.draw)
    return { hand, draw: pile }
  })
  const turn = firstAble(leftOf(seat, next.players.length), next.players.length, (other) => next.players[other].handsLeft > 0)
  if (turn === null) return endRound(next)
  return withPlayer({ ...next, turn }, turn, ({ hand, draw, extraDraws }) => ({
    hand: [...hand, ...draw.slice(0, extraDraws)],
    draw: draw.slice(extraDraws),
    extraDraws: 0,
  }))
}

/** Everyone tied for the highest score wins the round and keeps its Constellation. */
function endRound(state: TarokerState): TarokerState {
  const scores = state.players.map((_, seat) => roundScore(handsOf(state, seat)))
  const best = Math.max(...state.inRound.map((seat) => scores[seat]))
  const winners = state.inRound.filter((seat) => scores[seat] === best)
  let ended = note({ ...state, winners }, { type: 'roundEnd', round: state.round, winners })
  if (state.tiebreak === 0) {
    for (const seat of winners) {
      ended = withPlayer(ended, seat, ({ wins, constellations }) => ({ wins: wins + 1, constellations: [...constellations, state.constellation] }))
    }
  }
  const left = stillTied(ended)
  return left.length === 1 ? { ...ended, phase: 'gameOver', champion: left[0] } : { ...ended, phase: 'roundEnd' }
}

function nextRound(state: TarokerState): Outcome<TarokerState> {
  if (state.phase === 'gameOver') return refused('The game is over.')
  if (state.phase !== 'roundEnd') return refused('This round is not finished.')
  const dealer = leftOf(state.dealer, state.players.length)
  const tied = stillTied(state)
  if (tied.length > 1) return allowed(deal({ ...state, dealer, tiebreak: state.tiebreak + 1, inRound: tied }))
  return allowed(deal({ ...state, dealer, round: state.round + 1 }))
}

function applyAction(state: TarokerState, action: TarokerAction): Outcome<TarokerState> {
  if (action.type === 'nextRound') return nextRound(state)
  if (state.phase !== 'playing') return refused('The round is over.')
  if (action.seat !== state.turn) return refused('It is not your turn.')
  if (action.type === 'choose') return choose(state, action)
  if (state.pending) return refused('Finish your choice first.')
  if (action.type === 'play') return play(state, action)
  if (action.type === 'discard') return discard(state, action)
  return playTarot(state, action)
}

export const taroker: GameRules<TarokerState, TarokerAction, TarokerView> = {
  applyAction,
  viewFor,
  waitingFor: (state) => (state.phase === 'playing' ? [state.turn] : []),
}

export const playAction = (seat: Seat, cards: TableCard[], as?: HandId, tarots: TarotId[] = []): TarokerAction => ({
  type: 'play',
  seat,
  cards: cards.map(keyOf),
  ...(as && { as }),
  ...(tarots.length > 0 && { tarots }),
})
export const discardAction = (seat: Seat, cards: TableCard[]): TarokerAction => ({ type: 'discard', seat, cards: cards.map(keyOf) })
