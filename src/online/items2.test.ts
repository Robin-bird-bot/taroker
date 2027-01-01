import { STANDARD, UNFINISHED } from '../games/warot/settings'
import { checkSecrets } from './leaks.testing'

UNFINISHED.length = 0
checkSecrets('warot', 301, 306, 6, { ...STANDARD, every: 1 })
