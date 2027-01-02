import { allowed, refused, type Outcome } from '../../engine/game'
import { shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { isOneTooMany, LINEN_WRAPS, partsOf, RITUALS, worksOf } from './rituals'
import { activeFrom, onAltar, withAltarInPlay } from './laying'
import { placesIn } from './settings'
import { noteRitual, ritualOf, withPlayer, type Active, type Placed, type RitualId, type TarokerState } from './state'
import { goOn, later, soon, turnOrder, type Task } from './tasks'
import { viewFor, type TarokerView } from './view'

/*
 * The altar, where Rituals are played at the start of a round. Everyone has their own, and chooses at the same time
 * without seeing the others: throw away what you do not want, put on it what you want to play, take that back again,
 * and then begin. When the last one begins, all of it is shown. Then it takes effect player by player, in turn order,
 * so it makes no difference who was ready first.
 */

/** The ones they can still pick up from their hand. */
export const stillHeld = ({ rituals, altar }: TarokerView) => rituals.filter((id) => !onAltar(altar).includes(id))
/** Places left. What stayed from earlier rounds takes one each. */
export const freePlaces = (view: TarokerView) => placesIn(view) - view.players[view.you].active.length - view.altar.length

/** What is at work for them once everyone begins, as far as it is settled now. */
const atWork = ({ players, you, altar }: TarokerView) => [...worksOf(players[you].active.map(({ waits: _, ...active }) => active)).map(({ id }) => id), ...onAltar(altar)]
/** What this Ritual can be played with: attached, found or wrapped. Null for one that is played by itself. */
export function partnersOf(view: TarokerView, id: RitualId): RitualId[] | null {
  const { attaches, finds, wraps } = RITUALS[id]
  const isUseful = (other: RitualId) => !isOneTooMany(other, atWork(view))
  if (attaches) return stillHeld(view).filter((other) => attaches(other) && isUseful(other))
  if (finds) return view[finds.in].filter((other) => finds.fits(other) && !onAltar(view.altar).includes(other) && !RITUALS[other].problem?.(view) && isUseful(other))
  if (wraps) {
    const there = view.altar.filter((placed) => wraps(placed.id) && !placed.wrapped).map((placed) => placed.id)
    return [...there, ...(freePlaces(view) > 0 ? stillHeld(view).filter((other) => wraps(other) && isUseful(other)) : [])]
  }
  return null
}

const notNow = ({ phase, players, you }: TarokerView) => {
  if (phase !== 'rituals') return 'Rituals are only played at the start of a round.'
  return players[you].isChoosing ? null : 'You are done at the altar.'
}
/** Why a Ritual cannot go on the altar, or null when it can. Without `partner`, whether there is any it could go with. */
export function altarRefusal(view: TarokerView, id: RitualId, partner?: RitualId): string | null {
  const never = notNow(view)
  if (never) return never
  if (!stillHeld(view).includes(id)) return 'You do not hold that Ritual.'
  const partners = partnersOf(view, id)
  const joins = RITUALS[id].wraps && (partner === undefined ? partners!.length > 0 : view.altar.some((placed) => placed.id === partner))
  if (freePlaces(view) <= 0 && !joins) return 'The altar is full.'
  if (partners?.length === 0) return 'There is nothing to play it with.'
  if (partners && partner !== undefined && !partners.includes(partner)) return 'It cannot be played with that.'
  return RITUALS[id].problem?.(view) ?? (isOneTooMany(id, atWork(view)) ? 'The same one is at work already.' : null)
}

export type AltarAction =
  /** `partner` is what it is attached to, wrapped around or finds. */
  | { type: 'place'; seat: Seat; ritual: RitualId; partner?: RitualId }
  /** Takes back whatever lies in this place. */
  | { type: 'takeBack'; seat: Seat; place: number }
  /** Throws away a Ritual they hold, or one that stayed from an earlier round. */
  | { type: 'throwAway'; seat: Seat; ritual: RitualId }
  | { type: 'begin'; seat: Seat }

export function atAltar(state: TarokerState, action: AltarAction): Outcome<TarokerState> {
  const { seat } = action
  const view = viewFor(state, seat)
  const never = notNow(view)
  if (never) return refused(never)
  switch (action.type) {
    case 'place':
      return place(state, view, action.ritual, action.partner)
    case 'takeBack':
      if (!view.altar[action.place]) return refused('Nothing lies there.')
      return allowed(lay(state, seat, view.altar.filter((_, i) => i !== action.place)))
    case 'throwAway':
      return throwAway(state, view, action.ritual)
    case 'begin': {
      const next = withPlayer(state, seat, ({ choosing }) => ({ choosing: { ...choosing!, isReady: true } }))
      return allowed(choosers(next).length > 0 ? next : goOn(reveal(next)))
    }
  }
}
/** Who has not begun yet. */
export const choosers = ({ players }: TarokerState): Seat[] => players.flatMap(({ choosing }, seat) => (choosing && !choosing.isReady ? [seat] : []))
const lay = (state: TarokerState, seat: Seat, altar: Placed[]) => withPlayer(state, seat, ({ choosing }) => ({ choosing: { ...choosing!, altar } }))

function place(state: TarokerState, view: TarokerView, id: RitualId, partner?: RitualId): Outcome<TarokerState> {
  const reason = altarRefusal(view, id, partner)
  if (reason) return refused(reason)
  const { attaches, finds, wraps } = RITUALS[id]
  const { you: seat, altar } = view
  if (attaches || finds || wraps) {
    const wrap: Pick<Placed, 'wrapped'> = { wrapped: id === LINEN_WRAPS ? true : id }
    if (partner === undefined) return refused('Pick what to play it with.')
    if (wraps && altar.some((placed) => placed.id === partner)) {
      return allowed(lay(state, seat, altar.map((placed) => (placed.id === partner ? { ...placed, ...wrap } : placed))))
    }
    const placed: Placed = attaches ? { id, with: partner } : finds ? { id: partner, via: id } : { id: partner, ...wrap }
    return allowed(lay(state, seat, [...altar, placed]))
  }
  return allowed(lay(state, seat, [...altar, { id }]))
}

function throwAway(state: TarokerState, view: TarokerView, id: RitualId): Outcome<TarokerState> {
  const { you: seat } = view
  if (stillHeld(view).includes(id)) {
    return allowed(withPlayer(state, seat, ({ rituals, usedRituals }) => ({ rituals: rituals.filter((other) => other !== id), usedRituals: [...usedRituals, id] })))
  }
  const old = state.players[seat].active.find((each) => each.id === id)
  if (!old) return refused('You do not have that Ritual.')
  // The others still see it in play. They are told when everyone is ready.
  return allowed(withPlayer(state, seat, ({ active, usedRituals }) => ({ active: active.filter((each) => each !== old), usedRituals: [...usedRituals, ...partsOf(old)] })))
}

const enter = (seat: Seat, active: Active, isAgain: boolean): Task[] =>
  partsOf(active).filter((id) => ritualOf(id) !== LINEN_WRAPS).map((ritual) => ({ do: 'enter', seat, ritual, isAgain }))

/** Everyone is ready: all that was chosen comes into play for everyone to see. Then it starts to work, player by player. */
function reveal(state: TarokerState): TarokerState {
  const tasks: Task[] = []
  let next = state
  for (const seat of turnOrder(state)) {
    const { active, choosing } = state.players[seat]
    tasks.push({ do: 'start', seat }, ...active.flatMap((old) => enter(seat, old, true)), ...choosing!.altar.flatMap((placed) => enter(seat, activeFrom(placed), false)))
    next = comeOut(next, seat)
  }
  return later(next, ...tasks, { do: 'firstTurn' })
}

/** What one player threw away and put on the altar is shown. */
function comeOut(state: TarokerState, seat: Seat): TarokerState {
  const { active, choosing } = state.players[seat]
  const { altar, before } = choosing!
  let next = state
  for (const old of before.active) {
    if (!active.some(({ id }) => id === old.id)) next = noteRitual(next, seat, old.id, 'away', old.with && { with: old.with.id })
  }
  next = withPlayer(next, seat, (player) => ({ choosing: null, ...withAltarInPlay(player, altar) }))
  for (const { id, with: partner, wrapped, via } of altar) {
    next = noteRitual(next, seat, id, 'placed', { ...(partner && { with: partner }), ...(wrapped && { wrapped: true as const }), ...(via && { via }) })
    // Its player has looked through the pile, so it is shuffled again.
    if (via && RITUALS[via].finds?.in === 'ritualDeck') next = shuffleRituals(next, seat)
  }
  return next
}
/** A Ritual that turns out to have nothing to do goes back to the hand, and what it was attached to with it. Its place stays empty. */
export function takeBackToHand(state: TarokerState, seat: Seat, id: RitualId): TarokerState {
  const lies = state.players[seat].active.find((active) => partsOf(active).includes(id))
  if (!lies) return state
  const next = withPlayer(state, seat, ({ active, rituals }) => ({ active: active.filter((each) => each !== lies), rituals: [...rituals, ...partsOf(lies)] }))
  return noteRitual(next, seat, id, 'back', lies.id !== id ? { with: lies.id } : {})
}
function shuffleRituals(state: TarokerState, seat: Seat): TarokerState {
  const [ritualDeck, seed] = shuffle(state.players[seat].ritualDeck, state.seed)
  return withPlayer({ ...state, seed }, seat, () => ({ ritualDeck }))
}

// ---- Rituals that bring others into play

/** Whether the same one is in play for them already, so that another would change nothing. */
export const isTwice = ({ players }: Pick<TarokerState, 'players'>, seat: Seat, id: RitualId) => isOneTooMany(id, worksOf(players[seat].active.map(({ waits: _, ...active }) => active)).map((work) => work.id))

/** Whether one that was just drawn can be played with nothing else from the hand. */
export function canPlayAlone(state: TarokerState, seat: Seat, id: RitualId): boolean {
  const { attaches, wraps, finds, problem, isIdle } = RITUALS[id]
  if (attaches || wraps || isIdle?.(state, seat) || isTwice(state, seat, id)) return false
  if (finds) return state.players[seat][finds.in].some((other) => finds.fits(other) && !isTwice(state, seat, other))
  return !problem?.(viewFor(state, seat))
}
/** Takes one from the hand into play because another one says so. A Specialty is used up at once. */
export function playAlone(state: TarokerState, seat: Seat, id: RitualId, via: RitualId): TarokerState {
  const isUsed = RITUALS[id].finds !== undefined
  const next = withPlayer(state, seat, ({ rituals, active, usedRituals }) => ({
    rituals: rituals.filter((other) => other !== id),
    ...(isUsed ? { usedRituals: [...usedRituals, id] } : { active: [...active, { id }] }),
  }))
  return noteRitual(next, seat, id, 'placed', { via })
}
/** Takes one out of a pile into play. */
export function playFound(state: TarokerState, seat: Seat, id: RitualId, via: RitualId): TarokerState {
  const next = withPlayer(state, seat, ({ usedRituals, ritualDeck, active }) => ({
    usedRituals: usedRituals.filter((other) => other !== id),
    ritualDeck: ritualDeck.filter((other) => other !== id),
    active: [...active, { id }],
  }))
  return soon(noteRitual(shuffleRituals(next, seat), seat, id, 'placed', { via }), { do: 'enter', seat, ritual: id, isAgain: false })
}
