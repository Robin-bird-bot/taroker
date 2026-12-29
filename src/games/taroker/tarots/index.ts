import type { TarotId } from '../state'
import type { TarotEffect } from './effect'
import { MAJORS } from './majors'

export type { Answer, TarotEffect } from './effect'

/** Everything each Tarot does. Only this file may import the lists. */
export const TAROTS = { ...MAJORS } as Record<TarotId, TarotEffect>
