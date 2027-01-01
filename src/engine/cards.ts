/** The playing cards both games share. Game code only ever knows suit and rank, never how a card looks. */
export const SUITS = ['pentagrams', 'cups', 'swords', 'wands'] as const
export type Suit = (typeof SUITS)[number]

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export type Rank = (typeof RANKS)[number]

export type SuitedCard = { suit: Suit; rank: Rank }
/** Joker 1 is red, Joker 2 is black. */
export type JokerCard = { joker: 1 | 2 }
export type PlayingCard = SuitedCard | JokerCard

export const isJoker = (card: PlayingCard): card is JokerCard => 'joker' in card
/** The same rank and suit, or the same Joker. */
export const sameCard = (a: PlayingCard, b: PlayingCard): boolean => (isJoker(a) ? isJoker(b) && a.joker === b.joker : !isJoker(b) && a.rank === b.rank && a.suit === b.suit)

/** A short unique name, such as "cups-K" or "joker-1". Card image files use the same names. */
export const cardId = (card: PlayingCard): string =>
  isJoker(card) ? `joker-${card.joker}` : `${card.suit}-${card.rank}`

/** All 52 cards in suit order, then both Jokers. How many Jokers a game really uses is a rule for that game. */
export const everyPlayingCard = (): PlayingCard[] => [
  ...SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank }))),
  { joker: 1 },
  { joker: 2 },
]
