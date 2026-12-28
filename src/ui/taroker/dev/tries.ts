import { keyOf } from '../../../games/taroker/cards'
import type { ConstellationId } from '../../../games/taroker/constellations'
import { taroker, type TarokerAction } from '../../../games/taroker/rules'
import { handsFrom } from '../../../games/taroker/scoring'
import { WINS_NEEDED, withPlayer, type TarokerState, type TarotId } from '../../../games/taroker/state'
import { TAROTS } from '../../../games/taroker/tarots'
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

/** Takes a Tarot out of a player's deck and into their hand. One that lies on a hand stays there. */
export function giveTarot(state: TarokerState, id: TarotId, seat = YOU): TarokerState {
  const { tarots, tarotDeck, usedTarots } = state.players[seat]
  if (tarots.includes(id) || ![...tarotDeck, ...usedTarots].includes(id)) return state
  const others = (list: TarotId[]) => list.filter((other) => other !== id)
  return withPlayer(state, seat, () => ({ tarots: [...tarots, id], tarotDeck: others(tarotDeck), usedTarots: others(usedTarots) }))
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
  let ready: TarokerState = { ...giveTarot(state, tarot, seat), turn: seat, phase: 'playing', pending: null, todo: [] }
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
