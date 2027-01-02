import { PERKS, RITUALS, TAROTS, THEME_TEXTS, THEMED_TAROTS, WAROT_SPELLS, WAROT_WAR_ITEMS, type Game } from '../../data'
import { RANKS, SUITS, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { CARDS, COPIES, idIn, isThemed, keyOf, kindIn, type CardKey, type Kind } from '../../profile/cards'
import { limitsOf, MOST_STRENGTH, worthOf, type Problem, type Refusal } from '../../profile/decks'
import { asset } from '../assets'
import { playingCardName, rankName, suitName } from '../cards/catalogue'
import { useDeckImages } from '../cards/looks'
import { plainText } from '../cards/PixelTarot'
import { RITUAL_KINDS } from '../taroker/setup/pages'
import { art } from '../warot/pieces/art'
import { useGold } from './gold'
import { Thumb } from './Thumb'

/* What the cards of a deck are called, what they say, how they are sorted and how they look when they are small. */

/** What a part of a deck is called, and one card of it. */
export const PART_NAMES: Record<Kind, [all: string, one: string]> = {
  tarot: ['Tarots', 'Tarot'], ritual: ['Rituals', 'Ritual'], card: ['Playing Cards', 'Playing Card'],
  wtarot: ['Tarots', 'Tarot'], perk: ['Perks', 'Perk'], spell: ['Spells', 'Spell'], item: ['Items', 'Item'],
}
interface Words {
  name: string
  text: string
}
const playing = (id: string): PlayingCard => {
  const [suit, rank] = id.split('-')
  return id === 'joker' ? { joker: 1 } : { suit: suit as Suit, rank: rank as Rank }
}
const words = (kind: Kind, all: readonly { id: string | number; name: string; text?: string; full?: string }[]) => all.map(({ id, name, text, full }): [string, Words] => [keyOf(kind, id), { name, text: full ?? text ?? '' }])
const WORDS = new Map<string, Words>([
  ...words('tarot', [...TAROTS.taroker, ...THEMED_TAROTS]), ...words('wtarot', TAROTS.warot), ...words('ritual', RITUALS),
  ...words('perk', PERKS), ...words('spell', WAROT_SPELLS), ...words('item', WAROT_WAR_ITEMS),
])
const nameOfCard = (id: string) => (id === 'joker' ? 'Joker' : playingCardName(playing(id)))
export const cardName = (key: CardKey) => WORDS.get(key)?.name ?? nameOfCard(idIn(key))
/** What it does. A playing card only has something to say in Warot. */
export const cardText = (game: Game, key: CardKey) =>
  plainText(WORDS.get(key)?.text ?? (kindIn(key) === 'card' && game === 'warot' ? `Counts ${worthOf(key)} toward the deck’s strength.` : ''))

const PERK = new Map(PERKS.map((perk) => [keyOf('perk', perk.id), perk]))
/** The rank a perk is for, or null when it is for any of 4 to 10. */
const rankOf = (key: CardKey) => RANKS.find((rank) => rank === PERK.get(key)!.ranks) ?? null
/** The cards a perk can change: "Kings", or "4 to 10". */
export function perkIsFor(key: CardKey): string {
  const rank = rankOf(key)
  return rank ? `${rankName(rank)}s` : '4 to 10'
}
export const suitOf = (key: CardKey): Suit | null => (kindIn(key) === 'perk' ? PERK.get(key)!.suit : kindIn(key) === 'card' && idIn(key) !== 'joker' ? (idIn(key).split('-')[0] as Suit) : null)

// ---------- In which order ----------

const HIGH_FIRST: readonly Rank[] = ['A', ...RANKS.slice(1).reverse()]
const SUIT_ORDER: Suit[] = ['pentagrams', 'cups', 'swords', 'wands']
const placeOf = (key: CardKey): number[] => {
  const suit = suitOf(key)
  const rank = kindIn(key) === 'perk' ? rankOf(key) : idIn(key).split('-')[1]
  return [suit ? SUIT_ORDER.indexOf(suit) : SUITS.length, rank ? HIGH_FIRST.indexOf(rank as Rank) + 1 : 0]
}
const sorted = (kind: Kind): readonly CardKey[] =>
  kind !== 'card' && kind !== 'perk' ? CARDS[kind] : [...CARDS[kind]].sort((a, b) => {
    const [one, two] = [placeOf(a), placeOf(b)]
    return one[0] - two[0] || one[1] - two[1] || cardName(a).localeCompare(cardName(b))
  })
/** Every card there is of a kind, the way the editor shows them. */
export const SORTED = Object.fromEntries((Object.keys(CARDS) as Kind[]).map((kind) => [kind, sorted(kind)])) as Record<Kind, readonly CardKey[]>

/** What can be looked for in a part: a name, and which cards belong to it. */
export interface Filter {
  name: string
  fits: (key: CardKey) => boolean
}
const RITUAL_TYPE = new Map(RITUALS.map(({ id, type }) => [keyOf('ritual', id), type]))
const bySuit = SUIT_ORDER.map((suit): Filter => ({ name: suitName(suit), fits: (key) => suitOf(key) === suit }))
export const FILTERS: Record<Kind, Filter[]> = {
  tarot: [{ name: 'Regular', fits: (key) => !isThemed(key) }, ...THEME_TEXTS.map(({ id, name }): Filter => ({ name, fits: (key) => idIn(key).startsWith(`${id}-`) }))],
  ritual: RITUAL_KINDS.map(({ name, types }): Filter => ({ name, fits: (key) => types.includes(RITUAL_TYPE.get(key) ?? '') })),
  card: bySuit, perk: bySuit, wtarot: [], spell: [], item: [],
}

// ---------- What is wrong ----------

/** What a part of a deck still needs, in a few words. */
export function problemText(kind: Kind, problem: Problem): string {
  const { why, count } = problem
  switch (why) {
    case 'few': return `${count} more ${PART_NAMES[kind][count === 1 ? 1 : 0]} needed`
    case 'many': return `${count} too many`
    case 'regular': return `${count} more regular Tarot${count === 1 ? '' : 's'} needed`
    case 'strength': return `${count} over the strength limit`
    case 'missing': return `${count} more ${cardName(problem.card)} than you own`
  }
}
/** Why one more does not go. */
export function refusalText(game: Game, key: CardKey, refusal: Refusal, owned: number): string {
  switch (refusal) {
    case 'shop': return 'In the shop.'
    case 'four': return `${COPIES === 4 ? 'Four' : COPIES} is the most.`
    case 'owned': return `You have ${owned === 1 ? 'only one' : owned}. There are more in the shop.`
    case 'full': return `The deck is full at ${limitsOf(game, kindIn(key)).max}.`
    case 'regular': return 'Every Burden Tarot needs two regular ones.'
    case 'strength': return 'That makes the deck too strong.'
  }
}
/** How many cards a part may have: "21 to 42", "of 30" or "at least 30". */
export function limitText(game: Game, kind: Kind): string {
  const { min, max } = limitsOf(game, kind)
  return min === max ? `of ${max}` : max > 4 * min ? `at least ${min}` : `${min} to ${max}`
}
export const STRENGTH_TEXT = `Strength, up to ${MOST_STRENGTH}`

// ---------- How they look ----------

const TAROT_ART = new Map([...TAROTS.taroker, ...THEMED_TAROTS].map(({ id, art }) => [id, asset(art)]))
function Tarot({ id, isGolden }: { id: string; isGolden: boolean }) {
  return <img className="px" src={useGold(TAROT_ART.get(id)!, isGolden)} alt="" draggable={false} loading="lazy" />
}
function Playing({ game, id }: { game: Game; id: string }) {
  return <img className="px" src={useDeckImages().front(game, playing(id))} alt="" draggable={false} loading="lazy" />
}
/** A card, as small as the box it is in. A perk is a coin with the card it changes, or W for any of 4 to 10. */
export function CardPicture({ game, of: key, isGolden = false }: { game: Game; of: CardKey; isGolden?: boolean }) {
  const [kind, id] = [kindIn(key), idIn(key)]
  if (kind === 'tarot' || kind === 'wtarot') return <Tarot id={id} isGolden={isGolden} />
  if (kind === 'card') return <Playing game={game} id={id} />
  if (kind === 'perk') {
    return (
      <span className="deck-coin">
        <img className="px" src={art(`slot-${suitOf(key)}-on`)} alt="" draggable={false} />
        <b>{rankOf(key) ?? 'W'}</b>
      </span>
    )
  }
  return <Thumb game={game} kind={kind} id={id} />
}
