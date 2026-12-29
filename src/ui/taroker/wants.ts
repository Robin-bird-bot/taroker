import type { ConstellationId } from '../../games/taroker/constellations'
import type { RitualId, TarotId, TarotPick } from '../../games/taroker/state'

/** What a Ritual wants from you while it waits, by its number. */
const WANTS: Record<RitualId, string> = {
  48: 'Choose a Tome to attach to it',
  49: 'Choose a Potion to attach to it',
  55: 'Choose the Joker or Fool to take',
  56: 'Choose a Tarot to remove from another player’s hand',
  57: 'Choose a suit to remove from your deck for the rest of the game',
  58: 'Choose 3 ranks to remove from your deck for the rest of the game',
  60: 'Take your last discard, or draw from the pile',
  61: 'Choose any cards to discard. You draw new ones',
  62: 'Choose two cards to swap them. The top row is drawn first',
  67: 'Choose one of your new cards to discard',
  69: 'Choose the new Constellation',
  71: 'Choose a Relic to wrap',
  72: 'Choose a card from your discard pile',
  73: 'Choose a card from your draw pile',
  79: 'Choose 4 ranks to remove from your deck this round',
  80: 'Choose 4 ranks that cannot lose value this round',
  81: 'Choose a Potion to copy',
  83: 'Choose one of their Tarots to copy',
  217: 'Choose the suit that can change',
  235: 'Choose a rank. One comes to your hand each time you discard',
  236: 'Choose a Ritual to swap it for',
  237: 'Choose a rank to remove from every player’s deck this round',
  241: 'Choose the card to replace. It comes back to your hand',
  242: 'Choose a card to take',
  243: 'Choose any cards to keep for the next round',
}
/** What it wants once you have chosen the first thing. */
const NEXT: Record<RitualId, string> = {
  217: 'Choose the suit it changes into',
  242: 'Choose which of your hands gets it',
}

/** Sigil of Sacrifice takes a Tarot off another player's hand, or off yours with a Joker. */
const YOURS: Record<RitualId, string> = { 56: 'Choose a Tarot to remove from one of your hands' }

/** `isYours`: everything there is to choose from is your own. */
export const wantsOf = (ritual: RitualId, isYours = false) => (isYours && YOURS[ritual]) || (WANTS[ritual] ?? 'Choose one')
export const nextWantOf = (ritual: RitualId) => NEXT[ritual] ?? wantsOf(ritual)
/** Tome of Secrets asks for a player before it asks for a Tarot. */
export const WANTS_PLAYER = 'Choose a player'

/** What the Constellation wants. Those that ask for cards want them gone. */
export const skyWants = (sky: ConstellationId, count: number) => (sky === 'virgo-rising' ? 'Choose a rank. You draw one card of it' : `Choose ${cards(count)} to discard`)

const cards = (count: number) => `${count} card${count === 1 ? '' : 's'}`
type Wants = string | ((pick: Pick<TarotPick, 'min' | 'max'>) => string)
const [PUT_BACK, GUESS]: Wants[] = [({ min }) => `Choose ${cards(min)} from your hand to put there. The first goes where the first was`, 'Guess the suit of your next card']
/** What a themed Tarot wants from you while it waits. Those that ask more than once have a line for each step. */
const TAROT_WANTS: Partial<Record<TarotId, Wants | Record<string, Wants>>> = {
  'fiery-devil': 'Choose face cards to burn',
  'fiery-sun': 'Choose a rank. It burns in every hand, also on the table',
  'fiery-lovers': 'Choose the hand to join it with',
  'fiery-wheel': { cards: 'Choose Cups and Swords to pass on', who: 'Choose who gets them' },
  'celestial-justice': 'Your next cards. Choose any to discard',
  'celestial-magician': ({ min }) => `Your next cards. Choose ${min} to discard`,
  'celestial-moon': { throw: 'These gain 3 points. Choose any to discard', order: 'Choose two cards to swap them. The first one is drawn next' },
  'celestial-star': { trade: 'Choose any cards to trade for new ones', keep: 'Keep the new cards, or take yours back' },
  'celestial-judgement': 'Choose which cards to add to your hands. The rest is discarded',
  'corrupted-priestess': { table: ({ max }) => `Choose up to ${cards(max)} to swap`, hand: PUT_BACK },
  'corrupted-tower': 'Choose up to 4 cards that make a hand together with one of the cards there',
  'corrupted-hierophant': 'Choose any Rituals to discard. You draw 2 cards for each',
  'plagued-hermit': 'Take your last discard, or draw one more card',
  'plagued-priestess': ({ max }) => `Choose up to ${cards(max)}. The hand loses their value`,
  'plagued-devil': 'Choose a card above 5 to discard',
  'plagued-fool': 'Choose the card it takes the place of',
  'hexed-moon': 'Choose the card that gains 8. Others of its suit lose 5',
  'hexed-hierophant': { table: 'Choose Swords and Pentagrams to swap with your hand', hand: PUT_BACK },
  'hexed-magician': { first: GUESS, second: 'Right! Guess it once more' },
  'hexed-emperor': 'Choose two Tarots to swap them. The first one is drawn next',
  'hexed-hanged-man': { bet: 'Choose the card to bet', guess: GUESS, more: 'Right! Guess again, or stop here', lose: 'Wrong. Choose what you lose' },
}
export function tarotWants({ tarot, step, min, max }: TarotPick): string {
  const all = TAROT_WANTS[tarot]
  const wants = typeof all === 'object' ? all[step ?? ''] : all
  return (typeof wants === 'function' ? wants({ min, max }) : wants) ?? 'Choose one'
}
