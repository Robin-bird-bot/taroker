import { isJoker, type PlayingCard } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { PERKS as PERK_TEXTS } from '../../data'
import { AFTER_TWO, isHidden, leaveTable, mark, type Held } from './cards'
import { lashOut } from './fights'
import { namedOf } from './log'
import { canPay, pay, type Cost } from './mana'
import { effectOf, numbers, perkOf } from './numbers'
import { PERKS } from './perks'
import { note, other, withLane, withPlayer, type Lane, type Player, type WarotState } from './state'

/*
 * Cards that can be used while they are in play. Adding one means adding an entry to ABILITIES, and naming it
 * in perks.ts if it comes from a perk. The turn code, the bots and the table pick it up from there.
 */

/** What has to be picked before an ability can be used. */
export type TargetKind = 'mine' | 'theirs' | 'emptyLane' | 'hand'
export type Target =
  | { kind: 'mine' | 'theirs' | 'emptyLane'; lane: Lane }
  | { kind: 'hand'; key: string }

export interface Use {
  seat: Seat
  /** Where the used card is. */
  lane: Lane
  targets: Target[]
}

export interface Ability {
  /** What the button and the preview say. */
  name: string
  text: string
  cost?: Cost
  /** Does using it take the whole turn? If not, it works once per turn. */
  endsTurn: boolean
  /** Why it cannot be used right now, apart from its cost. */
  problem?: (state: WarotState, seat: Seat, lane: Lane) => string | null
  /** What to pick first, in order. */
  targets?: TargetKind[]
  /** What happens. It can also leave cards to be looked at, or something else to be answered. */
  resolve: (state: WarotState, use: Use) => WarotState
}

/** An ability from a perk, with the words and the cost of the perk. */
function fromPerk(id: string, rest: Omit<Ability, 'name' | 'text' | 'cost'>): Ability {
  const { full, cost } = PERK_TEXTS.find((perk) => perk.id === id)!
  return { name: 'Use', text: full, ...(cost && { cost }), ...rest }
}

export const ABILITIES: Record<string, Ability> = {
  joker: {
    name: 'Use',
    text: 'Reveal all of the opponent’s cards in play, then discard this Joker.',
    endsTurn: true,
    resolve(state, { seat, lane }) {
      const them = other(seat)
      const joker = state.players[seat].lanes[lane]!
      const shown = state.players[them].lanes.flatMap((held, at) => (held && !isHidden(held) ? [{ seat: them, lane: at, card: held.card, lost: false, numbers: numbers(state.players, them, held, at) }] : []))
      const gone = withPlayer(withLane(state, seat, lane, null), seat, { lost: [...state.players[seat].lost, leaveTable(joker)] })
      return { ...note(gone, { type: 'ability', seat, lane, ability: 'joker', card: joker.card }), pending: { type: 'look', seats: [seat], joker: true, shown, next: 'endTurn' } }
    },
  },
  two: {
    name: 'Use',
    text: 'Turn this 2 into a random card from 3 to Ace, for the rest of the game.',
    endsTurn: true,
    resolve(state, { seat, lane }) {
      const [pick, seed] = randomBelow(AFTER_TWO.length, state.seed)
      const held = state.players[seat].lanes[lane]!
      const next = withLane({ ...state, seed }, seat, lane, { ...held, card: AFTER_TWO[pick] })
      return note(next, { type: 'ability', seat, lane, ability: 'two', card: held.card, became: AFTER_TWO[pick] })
    },
  },
  mine: fromPerk('mine', {
    endsTurn: false,
    problem: (state, seat, lane) => (state.players[seat].lanes[lane]!.marks?.armed ? 'It is armed already.' : null),
    resolve(state, { seat, lane }) {
      const held = state.players[seat].lanes[lane]!
      return note(withLane(state, seat, lane, mark(held, { armed: true })), { type: 'armed', seat, lane, card: held.card })
    },
  }),
  'lash-out': fromPerk('lash-out', {
    endsTurn: true,
    resolve: (state, { seat, lane }) => lashOut(state, seat, lane, perkOf(state.players[seat], state.players[seat].lanes[lane]!.card)!),
  }),
  necromancer: fromPerk('necromancer', {
    endsTurn: true,
    problem: (state, seat) => (state.players[seat].lost.length === 0 ? 'Your discard pile is empty.' : null),
    resolve(state, { seat, lane }) {
      const { lanes, lost } = state.players[seat]
      const [out, back] = [lanes[lane]!, lost.at(-1)!]
      const next = withPlayer(state, seat, { lost: [...lost.slice(0, -1), leaveTable(out)] })
      return note(withLane(next, seat, lane, entering(state.players[seat], back)), { type: 'swap', seat, lane, out: namedOf(out), in: namedOf(back) })
    },
  }),
}

/** A card that is put in play, with whatever its perk does at that moment. */
export const entering = (player: Player, held: Held): Held => effectOf(player, held.card)?.enters?.(held) ?? held

const rankAbility = (card: PlayingCard) => (isJoker(card) ? 'joker' : card.rank === '2' ? 'two' : null)
/** What a card can be used for: because of its rank, and because of its perk. */
export function abilitiesOf(player: Player, card: PlayingCard): string[] {
  const perk = perkOf(player, card)
  return [rankAbility(card), perk && PERKS[perk.id].ability].filter((id) => typeof id === 'string')
}

/** Why a card in play cannot be used for this right now, or null when it can. */
export function abilityProblem(state: WarotState, seat: Seat, lane: Lane, id: string): string | null {
  const { cost, endsTurn, problem } = ABILITIES[id]
  if (!endsTurn && state.players[seat].used.includes(id)) return 'It works once per turn.'
  if (cost && !canPay(state.players[seat].mana, cost)) return 'You need more mana.'
  return problem?.(state, seat, lane) ?? null
}
/** Pays for an ability and does it. */
export function resolveAbility(state: WarotState, id: string, use: Use): WarotState {
  const { cost, endsTurn, resolve } = ABILITIES[id]
  const paid = cost ? pay(state, use.seat, cost) : state
  return resolve(endsTurn ? paid : withPlayer(paid, use.seat, { used: [...paid.players[use.seat].used, id] }), use)
}

/** Everything that could be picked for one kind of target. */
function candidates(state: WarotState, seat: Seat, used: Lane, kind: TargetKind): Target[] {
  const { hand, lanes } = state.players[seat]
  if (kind === 'hand') return hand.map(({ key }) => ({ kind, key }))
  const list = kind === 'theirs' ? state.players[other(seat)].lanes : lanes
  return list.flatMap((held, lane): Target[] => {
    if (kind === 'emptyLane') return held ? [] : [{ kind, lane }]
    return held && !(kind === 'mine' && lane === used) ? [{ kind, lane }] : []
  })
}

/** Every way to pick an ability's targets, never the same one twice. One empty way if it needs none. */
export function targetChoices(state: WarotState, seat: Seat, lane: Lane, kinds: TargetKind[] = []): Target[][] {
  return kinds.reduce<Target[][]>(
    (ways, kind) =>
      ways.flatMap((way) =>
        candidates(state, seat, lane, kind)
          .filter((target) => !way.some((picked) => sameTarget(picked, target)))
          .map((target) => [...way, target]),
      ),
    [[]],
  )
}

const sameTarget = (a: Target, b: Target) =>
  a.kind === 'hand' || b.kind === 'hand' ? a.kind === b.kind && 'key' in a && 'key' in b && a.key === b.key : a.kind === b.kind && a.lane === b.lane
export const sameTargets = (a: Target[], b: Target[]) => a.length === b.length && a.every((target, i) => sameTarget(target, b[i]))
