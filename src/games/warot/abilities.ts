import { isJoker, type PlayingCard } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { AFTER_TWO } from './cards'
import { other, withLane, type InPlay, type Lane, type Shown, type WarotState } from './state'

/*
 * Cards that can be used while they are in play. Adding one means adding an entry to ABILITIES and saying in
 * SOURCES which cards have it. The turn code, the bots and the table pick it up from there.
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
  /** What using it uses up: the whole turn, or nothing. */
  cost: 'turn' | 'nothing'
  /** Null when it can be used right now, otherwise why not. */
  canUse: (state: WarotState, seat: Seat, lane: Lane) => string | null
  /** What to pick first, in order. */
  targets: TargetKind[]
  /** What happens. It can also show cards to someone for a moment. */
  resolve: (state: WarotState, use: Use) => { state: WarotState; show?: { to: Seat[]; cards: Shown[] } }
  /** What becomes of the card afterwards. */
  after: 'discarded' | 'stays' | 'faceUp'
}

export const ABILITIES: Record<string, Ability> = {
  joker: {
    name: 'Use',
    text: 'Reveal all of the opponent’s cards in play, then discard this Joker.',
    cost: 'turn',
    canUse: () => null,
    targets: [],
    resolve: (state, { seat }) => {
      const them = other(seat)
      const cards = state.players[them].lanes.flatMap((held, lane) => (held ? [{ seat: them, lane, card: held.card, lost: false }] : []))
      return { state, show: { to: [seat], cards } }
    },
    after: 'discarded',
  },
  two: {
    name: 'Use',
    text: 'Turn this 2 into a random card from 3 to Ace, for the rest of the game.',
    cost: 'turn',
    canUse: () => null,
    targets: [],
    resolve: (state, { seat, lane }) => {
      const [pick, seed] = randomBelow(AFTER_TWO.length, state.seed)
      const held = state.players[seat].lanes[lane]!
      return { state: withLane({ ...state, seed }, seat, lane, { ...held, card: AFTER_TWO[pick] }) }
    },
    after: 'stays',
  },
}

/** Takes the abilities a card has so far and adds or removes some. */
export type AbilitySource = (abilities: string[], card: PlayingCard, state: WarotState, seat: Seat) => string[]

const byRank: AbilitySource = (abilities, card) =>
  isJoker(card) ? [...abilities, 'joker'] : card.rank === '2' ? [...abilities, 'two'] : abilities

/** Where abilities come from. For now only the rank. Perks and Tarots will be added to this list. */
export const SOURCES: AbilitySource[] = [byRank]

export const abilitiesOf = (state: WarotState, seat: Seat, held: InPlay): string[] =>
  SOURCES.reduce<string[]>((abilities, source) => source(abilities, held.card, state, seat), [])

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
export function targetChoices(state: WarotState, seat: Seat, lane: Lane, kinds: TargetKind[]): Target[][] {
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
