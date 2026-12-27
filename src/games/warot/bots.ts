import { cardId, everyPlayingCard, isJoker, type PlayingCard } from '../../engine/cards'
import { random, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { fight } from './cards'
import { createGame, warot, type WarotAction, type WarotView } from './rules'
import { other, type Lane, type WarotState } from './state'

/**
 * How well a bot remembers a card it has seen: the chance that it still knows it after each of its own turns.
 * 1 never forgets, 0 forgets at once.
 */
export const RECALL = 0.85

/**
 * What a bot keeps in its head. It is not part of the game state, because that is what other players' views
 * are made from. It is plain data, so it can be saved next to the game.
 */
export interface Memory {
  seed: Seed
  /** The other player's cards in play that it still remembers, by lane. */
  known: Record<Lane, PlayingCard>
  /** How much of the log it has read. */
  read: number
}

export const newMemory = (seed: Seed): Memory => ({ seed, known: {}, read: 0 })

/** Takes in what just happened. Call it for every new view, so the bot sees each card that is shown. */
export function watch(memory: Memory, view: WarotView, recall = RECALL): Memory {
  const them = other(view.you)
  const known = { ...memory.known }
  let { seed } = memory
  for (const entry of view.log.slice(memory.read)) {
    if (entry.type === 'round') for (const lane of Object.keys(known)) delete known[+lane]
    // Whatever the other player used is not what it was, or is gone.
    if (entry.type === 'ability' && entry.seat === them) delete known[entry.lane]
    if ((entry.type === 'play' || entry.type === 'draw' || entry.type === 'attack' || entry.type === 'ability') && entry.seat === view.you) {
      for (const lane of Object.keys(known)) {
        let chance: number
        ;[chance, seed] = random(seed)
        if (chance >= recall) delete known[+lane]
      }
    }
  }
  if (view.pending && 'shown' in view.pending) {
    for (const { seat, lane, card, lost } of view.pending.shown) if (seat === them && !lost) known[lane] = card
  }
  view.players[them].lanes.forEach((held, lane) => {
    if (!held) delete known[lane]
    else if (held.card) known[lane] = held.card
  })
  return { seed, known, read: view.log.length }
}

const EVERY = everyPlayingCard()
const share = (mine: PlayingCard, result: 'attacker' | 'tie') =>
  EVERY.filter((theirs) => cardId(theirs) !== cardId(mine) && fight(mine, theirs) === result).length / (EVERY.length - 1)
/** How often each card beats, or ties with, one it knows nothing about. */
const ODDS = new Map(EVERY.map((card) => [cardId(card), { win: share(card, 'attacker'), tie: share(card, 'tie') }]))
const oddsOf = (card: PlayingCard) => ODDS.get(cardId(card))!
/** What a card is worth keeping for. A Joker is weak in a fight but useful. */
const worth = (card: PlayingCard) => (isJoker(card) ? 0.35 : 0.15 + oddsOf(card).win)
/** What a card is worth putting down. A 2 or a Joker does more by being used than by fighting. */
const promise = (card: PlayingCard) => (isJoker(card) || card.rank === '2' ? 0.5 : worth(card))
const AVERAGE = EVERY.reduce((sum, card) => sum + worth(card), 0) / EVERY.length

/**
 * One simple style: weigh up every move it is allowed to make and take the best, with a little guesswork.
 * It only gets its own view and its own memory.
 */
export function chooseMove(view: WarotView, memory: Memory): { action: WarotAction; memory: Memory } {
  const { actions, pending, you } = view
  if (actions.length === 0) throw new Error('This bot has nothing to do.')
  const me = view.players[you]
  const them = view.players[other(you)]
  const mine = me.lanes.flatMap((held) => (held?.card ? [held.card] : []))
  const theirs = them.lanes.filter(Boolean).length
  const cardAt = (lane: Lane) => me.lanes[lane]!.card!
  const inHand = (key: string) => view.hand.find((held) => held.key === key)!.card
  const isLast = mine.length === 1

  const score = (action: WarotAction): number => {
    switch (action.type) {
      case 'play': {
        const card = inHand(action.card)
        // Opening: something good, but not all the best ones. A lost round loses the hand too.
        if (view.phase === 'placing') return promise(card)
        return 0.12 + promise(card) * 0.25 + (isLast ? 0.35 : 0) + (view.hand.length > 5 ? 0.1 : 0)
      }
      case 'draw':
        return view.hand.length === 0 ? 0.3 : view.hand.length < 4 ? 0.16 : 0.02
      case 'attack': {
        const card = cardAt(action.lane)
        const known = memory.known[action.target]
        const result = known && fight(card, known)
        const { win, tie } = known ? { win: result === 'attacker' ? 1 : 0, tie: result === 'tie' ? 1 : 0 } : oddsOf(card)
        const gain = (known ? worth(known) : AVERAGE) + (theirs === 1 ? 1.5 : 0)
        const cost = worth(card) + (isLast ? 1.5 : 0)
        return win * gain - (1 - win - tie) * cost
      }
      case 'useAbility': {
        const card = cardAt(action.lane)
        if (isJoker(card)) {
          const unknown = them.lanes.filter((held, lane) => held && !memory.known[lane]).length
          return isLast ? -2 : unknown * 0.12
        }
        return card.rank === '2' ? 0.28 : 0.1
      }
      case 'tie': {
        const after = { mine: mine.length - 1, theirs: theirs - 1 }
        if (action.choice === 'stay') return 0
        if (after.theirs === 0 && after.mine > 0) return 3
        // With nothing left to draw or play, the same two cards could tie for ever.
        if (me.cardsInDeck + view.hand.length === 0) return 1
        if (after.mine === 0) return -3
        return pending?.type === 'tie' ? AVERAGE - worth(pending.shown[0].card) : 0
      }
      case 'first':
        return action.first === you ? 1 : 0
      default:
        return 0
    }
  }

  let { seed } = memory
  const guess = view.phase === 'placing' ? 0.5 : 0.08
  let best = { action: actions[0], score: -Infinity }
  for (const action of actions) {
    let luck: number
    ;[luck, seed] = random(seed)
    const total = score(action) + luck * guess
    if (total > best.score) best = { action, score: total }
  }
  return { action: best.action, memory: { ...memory, seed } }
}

/** Plays a whole game with a bot in both seats. Used to check that games always finish. */
export function playBotGame(seed: Seed, onState?: (state: WarotState) => void): WarotState {
  let state = createGame(['Bot 1', 'Bot 2'], seed)
  let memories: Memory[] = [newMemory(seed + 1), newMemory(seed + 2)]
  for (let step = 0; step < 20_000; step++) {
    onState?.(state)
    if (state.phase === 'gameOver') return state
    memories = memories.map((memory, seat) => watch(memory, warot.viewFor(state, seat)))
    const [seat] = warot.waitingFor(state) as (Seat | undefined)[]
    let action: WarotAction = { type: 'nextRound' }
    if (seat !== undefined) {
      const chosen = chooseMove(warot.viewFor(state, seat), memories[seat])
      memories[seat] = chosen.memory
      action = chosen.action
    }
    const result = warot.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason}`)
    state = result.state
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
