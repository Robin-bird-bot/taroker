import { choosing, placing, thinking } from '../../engine/thinking'
import { lasting } from '../feel/run'

/* How long the computer players of this device think: as long as everywhere, at the speed that is set here. */
export const thinkingTime = (weight: number, luck = Math.random()) => lasting(thinking(weight, luck))
export const choosingTime = (places: number, luck = Math.random()) => lasting(choosing(places, luck))
export const placingTime = (luck = Math.random()) => lasting(placing(luck))
