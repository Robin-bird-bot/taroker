import { everyPlayingCard, isJoker } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome, type Watchable } from '../../engine/game'
import { drawTo, takeCards } from '../../engine/piles'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import { WATCHER, type Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, abilityProblem, resolveAbility, takesTurn } from './abilities'
import { auctionActions, inAuction, type AuctionAction } from './auction'
import { isFrozen, isOpen, isWinded, plain } from './cards'
import { cardsOf, copiesIn, without, type OwnCards, type OwnDeck } from './decks'
import { arrivals, arrive } from './entering'
import { attack, settle, struck, thaw } from './fights'
import { drawGems, goodsOf } from './goods'
import { HAND_USES, handPerk, handProblem, resolveHandUse } from './hand'
import { allChoices, arm, arming, drawItems, morph, morphProblem } from './items'
import { namedOf } from './log'
import { gain, NO_MANA } from './mana'
import { attach, deletePerk, deleteTarot, fits, isDecided, JUDGED, mustConfirm, slotsOf, startAttaching, take } from './picks'
import { PERKS } from './perks'
import { beforeTheGame, beginPlacing, betweenRounds, busyBetween, deal, endRound, isSettled, stepDone } from './rounds'
import {
  filled, inPlay, note, openLanes, other, withLane, withPlayer,
  type Attaching, type ItemChoice, type Lane, type Pending, type Player, type Step, type TarotId, type WarotState,
} from './state'
import { NORMAL, settingsOf, type WarotSettings } from './settings'
import { cast, castsOf, type CastAt } from './spells'
import { comesUp, drawsOf } from './tarots'
import { answerChoice, goOn } from './tasks'
import { resolveUse, sameAim, USES, useProblem, type Aim } from './uses'
import { viewFor, type WarotView } from './view'
import { unpack } from './wares'

export type WarotAction =
  /** Puts a card from the hand into an empty lane: an opening card, or a turn spent playing one. */
  | { type: 'play'; seat: Seat; card: string; lane: Lane }
  /** Your time is up: random cards go into the lanes you have not filled yet. */
  | { type: 'placeRest'; seat: Seat }
  | { type: 'draw'; seat: Seat }
  | { type: 'attack'; seat: Seat; lane: Lane; target: Lane }
  | { type: 'useAbility'; seat: Seat; lane: Lane; ability: string }
  /** Uses the perk of a card in the hand on a lane. */
  | { type: 'useHand'; seat: Seat; card: string; lane: Lane }
  /** Answers a perk that asked for something. Null skips it. */
  | { type: 'choose'; seat: Seat; at: Aim | null }
  /** Asks for a draw, or stops asking. It takes no turn, and can be done during the other player's. */
  | { type: 'askDraw'; seat: Seat; on: boolean }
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
  /** Puts a spare perk in a slot, or one of the cards to pick from. That takes it. */
  | { type: 'attach'; seat: Seat; perk: string; tarot: TarotId; slot: number }
  /** Which perk keeps a number they both want. */
  | { type: 'keep'; seat: Seat; perk: 'old' | 'new' }
  /** Yes, destroy the perk that is in the slot. */
  | { type: 'confirm'; seat: Seat }
  | { type: 'deletePerk'; seat: Seat; perk: string }
  | { type: 'deleteTarot'; seat: Seat; tarot: TarotId }
  /** Who goes first in the next round. */
  | { type: 'first'; seat: Seat; first: Seat }
  // Spells and War items.
  /** The War items somebody plays in this round, all at once. None at all is also an answer. */
  | { type: 'arm'; seat: Seat; items: ItemChoice[] }
  /** Uses a tome. It takes no turn. */
  | ({ type: 'cast'; seat: Seat; tome: string } & CastAt)
  /** Breaks the ice around one's own card, with an attack by another one. */
  | { type: 'crack'; seat: Seat; lane: Lane; target: Lane }
  /** Morphing: a card from the hand goes under the deck, and another one comes. */
  | { type: 'morph'; seat: Seat; card: string }
  // The auction. `pass` also ends a turn in which nothing can be done.
  | AuctionAction
  /** What is kept of a pack, by its place. */
  | { type: 'unpack'; seat: Seat; keep: number[] }

