import type { Seat } from '../../engine/turns'
import { withPlayer, type Color, type Mana, type WarotState } from './state'

/** The most mana a player can hold. */
export const MANA_LIMIT = 4
export const NO_MANA: Mana = { red: 0, blue: 0, white: 0 }

export interface Cost {
  red?: number
  blue?: number
  /** White mana, or this many of any colour instead. */
  white?: number
  orAny?: number
}

export const manaHeld = ({ red, blue, white }: Mana) => red + blue + white

/** White counts as either colour, but is only spent when the right colour runs out. */
const whiteNeeded = (mana: Mana, { red = 0, blue = 0 }: Cost) => Math.max(0, red - mana.red) + Math.max(0, blue - mana.blue)
export const canPay = (mana: Mana, cost: Cost) =>
  cost.white ? mana.white >= cost.white || manaHeld(mana) >= (cost.orAny ?? Infinity) : whiteNeeded(mana, cost) <= mana.white
/** What is left after paying. */
export function spend(mana: Mana, cost: Cost): Mana {
  if (cost.white) {
    if (mana.white >= cost.white) return { ...mana, white: mana.white - cost.white }
    // Of any colour: from whichever there is more of.
    let left = mana
    for (let i = 0; i < (cost.orAny ?? 0); i++) {
      const color = left.red >= left.blue ? 'red' : 'blue'
      left = left[color] > 0 ? { ...left, [color]: left[color] - 1 } : { ...left, white: left.white - 1 }
    }
    return left
  }
  return { red: Math.max(0, mana.red - (cost.red ?? 0)), blue: Math.max(0, mana.blue - (cost.blue ?? 0)), white: mana.white - whiteNeeded(mana, cost) }
}
export const pay = (state: WarotState, seat: Seat, cost: Cost): WarotState => withPlayer(state, seat, { mana: spend(state.players[seat].mana, cost) })

/** With a full bar, red turns a blue one white and blue turns a red one white. White turns either one. */
export function addMana(mana: Mana, color: Color): Mana {
  if (manaHeld(mana) < MANA_LIMIT) return { ...mana, [color]: mana[color] + 1 }
  const turns: Color = color === 'red' ? 'blue' : color === 'blue' || mana.red > 0 ? 'red' : 'blue'
  return mana[turns] > 0 ? { ...mana, [turns]: mana[turns] - 1, white: mana.white + 1 } : mana
}
export const gain = (state: WarotState, seat: Seat, ...colors: Color[]): WarotState =>
  withPlayer(state, seat, { mana: colors.reduce(addMana, state.players[seat].mana) })
