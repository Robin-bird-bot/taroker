/** Shared by the tests. Nothing in the game uses this. */
import { cardId, everyPlayingCard, type Rank, type Suit } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { clean, isBlind, keyOf, mark, nameOf, type Marks, type TableCard } from './cards'
import { CONSTELLATION_IDS, type ConstellationId } from './constellations'
import type { HandId } from './hands'
import { choosers } from './altar'
import { newSkies } from './skies'
import { createGame, playAction, taroker, type TarokerAction } from './rules'
import { handsFrom } from './scoring'
import { cardsOf as dealtCards, ritualsOf as dealtRituals, tarotsOf as dealtTarots, type OwnDeck } from './decks'
import { RITUAL_IDS, partsOf } from './rituals'
import {
  BURDEN_LEVELS, LIMITS, ordinaryTarots, ritualsIn, SETS, SKY_LEVELS, SKY_WAYS, STANDARD, TAROT_POINTS, TIERS, TIMES, type GameSettings,
} from './settings'
import { isCopy, ritualOf, TAROT_IDS, tarotOf, withPlayer, type Attached, type Burden, type HeldTarot, type RitualId, type TarokerState } from './state'
import { THEMED_IDS, themeOf, type Theme } from './themes'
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
/**
 * A new game where every round has the same Constellation, quiet unless you name another. Everyone is still at the altar.
 * It is round 3, so three Rituals can be in play.
 */
export function altarStart(seats = 3, seed = 5, sky: ConstellationId = QUIET): TarokerState {
  const state = withThemes(createGame(['You', 'Ash', 'Vesper', 'Rook'].slice(0, seats), seed, STANDARD, [sky]))
  return { ...state, round: 3, skies: newSkies(Array(40).fill(sky)) }
}
/** Everyone chooses these themes, or none. */
export const withThemes = (state: TarokerState, ...themes: Theme[]): TarokerState =>
  state.players.reduce((next, _, seat) => act(next, { type: 'themes', seat, themes }), state)
