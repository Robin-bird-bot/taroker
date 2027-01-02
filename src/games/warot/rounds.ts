import { isJoker } from '../../engine/cards'
import { once } from '../../engine/facts'
import { drawTo } from '../../engine/piles'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { AUCTION_STEPS, busyAt, gapOf, isAtAuction, isAuctionDay, openAuction, payDay } from './auction'
import { isFrozen, isWinded, itself, mark, plain, turnBack, type Held } from './cards'
import { planOf } from './fights'
import { goodsOf, itemText, pickOne, withGoods } from './goods'
import { lanesFrom, startArming, turnOver } from './items'
import { NO_MANA } from './mana'
import { changedBy, numbers } from './numbers'
import { firstTarots, offers } from './picks'
import { settingsOf, startsWithTarot, type WarotSettings } from './settings'
import { dealSlots } from './spells'
import {
  eachInPlay, filled, first, inPlay, LANES, note, OPENING_CARDS, other, QUIET_TURNS, STEPS, TAROT_IDS, withPlayer,
  type Player, type Step, type TarotId, type WarotState,
} from './state'
import { choicesOf, TAROTS, type TarotEffect } from './tarots'
import { openPack } from './wares'
import { groundOf, smokeTurn } from './weather'

const lanesFor = (player: Player) => LANES + player.tarots.reduce((sum, { id }) => sum + (TAROTS[id].lanes ?? 0), 0) + lanesFrom(player)
const emptyLanes = (player: Player) => Array.from({ length: lanesFor(player) }, () => null)

/** Lets every Tarot of a player do what it does at this moment, always in the same order. */
function eachTarot(state: WarotState, seat: Seat, moment: 'roundStarts' | 'turnStarts'): WarotState {
  const owned = new Set<TarotId>(state.players[seat].tarots.map(({ id }) => id))
  return TAROT_IDS.filter((id) => owned.has(id)).reduce((next, id) => (TAROTS[id] as TarotEffect)[moment]?.(next, seat) ?? next, state)
}

/** How many cards a player still has, wherever they are. */
export const cardsLeft = ({ deck, hand, lanes }: Player) => deck.length + hand.length + inPlay({ lanes }).length

/** Every banner has one round less to hang. */
function banners(state: WarotState, seat: Seat): WarotState {
  const { banners: now } = goodsOf(state.players[seat])
  if (now.length === 0) return state
  const [down, up] = [now.filter(({ rounds }) => rounds <= 1), now.filter(({ rounds }) => rounds > 1)]
  return note(withGoods(state, seat, { banners: up.map(({ id, rounds }) => ({ id, rounds: rounds - 1 })) }), ...down.map(({ id }) => ({ type: 'banner' as const, seat, item: id })))
}

/**
 * Starts a round: both fill their hand and get some of their spells. If one of them has War items, both choose some at
 * the same time. Then both put down their opening cards. `turn` says who goes first, and `isPicked` that somebody chose that.
 */
export function deal({ before: _, auction: __, ...state }: WarotState, isPicked = false): WarotState {
  const players = state.players.map((player): Player => {
    // After a draw they agreed on, there are still cards in the hand.
    const { hand, pile } = drawTo(settingsOf(state).hand, player.hand, player.deck.map(itself))
    return {
      ...player, hand, deck: pile, lost: player.lost.map(plain), lanes: emptyLanes(player),
      mana: NO_MANA, tower: null, used: [], begun: false, rally: null, asksDraw: false, todo: [],
    }
  })
  const round = state.round + 1
  const next = note(
    { ...state, players, round, phase: 'placing', opening: [0, 0], pending: null, tasks: [], quiet: 0, winner: null, had: state.players.map(cardsLeft) },
    { type: 'round', round, first: state.turn, ...(!isPicked && { coin: true }) },
  )
  const armed = startArming([0, 1].reduce((now, seat) => dealSlots(banners(now, seat), seat), next))
  return armed.phase === 'arming' ? armed : beginPlacing(armed)
}
/** The War items are turned over. Then the Tarots do what they do at the start of a round, unless one of them has been put to sleep, and both put down their opening cards. */
export function beginPlacing(state: WarotState): WarotState {
  const turned = turnOver(state)
  const players = turned.players.map((player) => ({ ...player, lanes: emptyLanes(player) }))
  const next: WarotState = { ...turned, players, phase: 'placing', opening: players.map(({ hand }) => Math.min(OPENING_CARDS, hand.length)) }
  return [0, 1].reduce((now, seat) => eachTarot(now, seat, 'roundStarts'), next)
}

