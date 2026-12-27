import type { Seat } from '../../engine/turns'
import { isJoker } from '../../engine/cards'
import { isFace, leaveTable } from './cards'
import { attack, reap } from './fights'
import { namedOf } from './log'
import { canPay, gain, pay, type Cost } from './mana'
import { filled, hasTarot, note, openLanes, other, withPlayer, type Color, type Lane, type TarotId, type WarotState } from './state'

/** What a Tarot is used on: a lane, or a card in the hand. */
export type Aim = { lane: Lane } | { card: string }

/** The Tarots with a Use button. */
export interface TarotUse {
  cost?: Cost
  /** Does using it take the whole turn? If not, it works once per turn. */
  endsTurn: boolean
  /** Everything it can be used on right now. */
  targets: (state: WarotState, seat: Seat) => Aim[]
  /** Why it cannot be used when there is nothing to use it on. */
  nothing: string
  resolve: (state: WarotState, seat: Seat, aim: Aim) => WarotState
}

const laneOf = (aim: Aim) => ('lane' in aim ? aim.lane : -1)

export const USES: Partial<Record<TarotId, TarotUse>> = {
  justice: {
    cost: { red: 2 },
    endsTurn: true,
    nothing: 'Your discard pile is empty.',
    targets: (state, seat) => (state.players[seat].lost.length > 0 ? openLanes(state.players[other(seat)]).map((lane) => ({ lane })) : []),
    resolve(state, seat, aim) {
      const fought = attack(state, { seat, lane: 'lost', target: laneOf(aim) })
      return fought.ok ? fought.state : state
    },
  },
  death: {
    cost: { red: 2 },
    endsTurn: true,
    nothing: 'None of your cards has one across from it.',
    targets: (state, seat) => filled(state.players[seat]).filter((lane) => state.players[other(seat)].lanes[lane]).map((lane) => ({ lane })),
    resolve: (state, seat, aim) => reap(state, seat, laneOf(aim)),
  },
  devil: {
    endsTurn: false,
    nothing: 'You have no cards in your hand.',
    targets: (state, seat) => state.players[seat].hand.map(({ key }) => ({ card: key })),
    resolve(state, seat, aim) {
      const { hand, lost } = state.players[seat]
      const given = hand.find(({ key }) => 'card' in aim && key === aim.card)!
      const next = withPlayer(state, seat, { hand: hand.filter((held) => held !== given), lost: [...lost, leaveTable(given)] })
      const mana = Array<Color>(!isJoker(given.card) && isFace(given.card.rank) ? 4 : 2).fill('red')
      return note(gain(next, seat, ...mana), { type: 'sacrifice', seat, card: namedOf(given), mana })
    },
  },
}

/** Why a Tarot cannot be used right now, or null when it can. */
export function useProblem(state: WarotState, seat: Seat, id: TarotId): string | null {
  const use = USES[id]
  if (!use || !hasTarot(state.players[seat], id)) return 'You cannot use that.'
  if (!use.endsTurn && state.players[seat].used.includes(id)) return 'It works once per turn.'
  if (use.cost && !canPay(state.players[seat].mana, use.cost)) return 'You need more mana.'
  return use.targets(state, seat).length === 0 ? use.nothing : null
}
export const sameAim = (a: Aim, b: Aim) => ('lane' in a ? 'lane' in b && a.lane === b.lane : 'card' in b && a.card === b.card)
/** Pays for a Tarot and uses it. */
export function resolveUse(state: WarotState, seat: Seat, id: TarotId, aim: Aim): WarotState {
  const { cost, endsTurn, resolve } = USES[id]!
  const paid = cost ? pay(state, seat, cost) : state
  if (!endsTurn) return resolve(withPlayer(paid, seat, { used: [...paid.players[seat].used, id] }), seat, aim)
  const done = resolve(paid, seat, aim)
  return { ...done, tasks: [...done.tasks, { do: 'endTurn' }] }
}
