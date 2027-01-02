import { ONLINE } from './games'
import { stateAt } from './history'
import type { Moment } from './reports'

/** For `npm run reports`: whether a game in a report can be played again to where it was, and what the one who sent it saw. */
export const looked = (moment: Moment) => ({
  playsAgain: JSON.stringify(stateAt(moment.game, moment)) === JSON.stringify(moment.state),
  seen: ONLINE[moment.game].viewFor(moment.state, moment.seat, moment.watches),
})