/** The first turn of a round is a turn like any other, except that no card has waited in the hand for a turn yet. */
export function startTurn(state: WarotState, seat: Seat): WarotState {
  const player = state.players[seat]
  const { hand, begun, rally } = player
  const waited = (held: Held) => (begun ? changedBy(player, held, 'turnInHand') : held)
  let next = note({ ...state, turn: seat }, { type: 'turn', seat })
  next = markByScent(next, seat)
  next = withPlayer(next, seat, { used: [], begun: true, hand: hand.map(waited), rally: rally && { ...rally, now: true } })
  next = eachTarot(eachInPlay(next, seat, (held) => changedBy(player, held, 'turnInPlay')), seat, 'turnStarts')
  // Time Bombs go off before anything else. That can end the round.
  const bombs = inPlay(next.players[seat]).filter(({ marks }) => marks?.bomb)
  return bombs.length > 0 ? first(next, ...bombs.map(({ key }) => ({ do: 'time-bomb' as const, seat, key })), { do: 'checkRound' }) : next
}

/** Aroma marks the rival card with the most defense. That is no secret, but what the card is stays one. */
function markByScent(state: WarotState, seat: Seat): WarotState {
  if (!planOf(state.players[seat], 'aroma')) return state
  const them = other(seat)
  const cards = filled(state.players[them]).map((lane) => {
    const held = state.players[them].lanes[lane]!
    return { key: held.key, defense: numbers(state.players, them, held, lane)?.defense ?? 0 }
  })
  const most = Math.max(...cards.map(({ defense }) => defense))
  if (cards.length === 0) return withPlayer(state, seat, { scent: undefined })
  const [{ key }, seed] = pickOne(cards.filter(({ defense }) => defense === most), state.seed)
  return withPlayer({ ...state, seed }, seat, { scent: key })
}

const oneLess = (turns: number | undefined) => (turns !== undefined && turns > 1 ? turns - 1 : undefined)
/** Ice melts a little at the end of every turn, on both sides. */
const melt = (state: WarotState, seat: Seat): WarotState => eachInPlay(state, seat, (held) => (isFrozen(held) ? mark(held, { frozen: oneLess(held.marks!.frozen) }) : held))
/** Whatever lasts for a number of this player's turns has one less to go. */
function wearOff(state: WarotState, seat: Seat): WarotState {
  let next = state
  const worn = (old: Held, lane: number | null): Held => {
    const held = isWinded(old) ? mark(old, { winded: oneLess(old.marks!.winded) }) : old
    const { effects, copyFor } = held.marks ?? {}
    const now = effects?.some(({ turns }) => turns)
      ? mark(held, { effects: effects.flatMap((effect) => (effect.turns === undefined ? [effect] : effect.turns > 1 ? [{ ...effect, turns: effect.turns - 1 }] : [])) })
      : held
    if (copyFor === undefined) return now
    if (copyFor > 1) return mark(now, { copyFor: copyFor - 1 })
    const real = turnBack(now)
    next = note(next, { type: 'turnedBack', seat, lane, from: held.card, into: real.card })
    return real
  }
  const { lanes, hand } = state.players[seat]
  const change = { lanes: lanes.map((held, lane) => held && worn(held, lane)), hand: hand.map((held) => worn(held, null)) }
  return withPlayer(next, seat, change)
}

