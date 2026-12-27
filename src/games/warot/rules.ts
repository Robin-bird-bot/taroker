import { everyPlayingCard, type PlayingCard } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { drawTo, takeCards } from '../../engine/piles'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, abilityProblem, entering, resolveAbility, sameTargets, targetChoices, type Target } from './abilities'
import { isOpen, plain } from './cards'
import { attack, settle } from './fights'
import { namedOf } from './log'
import { NO_MANA } from './mana'
import { attach, deletePerk, deleteTarot, fits, isDecided, JUDGED, mustConfirm, slotsOf, startAttaching, take } from './picks'
import { beforeTheGame, betweenRounds, busyBetween, endTurn, startTurn, stepDone } from './rounds'
import {
  DECK_SIZE, inPlay, MAX_TAROTS, note, other, withLane, withPlayer,
  type Attaching, type Lane, type Pending, type Player, type Step, type TarotId, type WarotState,
} from './state'
import { TAROTS } from './tarots'
import { resolveUse, sameAim, USES, useProblem, type Aim } from './uses'
import { viewFor, type WarotView } from './view'

export type WarotAction =
  /** Puts a card from the hand into an empty lane: an opening card, or a turn spent playing one. */
  | { type: 'play'; seat: Seat; card: string; lane: Lane }
  | { type: 'draw'; seat: Seat }
  | { type: 'attack'; seat: Seat; lane: Lane; target: Lane }
  | { type: 'useAbility'; seat: Seat; lane: Lane; ability: string; targets: Target[] }
  /** Begins to use a Tarot. Then `aim` says on what, or `cancel` stops it. */
  | { type: 'useTarot'; seat: Seat; tarot: TarotId }
  | { type: 'aim'; seat: Seat; at: Aim }
  | { type: 'cancel'; seat: Seat }
  /** Answers a tie. */
  | { type: 'tie'; seat: Seat; choice: 'stay' | 'die' }
  /** Answers the Chariot. */
  | { type: 'shuffle'; seat: Seat; yes: boolean }
  /** This player has seen the cards being shown. */
  | { type: 'seen'; seat: Seat }
  | { type: 'nextRound' }
  // Between rounds.
  /** Temperance: which card from the discard pile goes under the deck. */
  | { type: 'takeBack'; seat: Seat; card: string }
  /** Judgement: which of the top cards of the other deck is discarded, or null for none. */
  | { type: 'judge'; seat: Seat; card: string | null }
  | { type: 'pick'; seat: Seat; option: number }
  | { type: 'attach'; seat: Seat; perk: string; tarot: TarotId; slot: number }
  /** Which perk keeps a number they both want. */
  | { type: 'keep'; seat: Seat; perk: 'old' | 'new' }
  /** Yes, destroy the perk that is in the slot. */
  | { type: 'confirm'; seat: Seat }
  | { type: 'deletePerk'; seat: Seat; perk: string }
  | { type: 'deleteTarot'; seat: Seat; tarot: TarotId }
  | { type: 'ready'; seat: Seat }
  /** Who goes first in the next round. */
  | { type: 'first'; seat: Seat; first: Seat }

export function createGame(names: [string, string], seed: Seed): WarotState {
  const players = names.map((name, seat): Player => {
    let cards: PlayingCard[]
    ;[cards, seed] = shuffle(everyPlayingCard(), seed)
    return {
      name, deck: cards.slice(0, DECK_SIZE).map((card, i) => ({ key: `${seat}-${i}`, card })), hand: [], lanes: [], lost: [],
      tarots: [], spare: [], mana: NO_MANA, tower: null, used: [], begun: false, rally: null, todo: [],
    }
  })
  const [first, next] = randomBelow(2, seed)
  return beforeTheGame({
    seed: next, players, round: 0, phase: 'between', opening: [0, 0], turn: first, turns: 0, made: 0, pending: null, winner: null, champion: null, log: [],
  })
}

const isPlacing = (state: WarotState, seat: Seat) => state.phase === 'placing' && inPlay(state.players[seat]).length < state.opening[seat]

function waitingFor(state: WarotState): Seat[] {
  if (state.pending) return state.pending.type === 'look' ? state.pending.seats : [state.pending.seat]
  if (state.phase === 'between') return busyBetween(state)
  if (state.phase === 'placing') return [0, 1].filter((seat) => isPlacing(state, seat))
  return state.phase === 'playing' ? [state.turn] : []
}