/** The same, with nobody playing any Rituals. */
export const start = (seats = 3, seed = 5, sky: ConstellationId = QUIET): TarokerState => throughAltar(altarStart(seats, seed, sky))
/** Everyone who is still at the altar begins with what is on it. */
export function throughAltar(state: TarokerState): TarokerState {
  for (const seat of choosers(state)) state = act(state, { type: 'begin', seat })
  return state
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

const isThemed = (held: HeldTarot) => themeOf(tarotOf(held)) !== null
/** The ordinary Tarots of this game, and whichever themed ones are among these. */
const wholeDeck = ({ settings }: TarokerState, those: HeldTarot[]) => [...ordinaryTarots(settings), ...those.filter((held) => isThemed(held) && !isCopy(held))]
/** Gives a player these cards and Tarots to hold. Their other cards go on top of their draw pile. */
export function hold(state: TarokerState, seat: Seat, text: string, tarots: HeldTarot[] = []): TarokerState {
  const wanted = cards(text)
  const keys = wanted.map(keyOf)
  const lying = state.players.flatMap(({ played }) => played.flatMap((hand) => hand.tarots.flatMap(({ by, held }) => (by === seat ? [held] : []))))
  return withPlayer(state, seat, (player) => ({
    hand: wanted,
    draw: [...player.hand, ...player.draw].filter((card) => !keys.includes(keyOf(card))),
    tarots,
    tarotDeck: wholeDeck(state, [...player.tarotDeck, ...player.tarots]).filter((id) => !tarots.includes(id) && !lying.includes(id) && !player.usedTarots.includes(id)),
  }))
}
/** Gives a player these Rituals to hold, with `next` on top of their Ritual deck. What they have in play stays. */
export const holdRituals = (state: TarokerState, seat: Seat, rituals: RitualId[], next: RitualId[] = []): TarokerState =>
  withPlayer(state, seat, ({ active, usedRituals, choosing }) => {
    const wanted = [...rituals, ...next]
    const used = usedRituals.filter((id) => !wanted.includes(id))
    return { choosing: choosing && { ...choosing, before: { active, rituals: rituals.length } }, rituals, ritualDeck: [...next, ...RITUAL_IDS.filter((id) => ![...wanted, ...used, ...active.flatMap(partsOf)].includes(id))], usedRituals: used }
  })
/** Player 0 goes first at the altar, holding these Rituals and, if you name them, these cards. */
export function altarWith(rituals: RitualId[], { seats = 3, hand, tarots, sky }: { seats?: number; hand?: string; tarots?: HeldTarot[]; sky?: ConstellationId } = {}): TarokerState {
  const state = holdRituals({ ...altarStart(seats, 5, sky), dealer: 0, turn: 0 }, 0, rituals)
  return hand === undefined && tarots === undefined ? state : hold(state, 0, hand ?? '', tarots)
}
/** What to put on the altar: a Ritual, or one with what it is played with. */
export type Laid = RitualId | [RitualId, RitualId]
/** Someone puts these on their altar, and has not begun yet. */
export function lay(state: TarokerState, seat: Seat, ...laid: Laid[]): TarokerState {
  for (const each of laid) {
    const [ritual, partner] = typeof each === 'number' ? [each] : each
    state = act(state, { type: 'place', seat, ritual, ...(partner !== undefined && { partner }) })
  }
  return state
}
/** The first player plays these, and everyone else nothing. Then they start to work, until something is asked. */
export const playRituals = (state: TarokerState, ...laid: Laid[]): TarokerState => throughAltar(lay(state, state.turn, ...laid))
/** Answers what is being asked. */
export const choose = (state: TarokerState, ...picks: string[]): TarokerState => act(state, { type: 'choose', seat: state.pending!.seat, picks })
/** Player 0 has played these Rituals, and it is their first turn. Asks are left open. */
export const withRituals = (laid: Laid[], options: Parameters<typeof altarWith>[1] = {}): TarokerState => playRituals(altarWith(laid.flat(), options), ...laid)

/** Plays exactly these cards, whatever was in the player's hand. */
export const playNow = (state: TarokerState, text: string, as?: HandId, tarots: HeldTarot[] = [], faceDown = false): TarokerState =>
  act(hold(state, state.turn, text, tarots), playAction(state.turn, cards(text), as, tarots, faceDown))
/** Everyone else plays their first card until it is player 0's turn, or something is asked. */
export function backToMe(state: TarokerState): TarokerState {
  while (state.phase === 'playing' && state.turn !== 0 && !state.pending) state = act(state, playAction(state.turn, state.players[state.turn].hand.slice(0, 1)))
  return state
}
/** The round ends here, with player 0 as the winner, and they are the first at the altar again. */
export const newRound = (state: TarokerState): TarokerState =>
  act({ ...state, phase: 'roundEnd', winners: [0], dealer: state.players.length - 1, pending: null, todo: [] }, { type: 'nextRound' })

/** Puts these on top of a player's draw pile. */
export const stack = (state: TarokerState, seat: Seat, text: string): TarokerState => {
  const top = cards(text)
  const keys = top.map(keyOf)
  return withPlayer(state, seat, ({ draw }) => ({ draw: [...top, ...draw.filter((card) => !keys.includes(keyOf(card)))] }))
}
/** Puts a hand on the table for a player, as if they had played it, with these Tarots of theirs on it. */
export function table(state: TarokerState, seat: Seat, text: string, tarots: HeldTarot[] = []): TarokerState {
  const wanted = cards(text)
  const keys = wanted.map(keyOf)
  const made = handsFrom(wanted, state.constellation)[0]
  const attached = tarots.map((held): Attached => ({ tarot: tarotOf(held), held, by: seat, cards: [], at: state.log.length }))
  return withPlayer(state, seat, (player) => ({
    hand: player.hand.filter((card) => !keys.includes(keyOf(card))),
    draw: player.draw.filter((card) => !keys.includes(keyOf(card))),
    handsLeft: player.handsLeft - 1,
    played: [...player.played, { id: state.log.length * 100 + player.played.length, hand: made.hand, cards: made.cards, tarots: attached, size: wanted.length }],
    tarots: player.tarots.filter((id) => !tarots.includes(id)),
    tarotDeck: player.tarotDeck.filter((id) => !tarots.includes(id)),
  }))
}

/** A game where it is player 0's first turn, and nobody has anything but cards. */
export const myTurn = (seats = 3): TarokerState => ({ ...start(seats), turn: 0, dealer: 0 })
/** Player 0 plays this Tarot, whatever Tarots they held: by itself, or on a hand. */
export function useTarot(state: TarokerState, tarot: HeldTarot, seat?: Seat, hand = 0): TarokerState {
  const held = state.players[0].tarots.includes(tarot) ? state : hold(state, 0, '', [tarot])
  const ready = held === state ? state : withPlayer(held, 0, () => ({ hand: state.players[0].hand, draw: state.players[0].draw }))
  return act(ready, { type: 'tarot', seat: 0, tarot, ...(seat !== undefined && { on: { seat, hand } }) })
}
/** The names of some cards, or of everything someone holds. */
export const named = (list: TableCard[]) => list.map(keyOf).join(' ')

/** Gives a player these Burdens, instead of the ones they have. */
export const burden = (state: TarokerState, seat: Seat, ...burdens: Burden[]): TarokerState => withPlayer(state, seat, () => ({ burdens }))
/** The same cards, with something done to those that are named, such as { '9c': { infected: 2 } }. */
export const marked = (text: string, marks: Record<string, Marks>): TableCard[] => {
  const words = text.split(' ').filter(Boolean)
  return cards(text).map((card, i) => mark(card, marks[words[i]] ?? {}))
}
/** Gives a player exactly these cards to hold, with what is on them. Their other cards stay where they are. */
export const give = (state: TarokerState, seat: Seat, hand: TableCard[]): TarokerState => {
  const keys = hand.map(nameOf)
  return withPlayer(state, seat, (player) => ({ hand, draw: [...player.hand.map(clean), ...player.draw].filter((card) => !keys.includes(nameOf(card))) }))
}

/** Each hand's total for one player. */
export const totals = (state: TarokerState, seat: Seat) => tableHands(state.players[seat], state).map(({ total }) => total)

const DECK = new Set(everyPlayingCard().map(keyOf))
/** Every one of them, each once. */
const isAll = <T>(list: T[], all: Set<T>) => list.length === all.size && new Set(list).size === all.size && list.every((each) => all.has(each))
/** How many themed Tarots there are in the whole game. It never changes. */
export const themedCount = (state: TarokerState) =>
  state.players.flatMap(({ tarots, tarotDeck, usedTarots, played }) => [...tarots, ...tarotDeck, ...usedTarots, ...played.flatMap((hand) => hand.tarots.map(({ held }) => held))]).filter((held) => isThemed(held) && !isCopy(held)).length
/** A name without the number of its copy. */
const plain = (name: string) => name.replace(/#\d+/, '')
const sameList = (a: string[], b: string[]) => a.toSorted().join() === b.toSorted().join()
/** Says what is wrong if a card, a Tarot, a Ritual or a Constellation has been lost or copied. */
export function missing(state: TarokerState): string | null {
  const allTarots = new Set<string>(ordinaryTarots(state.settings))
  const allRituals = new Set(ritualsIn(state.settings))
  const cardsOf = state.players.map((): string[] => [])
  const tarotsOf = state.players.map(({ tarots, tarotDeck, usedTarots }): string[] => [...tarots.filter((id) => !isCopy(id)), ...tarotDeck, ...usedTarots])
  const own = (list: TableCard[], holder: Seat) => {
    for (const { from = holder, ...card } of list) if (card.extra === undefined) cardsOf[from].push(card.veil === undefined ? nameOf(card) : state.veiled[card.veil])
  }
  const everywhere = state.players.flatMap((player) => [...player.hand, ...player.discards, ...player.played.flatMap((hand) => hand.cards.map(({ card }) => card))])
  state.players.forEach((player, seat) => {
    own([...player.hand, ...player.draw, ...player.discards, ...player.away, ...player.aside, ...player.played.flatMap((hand) => hand.cards.map(({ card }) => card))], seat)
    if (new Set(player.hand.map(keyOf)).size !== player.hand.length) return
    for (const { held, by, cards: burning } of player.played.flatMap((hand) => hand.tarots)) {
      if (!isCopy(held)) tarotsOf[by].push(held)
      own(burning, by)
    }
  })
  // Only Celestial Moon shines on cards that are still to come.
  const isMarked = ({ marks = {} }: TableCard) => Object.keys(marks).some((mark) => mark !== 'shone')
  if (state.players.some(({ draw }) => draw.some(isMarked))) return 'a card in a draw pile still has marks'
  if (state.players.some(({ draw, discards }) => [...draw, ...discards].some(({ veil, stand }) => veil !== undefined || stand))) return 'a card in a pile is still face down'
  if (state.phase !== 'playing' && state.players.some(({ aside }) => aside.length > 0)) return 'a hand is still set aside'
  if (state.players.some(({ discards, away, played }) => [...discards, ...away, ...played.flatMap((hand) => hand.cards.map(({ card }) => card))].some(isBlind))) return 'a card outside a hand is blind'
  if (everywhere.some((card) => card.from !== undefined && !state.players[card.from])) return 'a card has no owner'
  for (const [seat, list] of cardsOf.entries()) {
    const { deck } = state.players[seat]
    if (!isAll(list, deck ? new Set(list) : DECK)) return `player ${seat} has ${list.length} cards`
    if (deck && !sameList(list.map(plain), dealtCards(deck).map(nameOf))) return `player ${seat} does not have the cards of their deck`
  }
  for (const [seat, list] of tarotsOf.entries()) {
    // There is no deck before the themes have been chosen.
    if (state.phase === 'themes' && list.length === 0) continue
    const { deck } = state.players[seat]
    const ordinary = list.filter((held) => !isThemed(held as HeldTarot))
    if (deck ? !sameList(ordinary.map(plain), dealtTarots(deck).filter((id) => !isThemed(id))) : !isAll(ordinary, allTarots)) return `player ${seat} has ${list.length} Tarots`
    if (new Set(list).size !== list.length) return `player ${seat} has a Tarot twice`
  }
  for (const [seat, player] of state.players.entries()) {
    const list = [...player.rituals, ...player.ritualDeck, ...player.usedRituals, ...player.active.flatMap(partsOf)]
    if (player.deck ? new Set(list).size !== list.length || !sameList(list.map((id) => `${ritualOf(id)}`), dealtRituals(player.deck).map(String)) : !isAll(list, allRituals)) return `player ${seat} has ${list.length} Rituals`
    if (new Set(player.tarots).size !== player.tarots.length) return 'two Tarots in a hand share a name'
    if (new Set(player.hand.map(keyOf)).size !== player.hand.length) return 'two cards in a hand share a name'
    // Whoever wins a tiebreak has one more.
    const wonTiebreak = state.tiebreak > 0 && state.champions.includes(seat)
    if (player.constellations.length !== player.wins + (wonTiebreak ? 1 : 0) || !player.constellations.every((id) => CONSTELLATION_IDS.includes(id))) return 'the Constellations kept do not match the wins'
  }
  return null
}

/** Any settings a game can have, always the same ones for a seed. `at` says whether every number is the lowest, the highest or anything. */
export function anySettings(first: number, at: 'least' | 'most' | 'any' = 'any'): GameSettings {
  let seed = first
  const below = (max: number) => {
    let n: number
    ;[n, seed] = randomBelow(max, seed)
    return at === 'least' ? 0 : at === 'most' ? max - 1 : n
  }
  const oneOf = <T>(list: readonly T[]) => list[below(list.length)]
  const between = ([least, most]: readonly [number, number]) => least + below(most - least + 1)
  const chance = (percent: number) => {
    let n: number
    ;[n, seed] = randomBelow(100, seed)
    return n < percent
  }
  const tarots: GameSettings['tarots'] = {}
  for (let points = below(TAROT_POINTS + 1), i = 0; points > 0 && i < 40; i++) {
    const id = TAROT_IDS[(i * 7 + first) % TAROT_IDS.length]
    const change = Math.min(points, SETS) * (chance(50) ? 1 : -1)
    if (tarots[id]) continue
    tarots[id] = change
    points -= Math.abs(change)
  }
  const kinds = TIERS.filter(() => chance(70))
  return {
    wins: between(LIMITS.wins), lastRound: at === 'any' && chance(50) ? between(LIMITS.lastRound) : 0, hands: between(LIMITS.hands), discards: between(LIMITS.discards),
    handSize: between(LIMITS.handSize), timer: oneOf(TIMES), burdens: oneOf(BURDEN_LEVELS), tarots,
    rituals: at !== 'any' || chance(80), ritualsOff: at === 'any' ? RITUAL_IDS.filter(() => chance(below(3) * 30)) : [], picks: between(LIMITS.picks), picksAfterLoss: between(LIMITS.picksAfterLoss),
    places: oneOf(['one-by-one', 'open'] as const), locked: between(LIMITS.locked),
    sky: { way: oneOf(SKY_WAYS), level: oneOf(SKY_LEVELS), kinds: at === 'any' && kinds.length > 0 ? kinds : TIERS, own: at === 'any' && chance(25) ? TIERS.map(() => below(101)) : null },
  }
}

/** Plays until the round is over, however long that takes within reason. */
export function wholeRound(state: TarokerState, choose: (state: TarokerState, seat: Seat) => TarokerAction, after: (state: TarokerState) => TarokerState = (now) => now): TarokerState {
  for (let step = 0; step < 1500; step++) {
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined) return state
    state = after(act(state, choose(state, seat)))
  }
  throw new Error('The round did not end')
}

/** A deck somebody could have put together, always the same one for a seed. */
export function anyDeck(first: number): OwnDeck {
  let seed = first
  const below = (count: number) => {
    let number: number
    ;[number, seed] = randomBelow(count, seed)
    return number
  }
  const some = <Id extends string | number>(from: readonly Id[], count: number, most: number) => {
    const picked = {} as Record<Id, number>
    for (let left = count; left > 0; ) {
      const id = from[below(from.length)]
      if ((picked[id] ?? 0) >= most) continue
      picked[id] = (picked[id] ?? 0) + 1
      left--
    }
    return picked
  }
  const most = 1 + below(4)
  const themed = below(15)
  const regular = Math.min(22 * most, Math.max(21 - themed, themed * 2, below(43 - themed)))
  return {
    tarots: { ...some(TAROT_IDS, regular, most), ...some(THEMED_IDS, themed, most) },
    rituals: some(RITUAL_IDS, 30 + below(40), most),
    cards: some([...everyPlayingCard().slice(0, 52).map(cardId), 'joker'], 40 + below(Math.min(21, 53 * most - 39)), most),
  }
}