/** The turn is over. So is the round, if someone has no cards left in play. */
export function endTurn(state: WarotState): WarotState {
  let next: WarotState = wearOff({ ...state, pending: null, tasks: [], turns: state.turns + 1 }, state.turn)
  next = smokeTurn([0, 1].reduce(melt, next), state.turn)
  // A Rallying Cry works for one turn. One that began during this turn is still to come.
  if (next.players[state.turn].rally?.now) next = withPlayer(next, state.turn, { rally: null })
  if (next.players[state.turn].sparks) next = withPlayer(next, state.turn, { sparks: undefined })
  const over = checkRound(next)
  if (over) return over
  // With no cards left to draw or play, a round could go on for ever.
  const isStuck = next.players.every(({ deck, hand }) => deck.length + hand.length === 0)
  next = { ...next, quiet: isStuck ? next.quiet + 1 : 0 }
  if (next.quiet >= QUIET_TURNS) return endRound(next, null, 'quiet')
  return { ...next, turn: other(state.turn), tasks: [{ do: 'weather' }, { do: 'checkRound' }, { do: 'nextTurn' }] }
}

/** The end of the round, if someone has no cards left in play. */
export function checkRound(state: WarotState): WarotState | null {
  const empty = state.players.map((player) => inPlay(player).length === 0)
  if (empty[0] && empty[1]) return endRound(state, null)
  return empty[0] || empty[1] ? endRound(state, empty[0] ? 1 : 0) : null
}

/** A round nobody wins is lost for both, with their cards in play. If they agreed on that, they keep the cards in their hand. */
export function endRound(before: WarotState, winner: Seat | null, draw?: 'asked' | 'quiet'): WarotState {
  const state = owe(draw === 'asked' ? before : handsGo(before, winner), winner)
  const players = state.players.map((player, seat): Player => {
    const after = { ...player, hand: [], lanes: player.lanes.map(() => null), mana: NO_MANA, tower: null, used: [], rally: null, asksDraw: false, sore: winner !== null && seat !== winner, ...awake(player), ...OVER, slept: player.asleep?.tarot.id }
    if (seat === winner) return { ...after, deck: [...player.deck, ...[...inPlay(player), ...player.hand].map(itself)] }
    if (draw === 'asked') return { ...after, hand: player.hand.map(itself), lost: [...player.lost, ...inPlay(player)] }
    return { ...after, lost: [...player.lost, ...inPlay(player), ...player.hand] }
  })
  // What was Hidden stays hidden until the next round begins. Everything else on the cards is over.
  const settled = players.map((player) => ({ ...player, lost: player.lost.map((held) => mark(plain(held), { hidden: held.marks?.hidden })) }))
  // Losing a round with no cards left in the deck loses the game. If both do, it is a draw. Cards somebody kept can still be played.
  const out = settled.map((player, seat) => seat !== winner && cardsLeft(player) === 0)
  const isOver = !state.inTournament && (out[0] || out[1])
  return note(
    { ...state, players: settled, winner, pending: null, tasks: [], phase: isOver ? 'gameOver' : 'roundEnd', champion: isOver && !(out[0] && out[1]) ? (out[0] ? 1 : 0) : null, wins: state.wins.map((wins, seat) => wins + (seat === winner ? 1 : 0)) },
    { type: 'roundEnd', round: state.round, winner, ...(draw && { draw }), stood: state.players.map((player) => once(inPlay(player).flatMap(({ card }) => (isJoker(card) ? [] : [card.suit])))) },
  )
}

/** Gone with the round: the spells that were dealt, plans, orbs, the Battlefield and everything else that lasts for one round. */
const OVER: Partial<Player> = { slots: undefined, chosen: undefined, plans: undefined, ground: undefined, asleep: undefined, smoke: undefined, scent: undefined, struck: undefined, sparks: undefined }
/** A Tarot that was put to sleep is back in its place. */
export const awake = ({ tarots, asleep }: Pick<Player, 'tarots' | 'asleep'>): Pick<Player, 'tarots'> => ({ tarots: asleep ? tarots.toSpliced(asleep.at, 0, asleep.tarot) : tarots })