type Move<Type extends WarotAction['type']> = Extract<WarotAction, { type: Type }>
/** The turn goes on if something still has to be answered. */
const endUnlessPending = (state: WarotState) => (state.pending ? state : endTurn(state))

function useAbility(state: WarotState, { seat, lane, ability: id, targets }: Move<'useAbility'>): Outcome<WarotState> {
  const held = state.players[seat].lanes[lane]
  if (!held) return refused('You have no card in that lane.')
  if (!(id in ABILITIES) || !abilitiesOf(state.players[seat], held.card).includes(id)) return refused('That card cannot do that.')
  const problem = abilityProblem(state, seat, lane, id)
  if (problem) return refused(problem)
  if (!targetChoices(state, seat, lane, ABILITIES[id].targets).some((way) => sameTargets(way, targets))) return refused('Pick something it can be used on.')
  const next = resolveAbility(state, id, { seat, lane, targets })
  return allowed(ABILITIES[id].endsTurn ? endUnlessPending(next) : next)
}

function play(state: WarotState, { seat, card: key, lane }: Move<'play'>): Outcome<WarotState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, [key], (card) => card.key)
  if (!cards) return refused('That card is not in your hand.')
  if (player.lanes[lane] !== null) return refused('That lane is not empty.')
  const held = entering(player, cards.taken[0])
  const down = note(withLane(withPlayer(state, seat, { hand: cards.rest }), seat, lane, held), {
    type: 'play', seat, lane, card: held.card, ...(state.phase === 'placing' && { opening: true }), ...(isOpen(held) && { open: true }),
  })
  if (state.phase === 'playing') return allowed(endTurn(down))
  // Turns begin once both sides have put down their opening cards.
  return allowed(waitingFor(down).length > 0 ? down : startTurn({ ...down, phase: 'playing' }, down.turn))
}

function draw(state: WarotState, seat: Seat): Outcome<WarotState> {
  const player = state.players[seat]
  if (player.deck.length === 0) return refused('Your deck is empty.')
  const count = Math.max(1, ...player.tarots.map(({ id }) => TAROTS[id].draws?.(player) ?? 1))
  const { hand, pile } = drawTo(player.hand.length + count, player.hand, player.deck)
  const cards = hand.slice(player.hand.length).map(({ card }) => card)
  return allowed(endTurn(note(withPlayer(state, seat, { hand, deck: pile }), { type: 'draw', seat, cards })))
}

/** Answers what the game asked during a turn. */
function answer(state: WarotState, pending: Pending, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  const answered: WarotState = { ...state, pending: null }
  if (pending.type === 'tie' && action.type === 'tie') return allowed(settle(answered, pending.fight, pending.roll, action.choice))
  if (pending.type === 'look' && action.type === 'seen') {
    const seats = pending.seats.filter((waiting) => waiting !== seat)
    if (seats.length > 0) return allowed({ ...state, pending: { ...pending, seats } })
    if (pending.next === 'shuffle') return allowed({ ...state, pending: { type: 'shuffle', seat: state.turn } })
    return allowed(pending.next === 'goOn' ? answered : endTurn(answered))
  }
  if (pending.type === 'shuffle' && action.type === 'shuffle') return allowed(endTurn(action.yes ? shuffleLanes(answered, seat) : answered))
  if (pending.type === 'aim') {
    if (action.type === 'cancel') return allowed(answered)
    if (action.type === 'aim') {
      const use = USES[pending.tarot]!
      if (!use.targets(state, seat).some((target) => sameAim(target, action.at))) return refused('It cannot be used on that.')
      const next = resolveUse(answered, seat, pending.tarot, action.at)
      return allowed(use.endsTurn ? endUnlessPending(next) : next)
    }
  }
  return refused('Something else has to be answered first.')
}

/** The Chariot: the cards in play change places. Empty lanes stay empty. */
function shuffleLanes(state: WarotState, seat: Seat): WarotState {
  const { lanes } = state.players[seat]
  const [order, seed] = shuffle(lanes.filter((held) => held !== null), state.seed)
  const next = withPlayer({ ...state, seed }, seat, { lanes: lanes.map((held) => held && order.shift()!) })
  return note(next, { type: 'shuffled', seat })
}

