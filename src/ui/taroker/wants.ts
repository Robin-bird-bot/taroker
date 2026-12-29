import type { RitualId } from '../../games/taroker/state'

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