/** What is left in the hand of whoever lost may be saved: with Dimensions it goes under their deck, otherwise with Scavenge the winner takes it. */
function handsGo(state: WarotState, winner: Seat | null): WarotState {
  let next = state
  for (const seat of [0, 1]) {
    const { hand, deck } = next.players[seat]
    if (seat === winner || hand.length === 0) continue
    const isSaved = planOf(next.players[seat], 'dimensions') !== undefined
    if (!isSaved && (winner === null || !next.players.some((player) => planOf(player, 'scavenge')))) continue
    const cards = hand.map(itself)
    next = withPlayer(next, seat, { hand: [], ...(isSaved && { deck: [...deck, ...cards] }) })
    if (!isSaved) next = withPlayer(next, winner!, { deck: [...next.players[winner!].deck, ...cards] })
    next = note(next, { type: 'handed', seat, to: isSaved ? seat : winner!, cards: cards.map(({ card }) => card) })
  }
  return next
}
/** This round is paid on the day of the next auction. */
function owe(state: WarotState, winner: Seat | null): WarotState {
  if (!settingsOf(state).auc) return state
  const ground = groundOf(state)
  const times = ground && itemText(ground.id).times
  return [0, 1].reduce((next, seat) => withGoods(next, seat, { owed: [...goodsOf(next.players[seat]).owed, { won: winner === null ? null : winner === seat, ...(times && { times }) }] }), state)
}

// ---- between rounds

const asTheyAre = ({ players }: WarotState) => players.map(({ tarots, spare }) => ({ tarots, spare }))

/** Both pick their first Tarot, if there is one to begin with. */
export function beforeTheGame(state: WarotState): WarotState {
  if (!startsWithTarot(settingsOf(state))) return state
  return [0, 1].reduce<WarotState>((now, seat) => {
    const [options, seed] = firstTarots(settingsOf(state), now.players[seat], now.seed)
    return withPlayer({ ...now, seed }, seat, { todo: [{ type: 'pick', options }] })
  }, { ...state, before: asTheyAre(state) })
}

/**
 * What everyone does after a round, each at their own pace. The loser first gets whatever their Tarots give for
 * losing. Everyone takes a card, puts perks on Tarots and says when they are ready. Then the loser picks who goes
 * first. If nobody won, both lost, and a coin flip decides who goes first. In a tournament the next round is against
 * somebody else, so who goes first is asked later, and whoever has no cards left has nothing more to do.
 *
 * On the day of an auction everybody is paid first. Then they take their card, and perks are put on Tarots after the
 * auction. `crowd` is how many players there were at the start of the game, and `seats` are those who take part: not the
 * Reaper.
 */