/** Does something between rounds. */
function between(state: WarotState, step: Step, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  const player = state.players[seat]
  const them = other(seat)
  if (step.type === 'takeBack' && action.type === 'takeBack') {
    const back = player.lost.find(({ key }) => key === action.card)
    if (!back) return refused('That card is not in your discard pile.')
    const next = withPlayer(state, seat, { lost: player.lost.filter((held) => held !== back), deck: [...player.deck, plain(back)] })
    return allowed(stepDone(note(next, { type: 'tookBack', seat, card: namedOf(back) }), seat))
  }
  if (step.type === 'judge' && action.type === 'judge') {
    if (action.card === null) return allowed(stepDone(note(state, { type: 'judged', seat, card: null }), seat))
    const { deck, lost } = state.players[them]
    const gone = deck.slice(0, JUDGED).find(({ key }) => key === action.card)
    if (!gone) return refused('Pick one of the cards you were shown.')
    const next = withPlayer(state, them, { deck: deck.filter((held) => held !== gone), lost: [...lost, gone] })
    return allowed(stepDone(note(next, { type: 'judged', seat, card: gone.card }), seat))
  }
  if (step.type === 'pick' && action.type === 'pick') {
    const offer = step.options[action.option]
    return offer ? allowed(stepDone(take(state, seat, offer), seat)) : refused('Pick one of the cards.')
  }
  if (step.type === 'first' && action.type === 'first') {
    return action.first === 0 || action.first === 1 ? allowed(stepDone({ ...state, turn: action.first }, seat)) : refused('Pick one of the two players.')
  }
  return step.type === 'arrange' ? arrange(state, step.attaching, action) : refused('Something else comes first.')
}

function arrange(state: WarotState, attaching: Attaching | null, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  const player = state.players[seat]
  const attachingNow = (now: Attaching | null) => withPlayer(state, seat, { todo: [{ type: 'arrange', attaching: now }, ...player.todo.slice(1)] })
  /** Asks the next thing about a perk, or puts it in its slot. */
  const goOn = (now: Attaching) =>
    allowed(isDecided(now) && !mustConfirm(player, now) ? attach(attachingNow(null), seat, now) : attachingNow(now))

  if (attaching) {
    if (action.type === 'cancel') return allowed(attachingNow(null))
    if (action.type === 'keep' && !isDecided(attaching)) return goOn({ ...attaching, answers: [...attaching.answers, action.perk] })
    if (action.type === 'confirm' && isDecided(attaching)) return allowed(attach(attachingNow(null), seat, attaching))
    return refused('Decide about this perk first.')
  }
  switch (action.type) {
    case 'attach': {
      const started = startAttaching(player, action.perk, action.tarot, action.slot)
      return typeof started === 'string' ? refused(started) : goOn(started)
    }
    case 'deletePerk':
      return deletePerk(state, seat, action.perk)
    case 'deleteTarot':
      return deleteTarot(state, seat, action.tarot)
    case 'ready':
      return player.tarots.length > MAX_TAROTS ? refused(`You can only keep ${MAX_TAROTS} Tarots.`) : allowed(stepDone(state, seat))
    default:
      return refused('You are still arranging your perks.')
  }
}

function applyAction(state: WarotState, action: WarotAction): Outcome<WarotState> {
  if (action.type === 'nextRound') return state.phase === 'roundEnd' ? allowed(betweenRounds(state)) : refused('The round is not over.')
  const { seat } = action
  if (state.phase === 'roundEnd' || state.phase === 'gameOver') return refused('The round is over.')
  if (!waitingFor(state).includes(seat)) return refused(state.phase === 'playing' ? 'It is not your turn.' : 'The other player is not ready yet.')
  if (state.pending) return answer(state, state.pending, action)
  if (state.phase === 'between') return between(state, state.players[seat].todo[0], action)
  if (action.type === 'play') return play(state, action)
  if (state.phase === 'placing') return refused('Put down your opening cards first.')
  switch (action.type) {
    case 'draw':
      return draw(state, seat)
    case 'attack':
      return attack(state, { seat, lane: action.lane, target: action.target })
    case 'useAbility':
      return useAbility(state, action)
    case 'useTarot': {
      const problem = useProblem(state, seat, action.tarot)
      return problem ? refused(problem) : allowed({ ...state, pending: { type: 'aim', seat, tarot: action.tarot } })
    }
    default:
      return refused('There is nothing to answer.')
  }
}

