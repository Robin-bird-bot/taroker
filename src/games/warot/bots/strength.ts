import { WAROT_ECONOMY, WAROT_SPELLS, WAROT_WAR_ITEMS } from '../../../data'
import type { Seat } from '../../../engine/turns'
import measured from '../../../data/warot-measured.json'
import { itemText, spellText } from '../goods'
import type { ItemChoice } from '../state'

/*
 * What computer players know from experience: how much each spell and War item helps. The balance test measures it
 * (`npm run balance`) and writes it into src/data/warot-measured.json. Of something that is not in there yet they think as
 * much as its stars say, or its `botValue`.
 */

/** In points of a hundred: how much more often somebody wins the game with it. For a Battlefield on their own side and on the other one. */
type Gain = number | { own: number; rival: number }
const SPELLS = measured.spells as Record<string, number | undefined>
const ITEMS = measured.items as Record<string, Gain | undefined>

const { spellByStars } = WAROT_ECONOMY.botValues
const usualSpell = (id: string) => spellByStars[String(spellText(id).stars) as keyof typeof spellByStars] ?? spellByStars[1]
const best = (gain: Gain) => (typeof gain === 'number' ? gain : Math.max(gain.own, gain.rival))

/**
 * How many gems a point of a hundred is worth: so many that everything that was measured together is worth what the data says
 * it is. So only the differences between things come from the balance test.
 */
function rate(list: { value: number; gain: number | undefined }[]): number {
  const known = list.flatMap(({ value, gain }) => (gain === undefined ? [] : [{ value, gain: Math.max(0, gain) }]))
  const total = known.reduce((sum, { gain }) => sum + gain, 0)
  return total > 0 ? known.reduce((sum, { value }) => sum + value, 0) / total : USUAL_RATE
}
/** Before anything has been measured. */
const USUAL_RATE = 12
const spellRate = rate(WAROT_SPELLS.map(({ id }) => ({ value: usualSpell(id), gain: SPELLS[id] })))
const itemRate = rate(WAROT_WAR_ITEMS.map(({ id, botValue }) => ({ value: botValue, gain: ITEMS[id] === undefined ? undefined : best(ITEMS[id]) })))

/** What owning it is worth in gems. Even something that is never any use can surprise somebody. */
export const spellValue = (id: string): number => (SPELLS[id] === undefined ? usualSpell(id) : Math.max(4, SPELLS[id] * spellRate))
export const itemValue = (id: string): number => (ITEMS[id] === undefined ? itemText(id).botValue : Math.max(4, best(ITEMS[id]) * itemRate))

/** How much more likely somebody is to win the game by using it once, from 0 to 1. */
export const spellStrength = (id: string): number => (SPELLS[id] ?? usualSpell(id) / USUAL_RATE) / 100
export function itemStrength({ item, side }: Pick<ItemChoice, 'item' | 'side'>, seat: Seat): number {
  const gain = ITEMS[item]
  if (gain === undefined) return itemText(item).botValue / USUAL_RATE / 2 / 100
  return (typeof gain === 'number' ? gain : side === seat ? gain.own : gain.rival) / 100
}