export function betweenRounds(state: WarotState, crowd = state.players.length, seats: Seat[] = [0, 1]): WarotState {
  const settings = settingsOf(state)
  const { pick, lose, most } = settings
  const isAuction = isAuctionDay(settings, state.round, crowd)
  let next: WarotState = { ...state, phase: 'between', before: asTheyAre(state), players: state.players.map((player) => ({ ...player, slept: undefined })) }
  for (const seat of seats) {
    if (cardsLeft(state.players[seat]) === 0) continue
    const hasLost = seat !== state.winner
    if (isAuction) next = payDay(next, seat, crowd)
    const count = hasLost ? lose : pick
    const { spare, tarots, slept } = state.players[seat]
    const more = choicesOf({ tarots: tarots.filter(({ id }) => id !== slept) })
    if (slept && count > 0 && choicesOf({ tarots }) > more) next = note(next, { type: 'slept', seat, tarot: slept })
    const gifts: Step[] = []
    for (const { id } of hasLost ? tarots : []) {
      const gift = TAROTS[id].lostRound?.(next, seat)
      if (gift && id !== slept) {
        gifts.push(gift[0])
        next = { ...next, seed: gift[1] }
      } else if (gift) next = note(next, { type: 'slept', seat, tarot: id })
    }
    const [options, after] = offers(next, seat, count > 0 ? count + more : 0)
    // With nothing to take and nothing to decide there is no such step.
    const hasToArrange = options.length > 0 || spare.length > 0 || tarots.length > most
    const arrange = (now: typeof options): Step => ({ type: 'arrange', options: now.length > 0 ? now : null, attaching: null })
    const todo: Step[] = [...gifts]
    if (isAuction) {
      if (options.length > 0) todo.push({ type: 'pick', options, free: true })
      // In a tournament the auction is held for everybody together, and what comes after it as well.
      if (!state.inTournament) todo.push(...AUCTION_STEPS, arrange([]))
    } else if (hasToArrange) todo.push(arrange(options))
    if (hasLost && state.winner !== null && !state.inTournament) todo.push({ type: 'first' })
    next = withPlayer(after, seat, { todo: todo.sort((a, b) => STEPS.indexOf(a.type) - STEPS.indexOf(b.type)) })
  }
  if (state.inTournament) return next
  if (state.winner === null) {
    const [first, seed] = randomBelow(2, next.seed)
    next = { ...next, seed, turn: first }
  }
  next = arrived(next)
  return busyBetween(next).length > 0 ? next : deal(next)
}

/**
 * Everyone who still has something to do. Nobody waits for what the other does, with one exception: when both lost,
 * one takes a card back before the other may look at that deck.
 */
export function busyBetween(state: WarotState): Seat[] {
  const now = state.players.map(({ todo }) => todo[0]?.type)
  const atAuction = busyAt(state)
  return now.flatMap((type, seat) => {
    const isBusy = type === 'auction' ? atAuction.includes(seat) : type !== undefined && !(type === 'judge' && now[1 - seat] === 'takeBack')
    return isBusy ? [seat] : []
  })
}

/** With this there is nothing left to put anywhere or to delete. */
export const isSettled = ({ spare, tarots }: Player, { most }: WarotSettings) => spare.length === 0 && tarots.length <= most
/** Goes past steps in which there is nothing to do, and opens a pack when its turn has come. */
function reach(state: WarotState, seat: Seat): WarotState {
  const player = state.players[seat]
  const [step, ...todo] = player.todo
  if (step?.type === 'arrange' && !step.options && isSettled(player, settingsOf(state))) return reach(withPlayer(state, seat, { todo }), seat)
  if (step?.type !== 'pack' || step.options) return state
  const [options, next] = openPack(state, seat, step)
  const open: Step = { ...step, count: Math.min(step.count, options.length), options }
  return options.length > 0 ? withPlayer(next, seat, { todo: [open, ...todo] }) : reach(withPlayer(next, seat, { todo }), seat)
}
/** The auction begins once everybody has come to it. */
function arrived(state: WarotState): WarotState {
  const isComing = state.players.some(({ todo }) => todo.some(({ type }) => type === 'auction'))
  if (!isComing || state.auction || !state.players.every(isAtAuction)) return state
  return openAuction(state, gapOf(settingsOf(state), state.players.length))
}
/** This player has done their first step. Deals the next round once nobody has anything left to do. In a tournament only saying who goes first comes right before a round. */
export function stepDone(state: WarotState, seat: Seat): WarotState {
  const [done, ...todo] = state.players[seat].todo
  return goOnFrom(arrived(reach(withPlayer(state, seat, { todo }), seat)), done.type)
}
/** Deals the next round if nobody has anything left to do. */
function goOnFrom(state: WarotState, done: Step['type']): WarotState {
  return busyBetween(state).length > 0 || (state.inTournament && done !== 'first') ? state : deal(state, state.inTournament || state.winner !== null)
}
