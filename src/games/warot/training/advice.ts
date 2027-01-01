import { isJoker, type PlayingCard } from '../../../engine/cards'
import { random } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { chooseMove, newMemory, watch, type Memory } from '../bots'
import { gameChance, roundChance } from '../bots/position'
import { appealOf } from '../bots/rollout'
import { guessesOf, judge, mean, worthNow, type Judged } from '../bots/trying'
import { isFace } from '../cards'
import { createGame, warot, type WarotAction } from '../rules'
import { STANDARD } from '../settings'
import { inPlay, type WarotState } from '../state'
import type { WarotView } from '../view'
import { brainOf, mindFor, type Character } from './play'

/*
 * Is a piece of advice any good? Whenever it could be followed, a coin decides whether it is: then the best move that follows
 * it is made, or the best one that does not. After thousands of games it can be told how much more often somebody wins who
 * follows it. Most of the advice is from docs/bots/WAROT-GUIDE.md.
 */

interface Spot {
  view: WarotView
  memory: Memory
  /** The chance to win this round, as it seems. */
  win: number
  /** What is known of each of the other one's cards in play. */
  theirs: { lane: number; card: PlayingCard | null }[]
  /** Its own cards in play, the strongest first, and the strongest in the hand. */
  mine: { lane: number; card: PlayingCard; appeal: number }[]
  strongest: { key: string; card: PlayingCard; appeal: number } | null
}
type Advice = (spot: Spot) => null | { follows: (one: Judged) => boolean; against: (one: Judged) => boolean }
const isFaceCard = (card: PlayingCard) => !isJoker(card) && isFace(card.rank)
const isAce = (card: PlayingCard | null | undefined) => !!card && !isJoker(card) && card.rank === 'A'
const is = (type: WarotAction['type']) => ({ action }: Judged) => action.type === type
/** Almost surely loses its own card for nothing. */
const loses = (seat: Seat, before: Spot) => ({ action, afters }: Judged) =>
  action.type === 'attack' && mean(afters.map(({ state }) => +(inPlay(state.players[seat]).length < before.mine.length && inPlay(state.players[1 - seat]).length >= before.theirs.length))) > 0.8
const cardPlayed = ({ view }: Spot, { action }: Judged) => (action.type === 'play' ? view.hand.find(({ key }) => key === action.card)!.card : null)