/** Everyone begins with cards of their own: 30 random ones of a whole deck with its Jokers, unless that is set to something else. */
export function newPlayer(name: string, seat: Seat | string, seed: Seed, { deck, joke }: WarotSettings, own?: OwnDeck): [Player, Seed] {
  const [cards, next] = shuffle(own ? cardsOf(own) : everyPlayingCard().filter((card) => !('joker' in card) || card.joker <= joke), seed)
  const player: Player = {
    name, deck: cards.slice(0, own ? cards.length : deck).map((card, i) => ({ key: `${seat}-${i}`, card })), hand: [], lanes: [], lost: [],
    tarots: [], spare: [], mana: NO_MANA, tower: null, used: [], begun: false, rally: null, sore: false, asksDraw: false, todo: [],
    ...(own && { own: { tarots: own.tarots, perks: own.perks, spells: own.spells, items: own.items } }),
  }
  return [player, next]
}

/** What everybody has before the first round besides their cards: some gems and a War item, if those are in the game. */
export function withStart(player: Player, seed: Seed, settings: WarotSettings): [Player, Seed] {
  const { auc, g0, field, wstart } = settings
  if (!auc && !field) return [player, seed]
  let gems: number[] = []
  let items: string[] = []
  if (auc) [gems, seed] = drawGems(g0, seed)
  if (field) [items, seed] = player.own ? drawOwn(player.own, wstart, settings, seed) : drawItems(settings, wstart, seed)
  const left = items.reduce((now, item) => without(now, { item }), player)
  return [{ ...left, goods: { ...goodsOf(player), gems, items } }, seed]
}

/** War items out of somebody's own deck, and after those any. */
function drawOwn(own: OwnCards, count: number, settings: WarotSettings, before: Seed): [string[], Seed] {
  const [all, seed] = shuffle(copiesIn(own, 'item'), before)
  const [more, next] = drawItems(settings, Math.max(0, count - all.length), seed)
  return [[...all.slice(0, count), ...more], next]
}

/** `decks`: what everybody has brought, by seat. Then the settings have to be those of `withDecks`. */
export function createGame(names: [string, string], seed: Seed, settings = NORMAL, decks?: readonly OwnDeck[]): WarotState {
  const players = names.map((name, seat): Player => {
    let player: Player
    ;[player, seed] = newPlayer(name, seat, seed, settings, decks?.[seat])
    ;[player, seed] = withStart(player, seed, settings)
    return player
  })
  const [first, next] = randomBelow(2, seed)
  return beforeTheGame({
    seed: next, settings, players, round: 0, phase: 'between', opening: [0, 0], turn: first, turns: 0, made: 0, pending: null, tasks: [], quiet: 0, winner: null, champion: null, had: [0, 0], wins: [0, 0], log: [],
  })
}

const isPlacing = (state: WarotState, seat: Seat) => state.phase === 'placing' && inPlay(state.players[seat]).length < state.opening[seat]

function waitingFor(state: WarotState): Seat[] {
  if (state.pending) return state.pending.type === 'look' ? state.pending.seats : [state.pending.seat]
  if (state.phase === 'between') return busyBetween(state)
  if (state.phase === 'arming') return arming(state)
  if (state.phase === 'placing') return [0, 1].filter((seat) => isPlacing(state, seat))
  return state.phase === 'playing' ? [state.turn] : []
}

type Move<Type extends WarotAction['type']> = Extract<WarotAction, { type: Type }>
/** Does whatever still has to happen first, and then the turn is over. */
const thenEndTurn = (state: WarotState): WarotState => ({ ...state, tasks: [...state.tasks, { do: 'endTurn' }] })

function useAbility(state: WarotState, { seat, lane, ability: id }: Move<'useAbility'>): Outcome<WarotState> {
  const held = state.players[seat].lanes[lane]
  if (!held) return refused('You have no card in that lane.')
  if (!abilitiesOf(state.players[seat], held).includes(id)) return refused('That card cannot do that.')
  const problem = abilityProblem(state, seat, lane, id)
  return problem ? refused(problem) : allowed(resolveAbility(state, seat, lane, id))
}

function useHand(state: WarotState, { seat, card: key, lane }: Move<'useHand'>): Outcome<WarotState> {
  const held = state.players[seat].hand.find((card) => card.key === key)
  if (!held) return refused('That card is not in your hand.')
  const problem = handProblem(state, seat, held)
  if (problem) return refused(problem)
  const { lanes } = HAND_USES[PERKS[handPerk(state, seat, held)!.id].handUse!]
  return lanes(state, seat).includes(lane) ? allowed(resolveHandUse(state, seat, held, lane)) : refused('It cannot be used on that.')
}

