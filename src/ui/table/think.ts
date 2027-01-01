import { bidding, browsing, choosing, placing, placingBeside, thinking } from '../../engine/thinking'
import { lasting } from '../feel/run'

/* How long the computer players of this device think: as long as everywhere, at the speed that is set here. */
export const thinkingTime = (weight: number, luck = Math.random()) => lasting(thinking(weight, luck))
export const choosingTime = (places: number, luck = Math.random()) => lasting(choosing(places, luck))
export const placingTime = (isBeside = false, luck = Math.random()) => lasting((isBeside ? placingBeside : placing)(luck))
/** At an auction: before the bell, and with this many gems laid in this turn. */
export const browsingTime = (luck = Math.random()) => lasting(browsing(luck))
export const biddingTime = (laid: number, luck = Math.random()) => lasting(bidding(laid, luck))