export const ADVICE: Record<string, Advice> = {
  'do not draw in a round that is lost': ({ win }) => (win < 0.25 ? { follows: (one) => one.ends && !is('draw')(one), against: is('draw') } : null),
  'attack with what is left in a round that is lost, instead of playing more': ({ win }) => (win < 0.25 ? { follows: is('attack'), against: is('play') } : null),
  'finish a round that is won, instead of playing more': ({ win, theirs }) => (win > 0.75 && theirs.length <= 2 ? { follows: is('attack'), against: is('play') } : null),
  'finish a round that is won, instead of drawing it out': ({ win, theirs }) => (win > 0.75 && theirs.length <= 2 ? { follows: is('attack'), against: is('draw') } : null),
  'never attack a seen card that wins': (spot) => {
    const isBad = loses(spot.view.you, spot)
    const seen = spot.theirs.filter(({ card }) => card).map(({ lane }) => lane)
    return { follows: (one) => one.ends && !isBad(one), against: (one) => isBad(one) && one.action.type === 'attack' && seen.includes(one.action.target) }
  },
  'play another card than the strongest one': ({ strongest }) =>
    strongest && strongest.appeal >= 11 ? { follows: ({ action }) => action.type === 'play' && action.card !== strongest.key, against: ({ action }) => action.type === 'play' && action.card === strongest.key } : null,
  'no Ace right after a face card was seen': (spot) =>
    spot.theirs.some(({ card }) => card && isFaceCard(card)) ? { follows: (one) => one.ends && !isAce(cardPlayed(spot, one)), against: (one) => isAce(cardPlayed(spot, one)) } : null,
  'an Ace while nothing but numbers is seen': (spot) =>
    spot.theirs.length > 0 && spot.theirs.every(({ card }) => card && !isFaceCard(card)) ? { follows: (one) => isAce(cardPlayed(spot, one)), against: (one) => one.ends && !isAce(cardPlayed(spot, one)) } : null,
  'a Joker to look when three or more are unknown': ({ theirs }) =>
    theirs.filter(({ card }) => !card).length >= 3 ? { follows: ({ action }) => action.type === 'useAbility' && action.ability === 'joker', against: (one) => one.ends && !(one.action.type === 'useAbility' && one.action.ability === 'joker') } : null,
  'a number card beside face cards': (spot) =>
    spot.mine.length > 0 && spot.mine.every(({ card }) => isFaceCard(card))
      ? { follows: (one) => { const card = cardPlayed(spot, one); return !!card && !isJoker(card) && ['7', '8', '9', '10'].includes(card.rank) }, against: (one) => { const card = cardPlayed(spot, one); return !!card && isFaceCard(card) } }
      : null,
  'an Ace at the unknown card in the Tower lane': ({ view, theirs, mine }) => {
    const { tower } = view.players[1 - view.you]
    const aces = mine.filter(({ card }) => isAce(card)).map(({ lane }) => lane)
    if (tower === null || aces.length === 0 || !theirs.some(({ lane, card }) => lane === tower && !card)) return null
    const isIt = ({ action }: Judged) => action.type === 'attack' && aces.includes(action.lane) && action.target === tower
    return { follows: isIt, against: (one) => one.ends && !isIt(one) }
  },
  'find out with a weaker card, not with the strongest': ({ theirs, mine }) => {
    const unknown = theirs.filter(({ card }) => !card).map(({ lane }) => lane)
    if (mine.length < 2 || unknown.length === 0) return null
    const isBlind = ({ action }: Judged) => action.type === 'attack' && unknown.includes(action.target)
    return { follows: (one) => isBlind(one) && (one.action as { lane: number }).lane !== mine[0].lane, against: (one) => isBlind(one) && (one.action as { lane: number }).lane === mine[0].lane }
  },
  'attack what is unknown, instead of waiting': ({ theirs, win }) => {
    const unknown = theirs.filter(({ card }) => !card).map(({ lane }) => lane)
    return win > 0.25 && win < 0.75 && unknown.length > 0 ? { follows: ({ action }) => action.type === 'attack' && unknown.includes(action.target), against: (one) => one.ends && one.action.type !== 'attack' } : null
  },
  'use a spell as soon as it helps': () => ({ follows: is('cast'), against: (one) => one.ends }),
}
/** What can be kept back when the first cards are put down. */
const KEPT: Record<string, (hand: { key: string; card: PlayingCard; appeal: number }[]) => string | null> = {
  'keep the strongest card in the hand at first, with a good one to stand in': (hand) => {
    const [first, second] = hand.filter(({ card }) => !isAce(card)).sort((a, b) => b.appeal - a.appeal)
    return first && second && first.appeal >= 12 && second.appeal >= 9 ? first.key : null
  },
  'keep an Ace in the hand at first': (hand) => hand.find(({ card }) => isAce(card))?.key ?? null,
  'keep a Joker in the hand at first': (hand) => hand.find(({ card }) => isJoker(card))?.key ?? null,
}

export interface Tried {
  advice: string
  seat: Seat
  followed: boolean
  /** What the position was worth before, and the chance to win the round. */
  worth: number
  win: number
  /** What the two ways seemed to be worth. */
  seemed: [followed: number, against: number]
  /** What became of it: the game and the round. */
  game: number
  round: number
}
/** How often a chance to try something is taken. */
const OFTEN = 0.5

