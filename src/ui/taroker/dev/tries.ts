import { isJoker } from '../../../engine/cards'
import { BURDENS, burdenOf, goBlind, healAll, strikeAll } from '../../../games/taroker/burdens'
import { owe, receive } from '../../../games/taroker/burdens/stacks'
import { keyOf, type TableCard } from '../../../games/taroker/cards'
import type { ConstellationId } from '../../../games/taroker/constellations'
import { partsOf, RITUALS } from '../../../games/taroker/rituals'
import { taroker, type TarokerAction } from '../../../games/taroker/rules'
import { handsFrom } from '../../../games/taroker/scoring'
import { ALTAR_PLACES } from '../../../games/taroker/settings'
import { NEW_TURN, noteRitual, tarotOf, withPlayer, type Active, type HeldTarot, type RitualId, type TarokerState, type TarotId } from '../../../games/taroker/state'
import { TAROTS } from '../../../games/taroker/tarots'
import { goOn, soon, type Task } from '../../../games/taroker/tasks'
import { tarotDeckFor, THEMED_IDS, themeOf, THEMES, type Theme } from '../../../games/taroker/themes'
import { YOU } from '../store'

/*
 * For the Test panel: puts a game into a certain position, so that something can be seen without waiting for it.
 * Everything after that still goes through the rules.
 */