function play(state: WarotState, { seat, card: key, lane }: Move<'play'>): Outcome<WarotState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, [key], (card) => card.key)
  if (!cards) return refused('That card is not in your hand.')
  if (player.lanes[lane] !== null) return refused('That lane is not empty.')
  const [held] = cards.taken
  if (isWinded(held)) return refused('It cannot be played yet.')
  const isOpening = state.phase === 'placing'
  const down = note(withLane(withPlayer(state, seat, { hand: cards.rest }), seat, lane, held), {
    type: 'play', seat, lane, card: held.card, ...(isOpening && { opening: true }), ...(isOpen(held) && { open: true }),
  })
  const next = arrive(down, seat, lane, isOpening)
  if (!isOpening) return allowed(thenEndTurn(next))
  if (waitingFor(next).length > 0) return allowed(next)
  // Turns begin once both sides have put down their opening cards, and those have done what they do then.
  const arriving = [state.turn, other(state.turn)].flatMap((whose) => filled(next.players[whose]).flatMap((at) => arrivals(next, whose, at)))
  return allowed({ ...next, phase: 'playing', tasks: [...arriving, { do: 'weather', first: true }, { do: 'checkRound' }, { do: 'firstTurn' }] })
}

/** Every opening card that is still missing, chosen by chance. */
function placeRest(state: WarotState, seat: Seat): Outcome<WarotState> {
  let result = refused('Your cards are down already.') as Outcome<WarotState>
  for (let now = state; isPlacing(now, seat); ) {
    const { hand, lanes } = now.players[seat]
    const [at, seed] = randomBelow(hand.length, now.seed)
    result = play({ ...now, seed }, { type: 'play', seat, card: hand[at].key, lane: lanes.indexOf(null) })
    if (!result.ok) break
    now = result.state
  }
  return result
}

/** What a player's time runs for: putting down their opening cards. Null when it does not. */
export const timeFor = (state: WarotState, seat: Seat): string | null => (isPlacing(state, seat) ? `placing ${state.round}` : null)

function draw(state: WarotState, seat: Seat): Outcome<WarotState> {
  const player = state.players[seat]
  if (player.deck.length === 0) return refused('Your deck is empty.')
  const { hand, pile } = drawTo(player.hand.length + drawsOf(player), player.hand, player.deck)
  const cards = hand.slice(player.hand.length).map(({ card }) => card)
  return allowed(thenEndTurn(note(withPlayer(state, seat, { hand, deck: pile }), { type: 'draw', seat, cards })))
}