export function adviceOf(seed: number, two: Character[]): Tried[] {
  let state: WarotState = createGame(['A', 'B'], seed, STANDARD)
  const minds = two.map(mindFor)
  let memories: Memory[] = two.map((one, seat) => ({ ...newMemory(seed * 31 + seat + 1, brainOf(one)), ...(one.traits && { traits: one.traits }) }))
  let luck = seed ^ 0x77
  const rnd = () => {
    let value: number
    ;[value, luck] = random(luck)
    return value
  }
  const all: Tried[] = []
  let open: Tried[] = []
  const kept: (string | null)[] = [null, null]
  const asked = [0, 0]
  for (let step = 0; step < 20_000; step++) {
    if (state.phase === 'gameOver') return all.map((one) => ({ ...one, game: state.champion === null ? 0.5 : +(state.champion === one.seat) }))
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat], minds[seat]))
    const [seat] = warot.waitingFor(state)
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const view = views[seat]
      const count = (at: Seat) => view.players[at].cardsInDeck + view.players[at].cardsInHand + view.players[at].lanes.filter(Boolean).length
      const note = (advice: string, followed: boolean, worth: number, win: number, seemed: [number, number] = [0, 0]) => {
        const one: Tried = { advice, seat, followed, worth, win, seemed, game: 0.5, round: 0.5 }
        all.push(one)
        open.push(one)
      }
      const hand = state.players[seat].hand.map((held) => ({ key: held.key, card: held.card, appeal: appealOf(state, seat, held) }))
      if (state.phase === 'placing' && asked[seat] !== state.round) {
        asked[seat] = state.round
        kept[seat] = null
        const able = Object.entries(KEPT).flatMap(([name, which]) => { const key = which(hand); return key ? [{ name, key }] : [] })
        if (able.length > 0 && hand.length > 4 && rnd() < OFTEN) {
          const { name, key } = able[Math.floor(rnd() * able.length)]
          // Only if it would have been put down otherwise.
          let [now, knows] = [state, memories[seat]]
          while (now.phase === 'placing' && warot.waitingFor(now).includes(seat)) {
            const chosen = chooseMove(warot.viewFor(now, seat), knows, minds[seat])
            const result = warot.applyAction(now, chosen.action)
            if (!result.ok) break
            ;[now, knows] = [result.state, chosen.memory]
          }
          if (now.players[seat].lanes.some((held) => held?.key === key)) {
            const followed = rnd() < 0.5
            if (followed) kept[seat] = key
            note(name, followed, gameChance(count(seat), count(1 - seat)), 0.5)
          }
        }
      }
      const seen = state.phase === 'placing' && kept[seat] ? { ...view, hand: view.hand.filter(({ key }) => key !== kept[seat]) } : view
      const chosen = chooseMove(seen, memories[seat], minds[seat])
      memories[seat] = chosen.memory
      action = chosen.action
      if (state.phase === 'playing' && !state.pending && action.type !== 'askDraw' && rnd() < OFTEN) {
        const guesses = guessesOf(view, memories[seat], Math.max(4, minds[seat].care))
        const choices = judge(guesses, seat, view.actions.filter(({ type }) => type !== 'askDraw'))
        const spot: Spot = {
          view, memory: memories[seat], win: mean(guesses.map((guess) => roundChance(guess.state, seat, guess.known))),
          theirs: view.players[1 - seat].lanes.flatMap((held, lane) => (held ? [{ lane, card: held.card ?? memories[seat].known[lane] ?? null }] : [])),
          mine: state.players[seat].lanes.flatMap((held, lane) => (held ? [{ lane, card: held.card, appeal: appealOf(state, seat, held) }] : [])).sort((a, b) => b.appeal - a.appeal),
          strongest: hand.sort((a, b) => b.appeal - a.appeal)[0] ?? null,
        }
        const best = (list: Judged[]) => list.reduce<Judged | null>((a, b) => (!a || b.worth > a.worth ? b : a), null)
        const able = Object.entries(ADVICE).flatMap(([name, advice]) => {
          const ways = advice(spot)
          const [yes, no] = ways ? [best(choices.filter(ways.follows)), best(choices.filter(ways.against))] : [null, null]
          return yes && no ? [{ name, yes, no }] : []
        })
        if (able.length > 0) {
          const { name, yes, no } = able[Math.floor(rnd() * able.length)]
          const followed = rnd() < 0.5
          note(name, followed, worthNow(guesses, seat), spot.win, [yes.worth, no.worth])
          action = (followed ? yes : no).action
        }
      }
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: ${result.reason}`)
    const was = state.phase
    state = result.state
    if (was !== state.phase && (state.phase === 'roundEnd' || state.phase === 'gameOver')) {
      for (const one of open) one.round = state.winner === null ? 0.5 : +(state.winner === one.seat)
      open = []
    }
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
