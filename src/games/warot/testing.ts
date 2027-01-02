/** Shared by the tests. Nothing in the game uses this. */
import { WAROT_SPELLS, WAROT_WAR_ITEMS } from '../../data'
import { cardId, everyPlayingCard, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import type { Held, Marks } from './cards'
import type { OwnDeck } from './decks'
import { withGoods } from './goods'
import type { FightEntry } from './log'
import { NO_MANA } from './mana'
import { numbers } from './numbers'
import { newTarot } from './picks'
import { createGame, warot, type WarotAction } from './rules'
import { CARDS_ONLY, STANDARD } from './settings'
import { PERK_IDS, TAROT_IDS, withPlayer, type Goods, type Lane, type Mana, type Perk, type PerkId, type TarotId, type Tome, type WarotState } from './state'

/** "QC" is the Queen of Cups, "10S" the 10 of Swords, "J1" the red Joker and "J2" the black one. */
const SUIT: Record<string, Suit> = { S: 'swords', C: 'cups', W: 'wands', P: 'pentagrams' }
export const card = (name: string): PlayingCard =>
  name === 'J1' || name === 'J2' ? { joker: name === 'J1' ? 1 : 2 } : { rank: name.slice(0, -1) as Rank, suit: SUIT[name.at(-1)!] }
/** "strong 9 10" is a Strong for the 9s and 10s. */
export const perk = (text: string): Perk => {
  const [id, ...ranks] = text.split(' ')
  return { key: text, id: id as PerkId, ranks: ranks as Rank[] }
}

export const act = (state: WarotState, ...actions: WarotAction[]): WarotState =>
  actions.reduce((now, action) => {
    const result = warot.applyAction(now, action)
    if (!result.ok) throw new Error(result.reason)
    return result.state
  }, state)
export const refuse = (state: WarotState, action: WarotAction) => {
  const result = warot.applyAction(state, action)
  return result.ok ? 'allowed' : result.reason
}

/** The same game with gems, spells, War items or whatever else somebody has from round to round. Everything there is is switched on. */
export const having = (state: WarotState, goods: Partial<Goods>, seat: Seat = 0): WarotState => withGoods({ ...state, settings: STANDARD }, seat, goods)
/** The same game with these spells in the slots, by their ids. The key of each is its id, with a number behind it from the second on. */
export function tomes(state: WarotState, ids: string, seat: Seat = 0): WarotState {
  const list = ids.split(' ').map((id, i, all): Tome => ({ key: all.indexOf(id) === i ? id : `${id}-${i}`, id }))
  return withPlayer(having(state, { tomes: list }, seat), seat, { slots: list.map(({ key }) => key) })
}
/** Uses a spell on lanes of the other player. */
export const spell = (tome: string, ...lanes: Lane[]): WarotAction => ({ type: 'cast', seat: 0, tome, ...(lanes.length > 0 && { at: lanes.map((lane) => ({ seat: 1, lane })) }) })
/** The same on one's own lane, with a card of one's own if it needs one. */
export const spellOn = (tome: string, lane: Lane, ...cards: string[]): WarotAction => ({ type: 'cast', seat: 0, tome, at: [{ seat: 0, lane }], ...(cards.length > 0 && { cards }) })

export interface Side {
  lanes?: (string | null)[]
  hand?: string[]
  deck?: string[]
  lost?: string[]
  tarots?: TarotId[]
  /** Perks at work. They sit on a Temperance, which does nothing during a round. */
  perks?: string[]
  mana?: Partial<Mana>
  tower?: Lane
  /** What has happened to the cards in play, by lane. */
  marks?: Marks[]
}
/** A game in the middle of a round, with exactly these cards. Seat 0 to play. Both have had a turn already. */
export function table(you: Side, them: Side, seed = 5): WarotState {
  const base = createGame(['You', 'Ash'], seed, CARDS_ONLY)
  const players = [you, them].map(({ lanes = [], hand = [], deck = ['3C', '4C', '5C', '3C', '4C', '5C', '3C', '4C'], lost = [], tarots = [], perks = [], mana = {}, tower = null, marks = [] }, seat) => {
    let next = 0
    const held = (name: string): Held => ({ key: `${seat}-${next++}`, card: card(name) })
    const count = tarots.includes('world') ? 4 : 3
    return {
      ...base.players[seat],
      lanes: Array.from({ length: count }, (_, lane) => (lanes[lane] ? { ...held(lanes[lane]!), ...(marks[lane] && { marks: marks[lane] }) } : null)),
      hand: hand.map(held),
      deck: deck.map(held),
      lost: lost.map(held),
      tarots: [...tarots.map(newTarot), ...(perks.length > 0 ? [{ id: 'temperance' as const, perks: perks.map(perk) }] : [])],
      mana: { ...NO_MANA, ...mana },
      tower,
      begun: true,
      todo: [],
    }
  })
  return { ...base, players, round: 1, phase: 'playing', turn: 0 }
}

export const attack = (lane: Lane, target: Lane, seat = 0): WarotAction => ({ type: 'attack', seat, lane, target })
export const use = (lane: Lane, ability: string, seat = 0): WarotAction => ({ type: 'useAbility', seat, lane, ability })
/** Answers a perk that asks for a lane or a card in the hand. Null skips it. */
export const choose = (at: Lane | string | null, seat = 0): WarotAction => ({ type: 'choose', seat, at: at === null ? null : typeof at === 'number' ? { lane: at } : { card: at } })
/** Uses the perk of a card in the hand on a lane. */
export const useHand = (card: string, lane: Lane, seat = 0): WarotAction => ({ type: 'useHand', seat, card, lane })
export const playCard = (card: string, lane: Lane, seat = 0): WarotAction => ({ type: 'play', seat, card, lane })
/** What the game asks, as its owner and the other player see it. */
export const asked = (state: WarotState) => (state.pending?.type === 'choice' ? [state.pending.seat, state.pending.what, state.pending.options.map((at) => ('lane' in at ? at.lane : at.card))] : null)
/** Uses a Tarot on a lane or a card. */
export const useTarot = (state: WarotState, tarot: TarotId, at: Lane | string, seat = 0): WarotState =>
  act(state, { type: 'useTarot', seat, tarot }, { type: 'aim', seat, at: typeof at === 'number' ? { lane: at } : { card: at } })
/** Everyone has looked at the cards being shown. */
export const seen = (state: WarotState): WarotState =>
  state.pending?.type === 'look' ? seen(act(state, { type: 'seen', seat: state.pending.seats[0] })) : state
/** Skips ahead to this player's next turn: the other one draws. */
export const pass = (state: WarotState): WarotState => act(state, { type: 'draw', seat: state.turn })

export const names = (cards: { card: PlayingCard }[]) => cards.map((held) => cardId(held.card))
/** The cards in a player's lanes, "-" for an empty one. */
export const lanesOf = (state: WarotState, seat: Seat) => state.players[seat].lanes.map((held) => (held ? cardId(held.card) : '-'))
export const everyCard = (state: WarotState, seat: Seat) => {
  const { deck, hand, lanes, lost } = state.players[seat]
  return [...deck, ...hand, ...lanes.flatMap((held) => held ?? []), ...lost]
}
/** A card's attack and defense, in a lane or in the hand. */
export function pair(state: WarotState, seat: Seat, at: Lane | string): [number, number] | null {
  const player = state.players[seat]
  const held = typeof at === 'number' ? player.lanes[at]! : player.hand.find(({ card }) => cardId(card) === at)!
  const now = numbers(state.players, seat, held, typeof at === 'number' ? at : null)
  return now && [now.attack, now.defense]
}
export const lastFight = (state: WarotState) => state.log.findLast((entry): entry is FightEntry => entry.type === 'fight')!

// ---------- Decks of their own ----------

export const emptyDeck = (): OwnDeck => ({ tarots: {}, perks: {}, spells: {}, items: {}, cards: {} })
/** A deck that somebody could bring: of every kind some more than it needs, and some cards several times. */
export function anyDeck(first: number): OwnDeck {
  let seed = first
  const below = (count: number) => {
    let number: number
    ;[number, seed] = randomBelow(count, seed)
    return number
  }
  const most = 1 + below(4)
  const some = (from: readonly string[], count: number) => {
    const picked: Record<string, number> = {}
    for (let left = Math.min(count, from.length * most); left > 0; ) {
      const id = from[below(from.length)]
      if ((picked[id] ?? 0) >= most) continue
      picked[id] = (picked[id] ?? 0) + 1
      left--
    }
    return picked
  }
  return {
    tarots: some(TAROT_IDS, 11 + below(12)), perks: some(PERK_IDS, 30 + below(40)),
    spells: some(WAROT_SPELLS.map(({ id }) => id), 12 + below(15)), items: some(WAROT_WAR_ITEMS.map(({ id }) => id), 12 + below(15)),
    cards: some([...everyPlayingCard().slice(0, 52).map(cardId), 'joker'], 30),
  }
}
