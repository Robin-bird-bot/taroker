import { isJoker } from '../../../engine/cards'
import { BURDENS, burdenOf, goBlind, strikeAll } from '../../../games/taroker/burdens'
import { owe, receive } from '../../../games/taroker/burdens/stacks'
import { keyOf } from '../../../games/taroker/cards'
import type { ConstellationId } from '../../../games/taroker/constellations'
import { partsOf, RITUALS } from '../../../games/taroker/rituals'
import { taroker, type TarokerAction } from '../../../games/taroker/rules'
import { handsFrom } from '../../../games/taroker/scoring'
import { ALTAR_PLACES, noteRitual, WINS_NEEDED, withPlayer, type Active, type HeldTarot, type RitualId, type TarokerState, type TarotId } from '../../../games/taroker/state'
import { TAROTS } from '../../../games/taroker/tarots'
import { goOn, soon, type Task } from '../../../games/taroker/tasks'
import { THEMES, type Theme } from '../../../games/taroker/themes'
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

/** Takes a Tarot out of a player's deck and into their hand. One that lies on a hand stays there. */
export function giveTarot(state: TarokerState, id: TarotId, seat = YOU): TarokerState {
  const { tarots, tarotDeck, usedTarots } = state.players[seat]
  if (tarots.includes(id) || ![...tarotDeck, ...usedTarots].includes(id)) return state
  const others = (list: HeldTarot[]) => list.filter((other) => other !== id)
  return withPlayer(state, seat, () => ({ tarots: [...tarots, id], tarotDeck: others(tarotDeck), usedTarots: others(usedTarots) }))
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
/** Puts a Ritual into play for a player, right in the middle of the round, and lets it start to work. The oldest one makes room. */
export function giveRitual(state: TarokerState, id: RitualId, seat = YOU): TarokerState {
  const active = examples[id] ?? { id }
  const parts = partsOf(active)
  const old = state.players[seat].active
  const others = old.filter((each) => !partsOf(each).some((part) => parts.includes(part))).slice(1 - ALTAR_PLACES)
  const gone = old.filter((each) => !others.includes(each)).flatMap(partsOf)
  let next = withPlayer({ ...inPlay(state), turn: YOU }, seat, (player) => {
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
  return nextUnder(before, state.constellationDeck[0] ?? state.constellation)
}

/** Ends this round without a winner and starts the next one under a Constellation. */
export function nextUnder(state: TarokerState, sky: ConstellationId): TarokerState {
  const constellationDeck = [sky, ...state.constellationDeck.filter((id) => id !== sky)]
  // With the game decided there is no next round, so everyone starts again.
  const players = state.champion === null ? state.players : state.players.map((player) => ({ ...player, wins: 0, constellations: [] }))
  return act({ ...state, players, champion: null, phase: 'roundEnd', winners: [], pending: null, todo: [], constellationDeck }, { type: 'nextRound' })
}

/** Your best hand goes on the table, unless you already have one there. */
export function withYourHand(state: TarokerState): TarokerState {
  if (state.players[YOU].played.length > 0) return state
  const { hand } = state.players[YOU]
  const same = hand.filter((card) => 'rank' in card && hand.some((other) => other !== card && 'rank' in other && other.rank === card.rank))
  const best = handsFrom(same.slice(0, 2), state.constellation)[0] ?? handsFrom(hand.slice(0, 1), state.constellation)[0]
  if (!best) return state
  const used = best.cards.map(({ card }) => keyOf(card))
  return withPlayer(state, YOU, (player) => ({
    hand: player.hand.filter((card) => !used.includes(keyOf(card))),
    played: [{ hand: best.hand, cards: best.cards, tarots: [], size: best.cards.length }],
    handsLeft: player.handsLeft - 1,
  }))
}

/** What rivals use against you. */
export const ATTACKS: TarotId[] = ['judgement', 'moon', 'devil', 'emperor', 'strength']
/** Another player plays a Tarot on your first hand, or by itself, and then it is your turn again. */
export function rivalPlays(state: TarokerState, tarot: TarotId, seat = 1): TarokerState {
  const { play, burnsFaces } = TAROTS[tarot]
  let ready: TarokerState = { ...inPlay(giveTarot(state, tarot, seat)), turn: seat }
  if (burnsFaces && !ready.players[seat].hand.some((card) => 'rank' in card && 'JQK'.includes(card.rank))) {
    // The Devil needs a face card.
    ready = withPlayer(ready, seat, ({ hand, draw }) => {
      const face = draw.find((card) => 'rank' in card && 'JQK'.includes(card.rank))
      return face ? { hand: [...hand, face], draw: draw.filter((card) => card !== face) } : {}
    })
  }
  const faces = ready.players[seat].hand.filter((card) => 'rank' in card && 'JQK'.includes(card.rank)).map(keyOf)
  return act(ready, {
    type: 'tarot',
    seat,
    tarot,
    ...(play === 'player' && { at: YOU }),
    ...((play === 'on' || play === 'on-or-with') && { on: { seat: YOU, hand: 0 } }),
    ...(burnsFaces && { cards: faces }),
  })
}
export const yourTurn = (state: TarokerState): TarokerState => (state.phase === 'playing' && !state.pending ? { ...state, turn: YOU } : state)

/** Ends the round, or the whole game, with you as the winner or not. */
export function endAs(state: TarokerState, won: boolean, isGame: boolean): TarokerState {
  const winner = won ? YOU : 1
  const players = state.players.map((player, seat) => {
    const before = player.constellations.slice(0, isGame && seat === winner ? WINS_NEEDED - 1 : 1)
    const constellations = seat === winner ? [...before, ...(isGame ? Array(WINS_NEEDED - 1 - before.length).fill(state.constellation) : []), state.constellation] : before
    return { ...player, constellations, wins: constellations.length }
  })
  return {
    ...state,
    players,
    pending: null,
    tiebreak: 0,
    winners: [winner],
    phase: isGame ? 'gameOver' : 'roundEnd',
    champion: isGame ? winner : null,
    log: [...state.log, { type: 'roundEnd', round: state.round, winners: [winner] }],
  }
}

// ---------- Burdens ----------

/** One more stack of a Burden, for you or for somebody else. */
export const giveBurden = (state: TarokerState, id: Theme, seat = YOU, stacks = 1): TarokerState => receive(state, seat, id, stacks)
/** Everyone is rid of all their Burdens. What they did to your cards stays. */
export const clearBurdens = (state: TarokerState): TarokerState => state.players.reduce((next, _, seat) => withPlayer(next, seat, () => ({ burdens: [], owed: [] })), state)
/** You and the others are each promised something, and the next round begins. */
export function receiveBurdens(state: TarokerState): TarokerState {
  state.players.forEach((_, seat) => {
    for (let i = 0; i < (seat === YOU ? 2 : (seat + state.round) % 3); i++) state = owe(state, seat, THEMES[(seat + i + state.round) % THEMES.length], 1 + ((seat + i) % 3))
  })
  return nextUnder(state, state.constellationDeck[0] ?? state.constellation)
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
