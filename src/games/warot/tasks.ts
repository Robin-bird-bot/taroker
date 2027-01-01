import { isJoker, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { addEffect, giveShield, isFrozen, isHidden, isNumber, isOpen, isWinded, leaveTable, mark, strength, type Held } from './cards'
import { arrive } from './entering'
import { attack, chainOf, doom, facesOf, finish, lashOutFaces, mayShuffle, originOf, strikeTen } from './fights'
import { namedOf, perkEntry, type LogEntry, type Shown } from './log'
import { canPay, pay, type Cost } from './mana'
import { numbers } from './numbers'
import { COMMAND_COST, KNIGHT_COST } from './perks'
import { checkRound, endTurn, startTurn } from './rounds'
import {
  eachInPlay, filled, first, forTurns, laneWith, note, openLanes, other, withHeld, withLane, withPlayer,
  type Cause, type Doom, type Fight, type Lane, type Pending, type PerkId, type Task, type WarotState,
} from './state'
import type { Aim } from './uses'
import { lit, weatherTurn } from './weather'
import { PERKS as PERK_TEXTS } from '../../data'

/*
 * What still has to happen: each kind of task, looked up by name. `run` does it, or asks its player something.
 * `chosen` goes on with the answer, which is null when they skipped it.
 */

type Of<Name extends Task['do']> = Extract<Task, { do: Name }>
interface TaskRule<T extends Task> {
  run: (state: WarotState, task: T) => WarotState
  chosen?: (state: WarotState, task: T, at: Aim | null) => WarotState
}

type Choice = Extract<Pending, { type: 'choice' }>
interface Ask {
  what: Choice['what']
  on: Choice['on']
  about?: Lane | null
  options: Aim[]
  /** Cannot be skipped. */
  isFirm?: true
  shown?: Shown[]
}
/** Asks a player to pick something. When there is nothing to pick from, it is as if they skipped it. */
const ask = (state: WarotState, seat: Seat, task: Task, { what, on, about = null, options, isFirm, shown = [] }: Ask): WarotState =>
  options.length === 0 ? state : { ...state, pending: { type: 'choice', seat, what, on, about, options, canSkip: !isFirm, shown, task } }

const lanes = (list: Lane[]): Aim[] => list.map((lane) => ({ lane }))
const cards = (list: Held[]): Aim[] => list.map(({ key }) => ({ card: key }))
const laneOf = (at: Aim) => ('lane' in at ? at.lane : -1)
const keyOf = (at: Aim) => ('card' in at ? at.card : '')
export const costOf = (id: PerkId): Cost => PERK_TEXTS.find((perk) => perk.id === id)!.cost ?? {}
const isRank = (held: Held, test: (rank: Rank) => boolean) => !isJoker(held.card) && test(held.card.rank)
/** Someone attacks because a perk says so. It was checked before, so it always can. */
function sent(state: WarotState, move: Fight): WarotState {
  const fought = attack(state, move)
  return fought.ok ? fought.state : state
}

// ---- dying

/** What both players see while a Lamb is decided about. */
function shownIn(state: WarotState, cause: Cause, dooms: Doom[]): Shown[] {
  if (cause.by === 'fight') return facesOf(state, cause.move, cause.chance)
  if (cause.by === 'lash-out') return lashOutFaces(state, cause.seat, cause.target)
  return dooms.map(({ seat, lane }) => ({ seat, lane, ...namedOf(state.players[seat].lanes[lane]!), lost: false }))
}
/** The Lambs that could still die for this card. A Lamb does not die for another one. */
function lambsFor(state: WarotState, { seat, lane }: Doom, dooms: Doom[]): Lane[] {
  const row = state.players[seat].lanes
  if (row[lane]!.marks?.lamb) return []
  return filled(state.players[seat]).filter((at) => row[at]!.marks?.lamb && !dooms.some((one) => one.seat === seat && one.lane === at))
}
const die: TaskRule<Of<'die'>> = {
  run(state, task) {
    const { dooms, cause } = task
    const at = dooms.findIndex((one) => !one.asked)
    if (at < 0) {
      const chain = chainOf(state, dooms, cause)
      return chain ? doom(state, [...dooms, chain], cause) : finish(state, dooms, cause)
    }
    const options = lambsFor(state, dooms[at], dooms)
    if (options.length === 0) return decided(state, task, null)
    return ask(state, dooms[at].seat, task, { what: 'lamb', on: 'mine', about: dooms[at].lane, options: lanes(options), shown: shownIn(state, cause, dooms) })
  },
  chosen: (state, task, at) => decided(state, task, at && laneOf(at)),
}
/** Someone has said which Lamb dies for the first card that was not asked about, or that none does. */
function decided(state: WarotState, { dooms, cause }: Of<'die'>, lamb: Lane | null): WarotState {
  const now = dooms.findIndex((one) => !one.asked)
  const next = dooms.map((one, i): Doom => {
    if (i !== now) return one
    return lamb === null ? { ...one, asked: true } : { seat: one.seat, lane: lamb, color: one.color, asked: true, instead: one.lane }
  })
  return doom(state, next, cause)
}

const counter: TaskRule<Of<'counter'>> = {
  run(state, task) {
    const { seat, lane, ghost } = task
    const shown: Shown[] = [{ seat, lane: 'dead', ...namedOf(ghost.held), lost: true, numbers: ghost.numbers }]
    return ask(state, seat, task, { what: 'counter', on: 'theirs', about: lane, options: lanes(openLanes(state.players[other(seat)])), shown })
  },
  chosen: (state, { seat, ghost }, at) => (at ? sent(state, { seat, lane: 'dead', target: laneOf(at), ghost }) : state),
}
const backup: TaskRule<Of<'backup'>> = {
  run: (state, task) => {
    const { hand, lanes: row } = state.players[task.seat]
    return row[task.lane] ? state : ask(state, task.seat, task, { what: 'backup', on: 'hand', about: task.lane, options: cards(hand.filter((held) => !isWinded(held))) })
  },
  chosen(state, { seat, lane, perk }, at) {
    if (!at) return state
    const { hand } = state.players[seat]
    const held = hand.find(({ key }) => key === keyOf(at))!
    const down = withLane(withPlayer(state, seat, { hand: hand.filter((other) => other !== held) }), seat, lane, held)
    return arrive(note(down, perkEntry(seat, perk, null, { lane, cards: [namedOf(held)] })), seat, lane)
  },
}
const knight: TaskRule<Of<'knight'>> = {
  run(state, task) {
    const { hand, mana } = state.players[task.seat]
    const able = hand.filter((held) => isRank(held, (rank) => ['8', '9', '10'].includes(rank)))
    return canPay(mana, KNIGHT_COST) ? ask(state, task.seat, task, { what: 'knight', on: 'hand', options: cards(able) }) : state
  },
  chosen(state, { seat, perk }, at) {
    if (!at) return state
    const held = state.players[seat].hand.find(({ key }) => key === keyOf(at))!
    if (isJoker(held.card)) return state
    const queen = { suit: held.card.suit, rank: 'Q' as const }
    const next = withHeld(pay(state, seat, KNIGHT_COST), seat, held.key, (old) => ({ ...mark(old, { was: old.marks?.was ?? old.card }), card: queen }))
    return note(next, perkEntry(seat, perk, null, { cards: [namedOf(held), { ...namedOf(held), card: queen }] }))
  },
}

// ---- put in play

const bodyguard: TaskRule<Of<'bodyguard' | 'demoralizing'>> = {
  run(state, task) {
    const { seat, key } = task
    const options = filled(state.players[seat]).filter((lane) => state.players[seat].lanes[lane]!.key !== key)
    if (options.length === 1 && laneWith(state, seat, key) !== null) return guarded(state, task, options[0])
    return laneWith(state, seat, key) === null ? state : ask(state, seat, task, { what: 'bodyguard', on: 'mine', about: laneWith(state, seat, key), options: lanes(options), isFirm: true })
  },
  chosen: (state, task, at) => (at ? guarded(state, task, laneOf(at)) : state),
}
function guarded(state: WarotState, { seat, key, perk }: Of<'bodyguard' | 'demoralizing'>, lane: Lane): WarotState {
  const held = state.players[seat].lanes[lane]!
  const guard = state.players[seat].lanes[laneWith(state, seat, key)!]!
  return note(withLane(state, seat, lane, giveShield(held, 5, originOf(perk, guard, seat))), perkEntry(seat, perk, guard, { lane, cards: [namedOf(held)], amount: 5 }))
}
const demoralizing: TaskRule<Of<'bodyguard' | 'demoralizing'>> = {
  run(state, { seat, key, perk }) {
    const them = other(seat)
    const lane = laneWith(state, seat, key)
    if (lane === null || filled(state.players[them]).length === 0) return state
    const queen = state.players[seat].lanes[lane]!
    const next = eachInPlay(state, them, (held) => addEffect(held, { ...originOf(perk, queen, seat), attack: -3, defense: 0, turns: forTurns(state, them, 2) }))
    return note(next, perkEntry(seat, perk, queen, { amount: -3 }))
  },
}

// ---- after an attack

const relentless: TaskRule<Of<'relentless'>> = {
  run(state, task) {
    const about = laneWith(state, task.seat, task.key)
    if (about === null || isFrozen(state.players[task.seat].lanes[about]!)) return state
    return ask(state, task.seat, task, { what: 'relentless', on: 'theirs', about, options: lanes(openLanes(state.players[other(task.seat)])) })
  },
  chosen: (state, { seat, key }, at) => (at ? sent(state, { seat, lane: laneWith(state, seat, key)!, target: laneOf(at) }) : state),
}
/** First which number card, then which target. It is paid for with the second. */
const commander: TaskRule<Of<'commander'>> = {
  run(state, task) {
    const { seat, first: aimedAt, sent: soldier } = task
    const [me, rival] = [state.players[seat], state.players[other(seat)]]
    const targets = openLanes(rival).filter((lane) => rival.lanes[lane]!.key !== aimedAt)
    if (soldier !== undefined) return ask(state, seat, task, { what: 'commander', on: 'theirs', about: soldier, options: lanes(targets) })
    const soldiers = filled(me).filter((lane) => isRank(me.lanes[lane]!, isNumber) && !isFrozen(me.lanes[lane]!))
    if (!canPay(me.mana, COMMAND_COST) || targets.length === 0) return state
    return ask(state, seat, task, { what: 'commander', on: 'mine', options: lanes(soldiers) })
  },
  chosen(state, task, at) {
    if (!at) return state
    if (task.sent === undefined) return first(state, { ...task, sent: laneOf(at) })
    const { hand, lanes: row, lost, deck } = state.players[task.seat]
    const jack = [...row, ...lost, ...hand, ...deck].find((held) => held?.key === task.jack) ?? null
    const told = note(pay(state, task.seat, COMMAND_COST), perkEntry(task.seat, task.perk, jack, { lane: task.sent, cards: [namedOf(row[task.sent]!)] }))
    return sent(told, { seat: task.seat, lane: task.sent, target: laneOf(at) })
  },
}
const chariot: TaskRule<Of<'chariot'>> = {
  run: (state, { seat }) => (mayShuffle(state, seat) ? { ...state, pending: { type: 'shuffle', seat } } : state),
}

// ---- cards that are used

/** Asks for a card in the hand. Cancelling costs nothing, and the turn goes on. */
const fromHand = (what: 'shapeshifter' | 'devouring', able: (held: Held) => boolean) => (state: WarotState, task: Of<'shapeshifter' | 'devouring'>) =>
  ask(state, task.seat, task, { what, on: 'hand', about: task.lane, options: cards(state.players[task.seat].hand.filter(able)) })

const shapeshifter: TaskRule<Of<'shapeshifter' | 'devouring'>> = {
  run: fromHand('shapeshifter', ({ card }) => !isJoker(card)),
  chosen(state, { seat, lane, perk }, at) {
    if (!at) return { ...state, tasks: [] }
    const { lanes: row, hand } = state.players[seat]
    const held = row[lane]!
    const { card } = hand.find(({ key }) => key === keyOf(at))!
    const next = withLane(pay(state, seat, costOf('shapeshifter')), seat, lane, {
      ...mark(held, { was: held.marks?.was ?? held.card, copyFor: forTurns(state, seat, 2) }), card,
    })
    return note(next, perkEntry(seat, perk, null, { lane, cards: [namedOf(held), { ...namedOf(held), card }] }))
  },
}
const devouring: TaskRule<Of<'shapeshifter' | 'devouring'>> = {
  run: fromHand('devouring', () => true),
  chosen(state, { seat, lane, perk }, at) {
    if (!at) return state
    const { hand, lost, lanes: row, used } = state.players[seat]
    const eaten = hand.find(({ key }) => key === keyOf(at))!
    // Its own strength, without its perk or anything else.
    const amount = isJoker(eaten.card) ? 1 : Math.ceil(strength(eaten.card.rank) / 2)
    const paid = withPlayer(pay(state, seat, costOf('devouring')), seat, {
      hand: hand.filter((held) => held !== eaten), lost: [...lost, leaveTable(eaten)], used: [...used, 'devouring'],
    })
    const next = withLane(paid, seat, lane, addEffect(row[lane]!, { ...originOf(perk, row[lane]!, seat), attack: amount, defense: amount }))
    return note(next, perkEntry(seat, perk, row[lane], { lane, cards: [namedOf(eaten)], amount }))
  },
}
const organize: TaskRule<Of<'organize'>> = {
  run(state, { seat, cards: [next, ...rest] }) {
    if (!next) return state
    const later = first(state, { do: 'organize', seat, cards: rest })
    // A card that died on the way does not attack any more, and neither does the one that took its place.
    const mine = state.players[seat].lanes[next.lane]
    const isReady = mine?.key === next.key && !isFrozen(mine) && state.players[other(seat)].lanes[next.lane]
    return isReady ? sent(later, { seat, lane: next.lane, target: next.lane, ordered: true }) : later
  },
}
const intel: TaskRule<Of<'intel'>> = {
  run(state, task) {
    const them = state.players[other(task.seat)]
    const unknown = filled(them).filter((lane) => !isHidden(them.lanes[lane]!) && !isOpen(them.lanes[lane]!))
    return ask(state, task.seat, task, { what: 'intel', on: 'theirs', options: lanes(unknown) })
  },
  chosen(state, { seat, perk }, at) {
    if (!at) return state
    const [them, lane] = [other(seat), laneOf(at)]
    const held = state.players[them].lanes[lane]!
    const shown: Shown[] = [{ seat: them, lane, card: held.card, lost: false, numbers: numbers(state.players, them, held, lane) }]
    return { ...note(state, perkEntry(seat, perk, null)), pending: { type: 'look', seats: [seat], why: 'intel', shown } }
  },
}
/** It hits every card of the other player at the same time, and is gone. It was not killed by anything. */
const timeBomb: TaskRule<Of<'time-bomb'>> = {
  run(state, { seat, key }) {
    const lane = laneWith(state, seat, key)
    if (lane === null) return state
    const held = state.players[seat].lanes[lane]!
    const them = other(seat)
    const perk = held.marks!.bomb!
    let next = withPlayer(withLane(state, seat, lane, null), seat, { lost: [...state.players[seat].lost, leaveTable(held)] })
    const shields: Extract<LogEntry, { type: 'bomb' }>['shields'] = []
    const dooms: Doom[] = []
    for (const at of filled(next.players[them])) {
      const hit = strikeTen(next, them, at)
      if (hit.shield) shields.push({ lane: at, ...hit.shield })
      if (hit.dies) dooms.push({ seat: them, lane: at, color: 'blue' })
      next = hit.state
    }
    next = note(next, { type: 'bomb', seat, perk, lane, card: namedOf(held), shields })
    return dooms.length > 0 ? doom(next, dooms, { by: 'bomb', seat, perk }) : next
  },
}

// ---- spells and the weather

/** Mind Control: two cards of one player fight. Nobody gets mana, and the same colour kills both. */
const controlled: TaskRule<Of<'controlled'>> = {
  run: (state, { seat, lane, target }) => (state.players[seat].lanes[lane] && state.players[seat].lanes[target] ? sent(state, { seat, lane, target, own: true }) : state),
}
/** Their last card was blown away, so they put down another one at once. Without one the round is over. */
const refill: TaskRule<Of<'refill'>> = {
  run(state, task) {
    const able = state.players[task.seat].hand.filter((held) => !isWinded(held))
    return ask(state, task.seat, task, { what: 'windbolt', on: 'hand', about: task.lane, options: cards(able), isFirm: true })
  },
  chosen(state, { seat, lane }, at) {
    const { hand } = state.players[seat]
    const held = hand.find(({ key }) => key === keyOf(at!))!
    const down = withLane(withPlayer(state, seat, { hand: hand.filter((other) => other !== held) }), seat, lane, held)
    return arrive(note(down, { type: 'play', seat, lane, card: held.card, ...(isOpen(held) && { open: true }) }), seat, lane)
  },
}

const TASKS: { [Name in Task['do']]: TaskRule<Extract<Task, { do: Name }>> } = {
  die, counter, backup, knight, bodyguard, demoralizing, relentless, commander, chariot,
  shapeshifter, devouring, organize, intel, 'time-bomb': timeBomb, controlled, refill,
  weather: { run: (state, { first: isFirst }) => weatherTurn(state, isFirst === true) },
  firstTurn: { run: (state) => startTurn(state, state.turn) },
  endTurn: { run: (state) => endTurn(state) },
  nextTurn: { run: (state) => startTurn(state, state.turn) },
  checkRound: { run: (state) => checkRound(state) ?? state },
}

/** Does what still has to happen, until something has to be answered or there is nothing left. */
export function goOn(state: WarotState): WarotState {
  let next = lit(state)
  while (!next.pending && next.phase === 'playing' && next.tasks.length > 0) {
    const [task, ...tasks] = next.tasks
    next = lit((TASKS[task.do] as TaskRule<Task>).run({ ...next, tasks }, task))
  }
  return next
}
/** Goes on with what a player picked. */
export const answerChoice = (state: WarotState, { task }: Choice, at: Aim | null): WarotState =>
  (TASKS[task.do] as TaskRule<Task>).chosen!({ ...state, pending: null }, task, at)
