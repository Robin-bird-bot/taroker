import { isTwice, playFound } from '../altar'
import { ritualOf, type RitualId } from '../state'
import { typeOf } from '.'
import { ask } from './asking'
import type { Copy, RitualEffect } from './effect'

const RELIC_OF_CHANCE = 59
const isRelicOrTome = (id: RitualId) => typeOf(id) === 'relic' || typeOf(id) === 'tome'

/** Finds a Relic or a Tome in one of your piles. Only Relic of Chance ever has to ask: on the altar it is picked straight away. */
const finder = (ritual: RitualId, pile: 'usedRituals' | 'ritualDeck'): RitualEffect => ({
  notOffered: true,
  finds: { in: pile, fits: isRelicOrTome },
  enters: (state, seat) => ask(state, seat, ritual, 'rituals', state.players[seat][pile].filter((id) => isRelicOrTome(id) && !isTwice(state, seat, id)).sort((a, b) => a - b).map(String)),
  chosen: (state, { seat }, [picked]) => playFound(state, seat, Number(picked), ritual),
})

export const specialties = (of: Copy): Record<number, RitualEffect> => ({
  /* Linen Wraps */ [of(71)]: { notOffered: true, wraps: (id) => typeOf(id) === 'relic' && ritualOf(id) !== RELIC_OF_CHANCE },
  /* Relic Shovel */ [of(72)]: finder(of(72), 'usedRituals'),
  /* Relic Map */ [of(73)]: finder(of(73), 'ritualDeck'),
})