const act = (state: TarokerState, action: TarokerAction): TarokerState => {
  const result = taroker.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

/** Nobody is at the altar or has anything to answer, so turns can be played. */
const inPlay = (state: TarokerState): TarokerState => ({
  ...state, phase: 'playing', pending: null, todo: [],
  players: state.players.map((player) => ({ ...player, choosing: null })),
})

/** Takes a Tarot out of a player's deck and into their hand. One that lies on a hand stays there. A themed one that is not in their deck joins it. */
export function giveTarot(state: TarokerState, id: TarotId, seat = YOU): TarokerState {
  const { tarots, tarotDeck, usedTarots } = state.players[seat]
  const isSame = (held: HeldTarot) => tarotOf(held) === id
  if (tarots.some(isSame)) return state
  const inUse = state.players.flatMap((player) => player.played).flatMap((hand) => hand.tarots).some(({ by, held }) => by === seat && isSame(held))
  const card = [...tarotDeck, ...usedTarots].find(isSame) ?? (themeOf(id) && !inUse ? id : null)
  if (!card) return state
  const others = (list: HeldTarot[]) => list.filter((other) => other !== card)
  return withPlayer(state, seat, () => ({ tarots: [...tarots, card], tarotDeck: others(tarotDeck), usedTarots: others(usedTarots) }))
}
/** Gives players a new Tarot deck with these themes in it. What they hold, have used or played stays theirs. */
export function withThemes(state: TarokerState, seats: number[], themes: Theme[]): TarokerState {
  for (const seat of seats) {
    const [deck, seed] = tarotDeckFor(themes, state.seed, state.settings)
    const { tarots, usedTarots } = state.players[seat]
    const lying = state.players.flatMap(({ played }) => played.flatMap((hand) => hand.tarots)).flatMap(({ by, held }) => (by === seat ? [held] : []))
    const taken = new Set([...tarots, ...usedTarots, ...lying])
    state = withPlayer({ ...state, seed }, seat, () => ({ themes, tarotDeck: deck.filter((held) => !taken.has(held)) }))
  }
  return state
}

const EXAMPLE = { tome: 84, potion: 85, relic: 68 }
/** What a Ritual looks like in play. Those that need another one get an example. */
const examples: Partial<Record<RitualId, Active>> = {
  48: { id: 48, with: { id: EXAMPLE.tome } },
  49: { id: 49, with: { id: EXAMPLE.potion } },
  71: { id: EXAMPLE.relic, wrapped: true },
  72: { id: EXAMPLE.relic },
  73: { id: EXAMPLE.relic },
}
const PURITY = 245
/** The Rituals about Burdens have nothing to do without one: something to cure, or a Tarot that gives one. */
export function readyFor(state: TarokerState, id: RitualId, seat = YOU): TarokerState {
  const { blocks, mends, burdensEnded } = RITUALS[id]
  if (mends) return giveTarot(state, 'fiery-justice', seat)
  const needed: Theme[] = blocks ? [blocks] : id === PURITY ? ['fiery', 'plagued', 'hexed'] : burdensEnded ? ['hexed'] : []
  const had = state.players[seat].burdens
  if (needed.length === 0 || (id === PURITY ? had.length > 0 : burdenOf(had, needed[0]))) return state
  return withPlayer(state, seat, () => ({ burdens: [...had, ...needed.map((theme) => ({ id: theme, stacks: burdensEnded ? 1 : 2, ...(theme === 'corrupted' && { suit: 'cups' as const }) }))] }))
}
/** Puts a Ritual into play for a player, right in the middle of the round, and lets it start to work. The oldest one makes room. */
export function giveRitual(state: TarokerState, id: RitualId, seat = YOU): TarokerState {
  const active = examples[id] ?? { id }
  const parts = partsOf(active)
  const old = state.players[seat].active
  const others = old.filter((each) => !partsOf(each).some((part) => parts.includes(part))).slice(1 - ALTAR_PLACES)
  const gone = old.filter((each) => !others.includes(each)).flatMap(partsOf)
  let next = withPlayer({ ...inPlay(readyFor(state, id, seat)), turn: YOU }, seat, (player) => {
    const without = (list: RitualId[]) => list.filter((other) => !parts.includes(other))
    return { rituals: without(player.rituals), ritualDeck: without(player.ritualDeck), usedRituals: without([...player.usedRituals, ...gone]), active: others }
  })
  // Tome of Morphing needs somebody else's Potion to copy.
  if (RITUALS[id].isIdle?.(next, seat)) next = giveRitual(next, EXAMPLE.potion, 1)
  next = noteRitual(withPlayer(next, seat, () => ({ active: [...others, active] })), seat, active.id, 'placed', {
    ...(active.with && { with: active.with.id }),
    ...(active.wrapped && { wrapped: true }),
    ...(RITUALS[id].finds && { via: id }),
  })
  return goOn(soon(next, ...parts.filter((part) => part !== 71).map((ritual): Task => ({ do: 'enter', seat, ritual, isAgain: false }))))
}
/** Every Ritual in play goes to its player's used ones. */
export const clearRituals = (state: TarokerState): TarokerState =>
  state.players.reduce<TarokerState>((next, _, seat) => withPlayer(next, seat, ({ active, usedRituals }) => ({ active: [], usedRituals: [...usedRituals, ...active.flatMap(partsOf)] })), { ...state, pending: null, todo: [] })
/** Starts another round, with 5 Rituals to choose from. */
export function openAltar(state: TarokerState): TarokerState {
  const before = { ...state, tiebreak: 0, dealer: (YOU + state.players.length - 1) % state.players.length }
  return nextUnder(before)
}

/** Ends this round without a winner and starts the next one, under this Constellation if one is given. */
export function nextUnder(state: TarokerState, sky?: ConstellationId): TarokerState {
  const skies = sky ? { ...state.skies, next: [sky] } : state.skies
  // With the game decided there is no next round, so everyone starts again.
  const players = state.phase !== 'gameOver' ? state.players : state.players.map((player) => ({ ...player, wins: 0, constellations: [] }))
  return act({ ...state, players, champions: [], phase: 'roundEnd', winners: [], pending: null, todo: [], skies }, { type: 'nextRound' })
}

/** Starts this round of the game. Which Constellation it gets is up to chance, with the odds of that round. */
export const atRound = (state: TarokerState, round: number): TarokerState => nextUnder({ ...state, round: round - 1, tiebreak: 0 })

/** Your best pair, or a card, goes on the table, unless you already have a hand there. */
export const withYourHand = (state: TarokerState): TarokerState => withHand(state, YOU)
function withHand(state: TarokerState, seat: number, hands = 1): TarokerState {
  if (state.players[seat].played.length >= hands) return state
  const { hand, draw } = state.players[seat]
  const isSame = (card: TableCard) => (other: TableCard) => other !== card && 'rank' in card && 'rank' in other && other.rank === card.rank
  const first = hand.find((card) => hand.some(isSame(card))) ?? hand.find((card) => draw.some(isSame(card)))
  const best = handsFrom(first ? [first, [...hand, ...draw].find(isSame(first))!] : hand.slice(0, 1), state.constellation)[0]
  if (!best) return state
  const used = best.cards.map(({ card }) => keyOf(card))
  return withPlayer(state, seat, (player) => ({
    hand: player.hand.filter((card) => !used.includes(keyOf(card))),
    draw: player.draw.filter((card) => !used.includes(keyOf(card))),
    played: [...player.played, { id: state.log.length * 100 + seat * 10 + player.played.length, hand: best.hand, cards: best.cards, tarots: [], size: best.cards.length }],
    handsLeft: player.handsLeft - 1,
  }))
}

/** One of your Jokers lies in your first hand, together with a card that was there. */
function withJoker(state: TarokerState): TarokerState {
  const { played: [first, ...others], hand, draw } = state.players[YOU]
  const joker = [...hand, ...draw].find(isJoker)
  const card = first?.cards.find((each) => !isJoker(each.card))?.card
  if (!joker || !card || first.cards.some((each) => isJoker(each.card))) return state
  const pair = handsFrom([card, joker], state.constellation)[0]
  const back = first.cards.map((each) => each.card).filter((each) => each !== card)
  const without = (cards: typeof hand) => cards.filter((each) => each !== joker)
  return withPlayer(state, YOU, () => ({ hand: [...without(hand), ...back], draw: without(draw), played: [{ ...first, hand: pair.hand, cards: pair.cards, size: 2 }, ...others] }))
}

/** What rivals use against you. */
export const ATTACKS: TarotId[] = ['judgement', 'moon', 'devil', 'emperor', 'strength']
const isAlone = (id: TarotId) => TAROTS[id].play === 'alone' || TAROTS[id].play === 'player'
/** The themed ones that someone plays on your hand, and those that they use for themselves. */
export const THEMED_ATTACKS: TarotId[] = THEMED_IDS.filter((id) => !isAlone(id) && !TAROTS[id].mine)
export const THEMED_OWN: TarotId[] = THEMED_IDS.filter((id) => isAlone(id) || TAROTS[id].mine)
/** Another player plays a Tarot on your first hand, or on their own, or by itself, and then it is your turn again. */
export function rivalPlays(state: TarokerState, tarot: TarotId, seat = 1): TarokerState {
  const { play, burnsFaces, mine } = TAROTS[tarot]
  const table = tarot === 'corrupted-fool' ? withJoker(state) : themeOf(tarot) ? withHand(withHand(state, seat), seat, tarot === 'fiery-lovers' ? 2 : 1) : state
  let ready: TarokerState = { ...inPlay(giveTarot(table, tarot, seat)), turn: seat, soFar: NEW_TURN }
  // The Devil needs a face card, and Fiery Wheel something to pass on.
  const needs = (card: TableCard) =>
    isJoker(card) ? false : burnsFaces || tarot === 'fiery-devil' ? 'JQK'.includes(card.rank) : tarot !== 'fiery-wheel' || card.suit === 'cups' || card.suit === 'swords'
  if (!ready.players[seat].hand.some(needs))
    ready = withPlayer(ready, seat, ({ hand, draw }) => {
      const card = draw.find(needs)
      return card ? { hand: [...hand, card], draw: draw.filter((each) => each !== card) } : {}
    })
  // Plagued Devil takes back what was discarded.
  if (tarot === 'plagued-devil' && ready.players[seat].discards.length === 0) ready = withPlayer(ready, seat, ({ draw }) => ({ discards: draw.slice(-5), draw: draw.slice(0, -5) }))
  const faces = ready.players[seat].hand.filter((card) => 'rank' in card && 'JQK'.includes(card.rank)).map(keyOf)
  return act(ready, {
    type: 'tarot',
    seat,
    tarot,
    ...(play === 'player' && { at: YOU }),
    ...((play === 'on' || play === 'on-or-with') && { on: { seat: mine ? seat : YOU, hand: 0 } }),
    ...(burnsFaces && { cards: faces }),
  })
}
export const yourTurn = (state: TarokerState): TarokerState => (state.phase === 'playing' && !state.pending ? { ...state, turn: YOU } : state)

/** Ends the round, or the whole game, with you as the winner or not. */
export function endAs(state: TarokerState, won: boolean, isGame: boolean): TarokerState {
  const winner = won ? YOU : 1
  const goal = state.settings.wins
  const players = state.players.map((player, seat) => {
    const before = player.constellations.slice(0, isGame && seat === winner ? goal - 1 : 1)
    const constellations = seat === winner ? [...before, ...(isGame ? Array(goal - 1 - before.length).fill(state.constellation) : []), state.constellation] : before
    return { ...player, constellations, wins: constellations.length }
  })
  return {
    ...state,
    players,
    pending: null,
    tiebreak: 0,
    winners: [winner],
    phase: isGame ? 'gameOver' : 'roundEnd',
    champions: isGame ? [winner] : [],
    log: [...state.log, { type: 'roundEnd', round: state.round, winners: [winner], given: state.players.map((_, seat) => (seat === winner ? 1 : 0)) }],
  }
}

// ---------- Burdens ----------

/** One more stack of a Burden, for you or for somebody else. */
export const giveBurden = (state: TarokerState, id: Theme, seat = YOU, stacks = 1): TarokerState => receive(state, seat, id, stacks)
/** Everyone is rid of all their Burdens, and their cards are healed. */
export const clearBurdens = (state: TarokerState): TarokerState => state.players.reduce((next, _, seat) => withPlayer(healAll(next, seat, THEMES), seat, () => ({ burdens: [], owed: [] })), state)
/** You and the others are each promised something, and the next round begins. */
export function receiveBurdens(state: TarokerState): TarokerState {
  state.players.forEach((_, seat) => {
    for (let i = 0; i < (seat === YOU ? 2 : (seat + state.round) % 3); i++) state = owe(state, seat, THEMES[(seat + i + state.round) % THEMES.length], 1 + ((seat + i) % 3))
  })
  return nextUnder(state)
}
/** A Burden does something to your cards right now. As often as it takes, so that there is something to see. */
export function strikeNow(state: TarokerState, id: Theme): TarokerState {
  const ready = { ...inPlay(state), turn: YOU }
  const mine = ready.players[YOU].burdens
  // Sanguine of a suit you hold, so that it has something to feed on.
  const suit = ready.players[YOU].hand.flatMap((card) => (isJoker(card) ? [] : [card.suit]))[0]
  const burdens = [...mine.filter((burden) => burden.id !== id), burdenOf(mine, id) ?? { id, stacks: 2, ...(id === 'corrupted' && { suit: suit ?? 'cups' }) }]
  let next = ready
  for (let i = 0; i < 40; i++) {
    const asked = withPlayer({ ...ready, seed: ready.seed + i }, YOU, () => ({ burdens }))
    next = id === 'celestial' ? goBlind(asked, YOU, () => true, true) : BURDENS[id].strikes!(asked, YOU, burdenOf(burdens, id)!)
    if (JSON.stringify(next.players[YOU].hand) !== JSON.stringify(ready.players[YOU].hand)) break
  }
  return withPlayer(next, YOU, () => ({ burdens: mine }))
}
/** What happens to your cards when your next turn begins: fires go out, and the infection spreads. */
export const goOnNow = (state: TarokerState): TarokerState => strikeAll({ ...inPlay(state), turn: YOU }, YOU)
