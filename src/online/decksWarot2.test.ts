import { STANDARD } from '../games/warot/settings'
import { checkSecrets } from './leaks.testing'

checkSecrets('warot', 401, 406, 5, { ...STANDARD, every: 1 }, 'decks')
