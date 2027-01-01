import { STANDARD, UNFINISHED } from '../games/warot/settings'
import { checkSecrets } from './leaks.testing'

// The auction, spells and War items, also while they are switched off for players.
UNFINISHED.length = 0
checkSecrets('warot', 301, 330, 2, STANDARD)
