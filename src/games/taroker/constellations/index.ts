import type { Tier } from '../settings'
import { BASIC } from './basic'
import type { ConstellationEffect } from './effect'
import { ASCENDED, RISING } from './risen'
import { ANOMALIES, PLANETS } from './space'

export { NOTHING_AROUND, type Around, type ConstellationEffect } from './effect'

const CONSTELLATIONS = { ...BASIC, ...RISING, ...ASCENDED, ...PLANETS, ...ANOMALIES }
export type ConstellationId = keyof typeof CONSTELLATIONS
export const CONSTELLATION_IDS = Object.keys(CONSTELLATIONS) as ConstellationId[]
export const constellation = (id: ConstellationId): ConstellationEffect => CONSTELLATIONS[id]
/** Whether there are hands that may not be played under it, so that someone could hold nothing they can play. */
export const isLimited = (id: ConstellationId) => constellation(id).allows !== undefined || constellation(id).onlySuits !== undefined

const idsOf = (list: object) => Object.keys(list) as ConstellationId[]
/** The ones of each kind. */
export const BY_TIER: Record<Tier, readonly ConstellationId[]> = {
  basic: idsOf(BASIC),
  rising: idsOf(RISING),
  ascended: idsOf(ASCENDED),
  planet: idsOf(PLANETS),
  anomaly: idsOf(ANOMALIES),
}
const TIER = new Map(Object.entries(BY_TIER).flatMap(([tier, ids]) => ids.map((id) => [id, tier as Tier])))
export const tierOf = (id: ConstellationId) => TIER.get(id)!
