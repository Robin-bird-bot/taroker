import { playFound } from '../altar'
import { type RitualId } from '../state'
import { typeOf } from '.'
import { ask } from './asking'
import type { RitualEffect } from './effect'

const RELIC_OF_CHANCE = 59
const isRelicOrTome = (id: RitualId) => typeOf(id) === 'relic' || typeOf(id) === 'tome'

/** Finds a Relic or a Tome in one of your piles. Only Relic of Chance ever has to ask: on the altar it is picked straight away. */
const finder = (ritual: RitualId, pile: 'usedRituals' | 'ritualDeck'): RitualEffect => ({
  notOffered: true,
  finds: { in: pile, fits: isRelicOrTome },
  enters: (state, seat) => ask(state, seat, ritual, 'rituals', state.players[seat][pile].filter(isRelicOrTome).sort((a, b) => a - b).map(String)),
  chosen: (state, { seat }, [picked]) => playFound(state, seat, Number(picked), ritual),
})

export const SPECIALTIES: Record<number, RitualEffect> = {
  /* Linen Wraps */ 71: { notOffered: true, wraps: (id) => typeOf(id) === 'relic' && id !== RELIC_OF_CHANCE },
  /* Relic Shovel */ 72: finder(72, 'usedRituals'),
  /* Relic Map */ 73: finder(73, 'ritualDeck'),
}
