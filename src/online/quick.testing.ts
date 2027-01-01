/** Import this in tests of whole games that are about rooms and not about thinking: every computer player thinks as little as it can. */
import { BOT_KINDS } from '../data'
import { MINDS, quickly } from '../games/warot/bots'

for (const level of Object.keys(MINDS)) MINDS[level] = { ...quickly(1), mixed: MINDS[level].mixed, notices: MINDS[level].notices }
for (const level of BOT_KINDS.taroker.levels) Object.assign(level, { skill: { ahead: 0, guesses: 2, remembers: 0.5, slips: 6, rivals: 0, lean: 0.5, waits: false, thrift: 0, tries: 0, altar: false, looks: 1 } })
