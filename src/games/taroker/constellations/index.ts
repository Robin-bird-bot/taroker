import type { Tier } from '../settings'
import { BASIC } from './basic'
import type { ConstellationEffect } from './effect'

export type { ConstellationEffect } from './effect'

const CONSTELLATIONS = { ...BASIC }
export type ConstellationId = keyof typeof CONSTELLATIONS
export const CONSTELLATION_IDS = Object.keys(CONSTELLATIONS) as ConstellationId[]
export const constellation = (id: ConstellationId): ConstellationEffect => CONSTELLATIONS[id]

const idsOf = (list: object) => Object.keys(list) as ConstellationId[]
/** The ones of each kind. */
export const BY_TIER: Record<Tier, readonly ConstellationId[]> = { basic: idsOf(BASIC), rising: [], ascended: [], planet: [], anomaly: [] }
export const tierOf = (id: ConstellationId) => (Object.keys(BY_TIER) as Tier[]).find((tier) => BY_TIER[tier].includes(id))!
