import { STANDARD, UNFINISHED } from '../games/warot/settings'
import { checkOnline } from './online.testing'

UNFINISHED.length = 0
checkOnline('warot', 1, 30, 2, STANDARD)
checkOnline('warot', 31, 40, 7, { ...STANDARD, every: 2 })
