import type { TarotId } from '../state'
import { CELESTIAL } from './celestial'
import { CORRUPTED } from './corrupted'
import type { TarotEffect } from './effect'
import { FIERY } from './fiery'
import { HEXED } from './hexed'
import { MAJORS } from './majors'
import { PLAGUED } from './plagued'

export type { Answer, TarotEffect } from './effect'

/** Everything each Tarot does. Only this file may import the lists. */
export const TAROTS: Record<TarotId, TarotEffect> = { ...MAJORS, ...FIERY, ...CELESTIAL, ...CORRUPTED, ...PLAGUED, ...HEXED }