/** Answers what the game asked during a turn. */
function answer(state: WarotState, pending: Pending, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  const answered: WarotState = { ...state, pending: null }
  if (pending.type === 'tie' && action.type === 'tie') return allowed(settle(answered, pending.fight, pending.chance, action.choice))
  if (pending.type === 'look' && action.type === 'seen') {
    const seats = pending.seats.filter((waiting) => waiting !== seat)
    return allowed(seats.length > 0 ? { ...state, pending: { ...pending, seats } } : answered)
  }
  if (pending.type === 'shuffle' && action.type === 'shuffle') return allowed(action.yes ? shuffleLanes(answered, seat) : answered)
  if (pending.type === 'choice' && action.type === 'choose') {
    const { at } = action
    if (at === null ? !pending.canSkip : !pending.options.some((option) => sameAim(option, at))) return refused('Pick one of those.')
    return allowed(answerChoice(state, pending, at))
  }
  if (pending.type === 'aim') {
    if (action.type === 'cancel') return allowed(answered)
    if (action.type === 'aim') {
      const use = USES[pending.tarot]!
      if (!use.targets(state, seat).some((target) => sameAim(target, action.at))) return refused('It cannot be used on that.')
      return allowed(resolveUse(answered, seat, pending.tarot, action.at))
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
  if (step.type === 'auction') return isAuctionAction(action) ? inAuction(state, action) : refused('The auction is going on.')
  if (step.type === 'settled' && action.type === 'seen') return allowed(stepDone(state, seat))
  if (step.type === 'pack' && action.type === 'unpack') {
    const { options = [], count, pack } = step
    const { keep } = action
    if (keep.length !== count || new Set(keep).size !== count || !keep.every((at) => options[at])) return refused(`Pick ${count} of them.`)
    const kept = keep.map((at) => options[at])
    return allowed(stepDone(note(unpack(state, seat, kept), { type: 'unpacked', seat, pack, kept }), seat))
  }
  if (step.type === 'takeBack' && action.type === 'takeBack') {
    const back = player.lost.find(({ key }) => key === action.card)
    if (!back) return refused('That card is not in your discard pile.')
    if (!comesUp(step, back)) return refused('Pick one of the cards you were shown.')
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
  return step.type === 'arrange' ? arrange(state, step, action) : refused('Something else comes first.')
}

function arrange(state: WarotState, step: Extract<Step, { type: 'arrange' }>, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  const player = state.players[seat]
  const { options, attaching } = step
  const { most } = settingsOf(state)
  const attachingNow = (now: Attaching | null) => withPlayer(state, seat, { todo: [{ ...step, attaching: now }, ...player.todo.slice(1)] })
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
    case 'pick': {
      if (!options) return refused('You have taken a card already.')
      const offer = options[action.option]
      if (!offer) return refused('Pick one of the cards.')
      const next = take(state, seat, offer)
      // After a Tarot there may be nothing left to decide.
      return allowed('tarot' in offer && isSettled(next.players[seat], settingsOf(state)) ? stepDone(next, seat) : next)
    }
    case 'attach': {
      const started = startAttaching(player, action.perk, action.tarot, action.slot)
      return typeof started === 'string' ? refused(started) : goOn(started)
    }
    case 'deletePerk':
      return deletePerk(state, seat, action.perk)
    case 'deleteTarot':
      return deleteTarot(state, seat, action.tarot)
    case 'ready':
      if (options) return refused('Take a card first.')
      return player.tarots.length > most ? refused(most === 1 ? 'You can only keep one Tarot.' : `You can only keep ${most} Tarots.`) : allowed(stepDone(state, seat))
    default:
      return refused('You are still arranging your perks.')
  }
}

function applyAction(state: WarotState, action: WarotAction): Outcome<WarotState> {
  const result = act(state, action)
  if (!result.ok) return result
  const next = goOn(result.state)
  // Both want it to be a draw. If something is being shown or answered, that comes first.
  const isDraw = next.phase === 'playing' && !next.pending && next.players.every(({ asksDraw }) => asksDraw)
  return allowed(isDraw ? endRound(next, null, 'asked') : next)
}

function act(state: WarotState, action: WarotAction): Outcome<WarotState> {
  if (action.type === 'nextRound') {
    if (state.phase === 'roundEnd') return allowed(betweenRounds(state))
    // Nobody has anything to choose before the first round.
    return state.phase === 'between' && busyBetween(state).length === 0 ? allowed(deal(state)) : refused('The round is not over.')
  }
  const { seat } = action
  if (state.phase === 'roundEnd' || state.phase === 'gameOver') return refused('The round is over.')
  if (action.type === 'askDraw') {
    if (state.phase !== 'playing') return refused('Not before the round has begun.')
    if (state.players[seat].asksDraw === action.on) return refused('Nothing would change.')
    return allowed(note(withPlayer(state, seat, { asksDraw: action.on }), { type: 'askedDraw', seat, on: action.on }))
  }
  if (!waitingFor(state).includes(seat)) return refused(state.phase === 'playing' || state.auction?.stage === 'bidding' ? 'It is not your turn.' : 'The other player is not ready yet.')
  if (state.pending) return answer(state, state.pending, action)
  if (state.phase === 'between') return between(state, state.players[seat].todo[0], action)
  if (state.phase === 'arming') {
    if (action.type !== 'arm') return refused('Choose your War items first.')
    const armed = arm(state, seat, action.items)
    return armed.ok && waitingFor(armed.state).length === 0 ? allowed(beginPlacing(armed.state)) : armed
  }
  if (state.phase === 'playing' && endsTurn(state, action) && action.type !== 'attack' && forced(state, seat).length > 0) return refused('An enraged card has to attack.')
  if (action.type === 'play') return play(state, action)
  if (action.type === 'placeRest') return placeRest(state, seat)
  if (state.phase === 'placing') return refused('Put down your opening cards first.')
  switch (action.type) {
    case 'draw':
      return draw(state, seat)
    case 'attack': {
      const rival = state.players[other(seat)]
      if (rival.lanes[action.target] && !openLanes(rival).includes(action.target)) return refused('Only the card that taunts can be attacked.')
      const raging = forced(state, seat)
      if (raging.length > 0 && !raging.includes(action.lane)) return refused('An enraged card has to attack.')
      const fought = attack(state, { seat, lane: action.lane, target: action.target })
      return fought.ok ? allowed(thenEndTurn(fought.state)) : fought
    }
    case 'crack':
      return crack(state, action)
    case 'pass':
      return turnActions(state, seat).some((one) => endsTurn(state, one)) ? refused('There is something you can do.') : allowed(thenEndTurn(state))
    case 'cast':
      return cast(state, seat, action.tome, action)
    case 'morph':
      return morph(state, seat, action.card)
    case 'useHand':
      return useHand(state, action)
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
      case 'choice':
        return [...pending.options, ...(pending.canSkip ? [null] : [])].map((at) => ({ type: 'choose', seat, at }))
      case 'aim':
        return [...USES[pending.tarot]!.targets(state, seat).map((at): WarotAction => ({ type: 'aim', seat, at })), { type: 'cancel', seat }]
      default:
        return [{ type: 'seen', seat }]
    }
  }
  if (state.phase === 'between') return stepActions(state, seat, player.todo[0])

  if (state.phase === 'arming') return armings(state, seat)
  if (state.phase === 'placing') return playsOf(player, seat)
  const actions = turnActions(state, seat)
  // With a card that has to attack, nothing else can take the turn. With nothing at all to do, the turn can be given up.
  const raging = forced(state, seat)
  if (raging.length > 0) return actions.filter((action) => !endsTurn(state, action) || (action.type === 'attack' && raging.includes(action.lane)))
  return actions.some((action) => endsTurn(state, action)) ? actions : [...actions, { type: 'pass', seat }]
}

const playsOf = ({ hand, lanes }: Player, seat: Seat): WarotAction[] =>
  lanes.flatMap((held, lane) => (held ? [] : hand.filter((one) => !isWinded(one)).map(({ key }): WarotAction => ({ type: 'play', seat, card: key, lane }))))

/** Every way to play no War item or one. Several are played by putting those together. */
function armings(state: WarotState, seat: Seat): WarotAction[] {
  return [[], ...allChoices(state, seat).map((choice) => [choice])].map((items) => ({ type: 'arm', seat, items }))
}

/** The lanes of cards that have to attack in this turn. */
export function forced(state: WarotState, seat: Seat): Lane[] {
  const { lanes } = state.players[seat]
  if (openLanes(state.players[other(seat)]).length === 0) return []
  return filled({ lanes }).filter((lane) => {
    const held = lanes[lane]!
    return !isJoker(held.card) && !isFrozen(held) && held.marks?.effects?.some(({ forces, turns }) => forces && turns === 1)
  })
}
/** Whether something takes the turn. What a Tarot does is known before it is aimed. */
function endsTurn(state: WarotState, action: WarotAction): boolean {
  switch (action.type) {
    case 'draw': case 'play': case 'attack': case 'crack':
      return true
    case 'useAbility':
      return state.players[action.seat].lanes[action.lane] !== null && action.ability in ABILITIES && takesTurn(state, action.seat, action.lane, action.ability)
    case 'useHand': {
      const held = state.players[action.seat].hand.find(({ key }) => key === action.card)
      const perk = held && handPerk(state, action.seat, held)
      return perk ? HAND_USES[PERKS[perk.id].handUse!].takesTurn : false
    }
    case 'useTarot':
      return USES[action.tarot]?.endsTurn === true
    default:
      return false
  }
}
/** A card breaks the ice around another one of the same side. That is an attack, and takes the turn. */
function crack(state: WarotState, { seat, lane, target }: Move<'crack'>): Outcome<WarotState> {
  const { lanes } = state.players[seat]
  const [mine, frozen] = [lanes[lane], lanes[target]]
  if (!mine || !frozen || lane === target || !isFrozen(frozen)) return refused('There is no ice to break.')
  if (isFrozen(mine)) return refused('It is frozen.')
  const free = struck(gain(withLane(state, seat, target, thaw(frozen)), seat, 'red'), seat)
  return allowed(thenEndTurn(note(free, { type: 'cracked', seat, lane, target })))
}

/** Everything that can be done in a turn, whoever has to do what. */
function turnActions(state: WarotState, seat: Seat): WarotAction[] {
  const player = state.players[seat]
  const { hand, lanes, deck } = player
  const targets = openLanes(state.players[other(seat)])
  const mine = lanes.flatMap((held, lane) => (held ? [{ held, lane }] : []))
  const free = mine.filter(({ held }) => !isFrozen(held))
  return [
    ...(deck.length > 0 ? [{ type: 'draw' as const, seat }] : []),
    ...playsOf(player, seat),
    ...free.flatMap(({ lane }) => targets.map((target): WarotAction => ({ type: 'attack', seat, lane, target }))),
    ...mine.filter(({ held }) => isFrozen(held)).flatMap(({ lane: target }) => free.map(({ lane }): WarotAction => ({ type: 'crack', seat, lane, target }))),
    ...(player.slots ?? []).flatMap((tome) => (tome ? castsOf(state, seat, tome).map((at): WarotAction => ({ type: 'cast', seat, tome, ...at })) : [])),
    ...(morphProblem(state, seat) === null ? hand.map(({ key }): WarotAction => ({ type: 'morph', seat, card: key })) : []),
    ...mine.flatMap(({ held, lane }) =>
      abilitiesOf(player, held)
        .filter((ability) => abilityProblem(state, seat, lane, ability) === null)
        .map((ability): WarotAction => ({ type: 'useAbility', seat, lane, ability })),
    ),
    ...hand
      .filter((held) => handProblem(state, seat, held) === null)
      .flatMap((held) => HAND_USES[PERKS[handPerk(state, seat, held)!.id].handUse!].lanes(state, seat).map((lane): WarotAction => ({ type: 'useHand', seat, card: held.key, lane }))),
    ...player.tarots.filter(({ id }) => useProblem(state, seat, id) === null).map(({ id }): WarotAction => ({ type: 'useTarot', seat, tarot: id })),
    { type: 'askDraw', seat, on: !player.asksDraw },
  ]
}

function stepActions(state: WarotState, seat: Seat, step: Step): WarotAction[] {
  const player = state.players[seat]
  switch (step.type) {
    case 'takeBack':
      return player.lost.filter((held) => comesUp(step, held)).map(({ key }) => ({ type: 'takeBack', seat, card: key }))
    case 'judge':
      return [...state.players[other(seat)].deck.slice(0, JUDGED).map(({ key }) => key), null].map((card) => ({ type: 'judge', seat, card }))
    case 'auction':
      return auctionActions(state, seat)
    case 'settled':
      return [{ type: 'seen', seat }]
    case 'pack':
      return pickSome(step.options?.length ?? 0, step.count).map((keep) => ({ type: 'unpack', seat, keep }))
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
      const options = step.options ?? []
      const loose = [...options.flatMap((offer) => ('perk' in offer ? [offer.perk] : [])), ...player.spare]
      return [
        ...options.map((_, option): WarotAction => ({ type: 'pick', seat, option })),
        ...loose.flatMap((perk) =>
          player.tarots.flatMap(({ id }) =>
            slotsOf(id).flatMap((_, i): WarotAction[] => (fits(perk.id, id, i) ? [{ type: 'attach', seat, perk: perk.key, tarot: id, slot: i }] : [])),
          ),
        ),
        ...perks.map(({ key }): WarotAction => ({ type: 'deletePerk', seat, perk: key })),
        ...player.tarots.map(({ id }): WarotAction => ({ type: 'deleteTarot', seat, tarot: id })),
        ...(!step.options && player.tarots.length <= settingsOf(state).most ? [{ type: 'ready' as const, seat }] : []),
      ]
    }
  }
}

/** Every way to pick so many out of a number of things. */
const pickSome = (from: number, count: number, start = 0): number[][] =>
  count === 0 ? [[]] : Array.from({ length: Math.max(0, from - start) }, (_, i) => start + i).flatMap((one) => pickSome(from, count - 1, one + 1).map((rest) => [one, ...rest]))
const isAuctionAction = (action: WarotAction): action is AuctionAction => ['ready', 'bid', 'pass', 'spoil'].includes(action.type)

export const warot: GameRules<WarotState, WarotAction, WarotView> & Watchable<WarotState, WarotView> = {
  applyAction,
  waitingFor,
  viewFor: (state, you) => viewFor(state, you, legalActions(state, you)),
  watch: (state) => viewFor(state, WATCHER, []),
}
