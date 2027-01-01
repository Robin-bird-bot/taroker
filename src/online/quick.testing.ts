/** Import this in tests of whole games that are about rooms and not about thinking: every computer player thinks as little as it can. */
import { MINDS, quickly } from '../games/warot/bots'

for (const level of Object.keys(MINDS)) MINDS[level] = { ...quickly(1), mixed: MINDS[level].mixed, notices: MINDS[level].notices }