/** Everything a player may do right now. Bots pick from it, and the table lights up what is in it. */
export function legalActions(state: WarotState, seat: Seat): WarotAction[] {
  if (!waitingFor(state).includes(seat)) return []
  const player = state.players[seat]
  const { pending } = state
  if (pending) {
    switch (pending.type) {
      case 'tie':
        return (['stay', 'die'] as const).map((choice) => ({ type: 'tie', seat, choice }))
      case 'shuffle':
        return [true, false].map((yes) => ({ type: 'shuffle', seat, yes }))
      case 'aim':
        return [...USES[pending.tarot]!.targets(state, seat).map((at): WarotAction => ({ type: 'aim', seat, at })), { type: 'cancel', seat }]
      default:
        return [{ type: 'seen', seat }]
    }
  }
  if (state.phase === 'between') return stepActions(state, seat, player.todo[0])

  const { hand, lanes, deck } = player
  const plays = lanes.flatMap((held, lane) => (held ? [] : hand.map(({ key }): WarotAction => ({ type: 'play', seat, card: key, lane }))))
  if (state.phase === 'placing') return plays
  const targets = state.players[other(seat)].lanes.flatMap((held, lane) => (held ? [lane] : []))
  const mine = lanes.flatMap((held, lane) => (held ? [{ held, lane }] : []))
  return [
    ...(deck.length > 0 ? [{ type: 'draw' as const, seat }] : []),
    ...plays,
    ...mine.flatMap(({ lane }) => targets.map((target): WarotAction => ({ type: 'attack', seat, lane, target }))),
    ...mine.flatMap(({ held, lane }) =>
      abilitiesOf(player, held.card)
        .filter((ability) => abilityProblem(state, seat, lane, ability) === null)
        .flatMap((ability) =>
          targetChoices(state, seat, lane, ABILITIES[ability].targets).map((chosen): WarotAction => ({ type: 'useAbility', seat, lane, ability, targets: chosen })),
        ),
    ),
    ...player.tarots.filter(({ id }) => useProblem(state, seat, id) === null).map(({ id }): WarotAction => ({ type: 'useTarot', seat, tarot: id })),
  ]
}

function stepActions(state: WarotState, seat: Seat, step: Step): WarotAction[] {
  const player = state.players[seat]
  switch (step.type) {
    case 'takeBack':
      return player.lost.map(({ key }) => ({ type: 'takeBack', seat, card: key }))
    case 'judge':
      return [...state.players[other(seat)].deck.slice(0, JUDGED).map(({ key }) => key), null].map((card) => ({ type: 'judge', seat, card }))
    case 'pick':
      return step.options.map((_, option) => ({ type: 'pick', seat, option }))
    case 'first':
      return [0, 1].map((first) => ({ type: 'first', seat, first }))
    case 'arrange': {
      if (step.attaching) {
        const answers: WarotAction[] = isDecided(step.attaching) ? [{ type: 'confirm', seat }] : (['old', 'new'] as const).map((perk) => ({ type: 'keep', seat, perk }))
        return [...answers, { type: 'cancel', seat }]
      }
      const perks = [...player.spare, ...player.tarots.flatMap((owned) => owned.perks.filter((perk) => perk !== null))]
      return [
        ...player.spare.flatMap((perk) =>
          player.tarots.flatMap(({ id }) =>
            slotsOf(id).flatMap((slot, i): WarotAction[] => (fits(perk.id, slot) ? [{ type: 'attach', seat, perk: perk.key, tarot: id, slot: i }] : [])),
          ),
        ),
        ...perks.map(({ key }): WarotAction => ({ type: 'deletePerk', seat, perk: key })),
        ...player.tarots.map(({ id }): WarotAction => ({ type: 'deleteTarot', seat, tarot: id })),
        ...(player.tarots.length <= MAX_TAROTS ? [{ type: 'ready' as const, seat }] : []),
      ]
    }
  }
}

export const warot: GameRules<WarotState, WarotAction, WarotView> = {
  applyAction,
  waitingFor,
  viewFor: (state, you) => viewFor(state, you, legalActions(state, you)),
}
