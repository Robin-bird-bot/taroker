import { allowed, refused, type Outcome } from '../../engine/game'
import { shuffle } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { LINEN_WRAPS, partsOf, RITUALS } from './rituals'
import { ALTAR_PLACES, noteRitual, withPlayer, type Active, type Placed, type RitualId, type TarokerState } from './state'
import { goOn, later, soon, type Task } from './tasks'
import { viewFor, type TarokerView } from './view'

/*
 * The altar, where Rituals are played at the start of a round. In turn, everyone can throw away what they do not want,
 * put up to three on it, take them back again, and then begin. What needs another Ritual gets it here.
 */

/** Every Ritual that lies on the altar, with what is attached to it and what found it. */
export const onAltar = (altar: readonly Placed[]): RitualId[] =>
  altar.flatMap(({ id, with: attached, via, wrapped }) => [id, ...(attached ? [attached] : []), ...(via ? [via] : []), ...(wrapped ? [LINEN_WRAPS] : [])])
/** The ones they can still pick up from their hand. */
export const stillHeld = ({ rituals, altar }: TarokerView) => rituals.filter((id) => !onAltar(altar).includes(id))
/** Places left. What stayed from earlier rounds takes one each. */
export const freePlaces = ({ players, you, altar }: TarokerView) => ALTAR_PLACES - players[you].active.length - altar.length

/** What this Ritual can be played with: attached, found or wrapped. Null for one that is played by itself. */
export function partnersOf(view: TarokerView, id: RitualId): RitualId[] | null {
  const { attaches, finds, wraps } = RITUALS[id]
  if (attaches) return stillHeld(view).filter(attaches)
  if (finds) return view[finds.in].filter((other) => finds.fits(other) && !onAltar(view.altar).includes(other) && !RITUALS[other].problem?.(view))
  if (wraps) {
    const there = view.altar.filter((placed) => wraps(placed.id) && !placed.wrapped).map((placed) => placed.id)
    return [...there, ...(freePlaces(view) > 0 ? stillHeld(view).filter((other) => wraps(other)) : [])]
  }
  return null
}

const notYourTurn = (view: TarokerView) => {
  if (view.phase !== 'rituals') return 'Rituals are only played at the start of a round.'
  if (view.turn !== view.you) return 'It is not your turn at the altar.'
  return view.pending ? 'Finish your choice first.' : null
}
/** Why a Ritual cannot go on the altar, or null when it can. Without `partner`, whether there is any it could go with. */
export function altarRefusal(view: TarokerView, id: RitualId, partner?: RitualId): string | null {
  const never = notYourTurn(view)
  if (never) return never
  if (!stillHeld(view).includes(id)) return 'You do not hold that Ritual.'
  const partners = partnersOf(view, id)
  const joins = RITUALS[id].wraps && (partner === undefined ? partners!.length > 0 : view.altar.some((placed) => placed.id === partner))
  if (freePlaces(view) <= 0 && !joins) return 'The altar is full.'
  if (partners?.length === 0) return 'There is nothing to play it with.'
  if (partners && partner !== undefined && !partners.includes(partner)) return 'It cannot be played with that.'
  return RITUALS[id].problem?.(view) ?? null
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
  const never = notYourTurn(view)
  if (never) return refused(never)
  switch (action.type) {
    case 'place':
      return place(state, view, action.ritual, action.partner)
    case 'takeBack':
      if (!state.altar[action.place]) return refused('Nothing lies there.')
      return allowed({ ...state, altar: state.altar.filter((_, i) => i !== action.place) })
    case 'throwAway':
      return throwAway(state, view, action.ritual)
    case 'begin':
      return allowed(goOn(begin(state, seat)))
  }
}

function place(state: TarokerState, view: TarokerView, id: RitualId, partner?: RitualId): Outcome<TarokerState> {
  const reason = altarRefusal(view, id, partner)
  if (reason) return refused(reason)
  const { attaches, finds, wraps } = RITUALS[id]
  if (attaches || finds || wraps) {
    if (partner === undefined) return refused('Pick what to play it with.')
    if (wraps && state.altar.some((placed) => placed.id === partner)) {
      return allowed({ ...state, altar: state.altar.map((placed) => (placed.id === partner ? { ...placed, wrapped: true as const } : placed)) })
    }
    const placed: Placed = attaches ? { id, with: partner } : finds ? { id: partner, via: id } : { id: partner, wrapped: true }
    return allowed({ ...state, altar: [...state.altar, placed] })
  }
  return allowed({ ...state, altar: [...state.altar, { id }] })
}

function throwAway(state: TarokerState, view: TarokerView, id: RitualId): Outcome<TarokerState> {
  const { you: seat } = view
  if (stillHeld(view).includes(id)) {
    return allowed(withPlayer(state, seat, ({ rituals, usedRituals }) => ({ rituals: rituals.filter((other) => other !== id), usedRituals: [...usedRituals, id] })))
  }
  const old = state.players[seat].active.find((each) => each.id === id)
  if (!old) return refused('You do not have that Ritual.')
  const next = withPlayer(state, seat, ({ active, usedRituals }) => ({ active: active.filter((each) => each !== old), usedRituals: [...usedRituals, ...partsOf(old)] }))
  return allowed(noteRitual(next, seat, id, 'away', old.with && { with: old.with.id }))
}

const enter = (seat: Seat, active: Active, isAgain: boolean): Task[] =>
  partsOf(active).filter((id) => id !== LINEN_WRAPS).map((ritual) => ({ do: 'enter', seat, ritual, isAgain }))

/** What is on the altar comes into play and starts to work, after whatever stayed from earlier rounds. */
function begin(state: TarokerState, seat: Seat): TarokerState {
  const { altar } = state
  const tasks = state.players[seat].active.flatMap((old) => enter(seat, old, true))
  const used = onAltar(altar)
  let next = withPlayer({ ...state, altar: [] }, seat, ({ rituals, usedRituals, ritualDeck }) => ({
    rituals: rituals.filter((id) => !used.includes(id)),
    usedRituals: [...usedRituals.filter((id) => !used.includes(id)), ...altar.flatMap(({ via }) => via ?? [])],
    ritualDeck: ritualDeck.filter((id) => !used.includes(id)),
  }))
  for (const { id, with: partner, wrapped, via } of altar) {
    const active: Active = { id, ...(partner && { with: { id: partner } }), ...(wrapped && { wrapped }) }
    next = withPlayer(next, seat, (player) => ({ active: [...player.active, active] }))
    next = noteRitual(next, seat, id, 'placed', { ...(partner && { with: partner }), ...(wrapped && { wrapped }), ...(via && { via }) })
    tasks.push(...enter(seat, active, false))
    // Its player has looked through the pile, so it is shuffled again.
    if (via && RITUALS[via].finds?.in === 'ritualDeck') next = shuffleRituals(next, seat)
  }
  return later(next, ...tasks, { do: 'nextAtAltar', seat })
}
function shuffleRituals(state: TarokerState, seat: Seat): TarokerState {
  const [ritualDeck, seed] = shuffle(state.players[seat].ritualDeck, state.seed)
  return withPlayer({ ...state, seed }, seat, () => ({ ritualDeck }))
}

// ---- Rituals that bring others into play

/** Whether one that was just drawn can be played with nothing else from the hand. */
export function canPlayAlone(state: TarokerState, seat: Seat, id: RitualId): boolean {
  const { attaches, wraps, finds, problem } = RITUALS[id]
  if (attaches || wraps) return false
  if (finds) return state.players[seat][finds.in].some(finds.fits)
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
