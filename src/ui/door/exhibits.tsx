import type { ReactNode } from 'react'
import { GAME_INFO, PERKS, RITUALS, TAROTS, THEME_TEXTS, THEMED_TAROTS, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS, type Game, type RitualText, type Tarot } from '../../data'
import { SKIES } from '../../data/skies'
import { isJoker, RANKS, SUITS, type Rank } from '../../engine/cards'
import { COLOR_NAMES } from '../../engine/people'
import { isReady, KNOWN_PACKS, KNOWN_PERKS, KNOWN_TAROTS } from '../../games/warot/settings'
import type { PerkId, TarotId } from '../../games/warot/state'
import { Card } from '../cards/Card'
import { catalogue, playingCardName, suitName, type AnyCard } from '../cards/catalogue'
import { plainText } from '../cards/PixelTarot'
import { CARD_SETS, type CardSet } from '../router'
import { RitualItem, squareArt } from '../taroker/layouts/Rituals'
import { burdenArt, SkyCard, SkyName } from '../taroker/pieces'
import { KINDS as SKY_KINDS } from '../taroker/setup/SkyPage'
import { RITUAL_KINDS } from '../taroker/ritualKinds'
import { perkInfo, tarotInfo } from '../warot/info'
import { PerkCard } from '../warot/pieces/Perk'
import { TarotCard } from '../warot/pieces/TarotCard'
import { ItemCard, PackCard, packOf, SpoilCard, TomeCard } from '../warot/pieces/Ware'
import { packSpan } from '../warot/wareText'

/* What there is to see in the gallery. Everything is drawn by what draws it in the game, with the words from src/data/. */

export interface Exhibit {
  id: string
  name: string
  /** How high it is for a width of 1. */
  tall: number
  /** A name to go below it, for what does not say its own. */
  label?: string
  /** `isAlive` while it is being pointed at. Until then nothing on it moves. */
  look: (isAlive: boolean) => ReactNode
  /** Up close, when that is something else. */
  upClose?: () => ReactNode
  /** Below it up close: what it does if that is not written on it, or the exact rule if that says more than the card. */
  title?: ReactNode
  text?: string
}
export interface ExhibitGroup {
  name?: string
  cards: Exhibit[]
}
export const SET_NAMES: Record<CardSet, string> = { tarots: 'Tarots', burdens: 'Alternates', rituals: 'Rituals', constellations: 'Constellations', perks: 'Perks', spells: 'Spells', items: 'War Items', spoils: 'Spoils', packs: 'Packs', playing: 'Playing Cards' }

const [PLAYING, TAROT] = [1.4, 1.65]
/** With its slots below it. */
const TAROT_AND_SLOTS = 2.06
const CONSTELLATION = 187 / 137

/** The exact rule, unless the card already says just that. */
const more = (short: string, full: string) => (plainText(short) === plainText(full) ? {} : { text: plainText(full) })
const tarot = (game: Game, card: Tarot): Exhibit => ({
  id: card.id, name: card.name, tall: TAROT, ...more(card.short, card.full),
  look: () => <Card item={{ kind: 'tarot', id: card.id, tarot: card }} game={game} showText decorative />,
})
const slotted = (card: Tarot): Exhibit => ({
  ...tarot('warot', card), tall: TAROT_AND_SLOTS, look: () => <TarotCard tarot={tarotInfo({ id: card.id as TarotId, perks: [] })} showText />,
})

function burdens(): ExhibitGroup[] {
  return THEME_TEXTS.map(({ id, name, color, burden, does }) => {
    const banner = (withName: boolean) => (
      <span className="gallery-burden" style={{ '--c': color } as object}>
        <i className="banner-figure" style={{ backgroundImage: `url("${burdenArt(`figure-${id}`)}")` }} />
        {withName && <b>{burden}</b>}
      </span>
    )
    return {
      name,
      cards: [
        { id, name: burden, tall: TAROT, title: burden, text: does, look: () => banner(true), upClose: () => banner(false) },
        ...THEMED_TAROTS.filter(({ themed }) => themed?.theme === id).map((card) => tarot('taroker', card)),
      ],
    }
  })
}

const ritual = (each: RitualText): Exhibit => ({
  id: String(each.id), name: each.name, tall: 1, title: each.name, text: each.text,
  // "Sigil of Hands" is below the heading "Sigils", so "Hands" says it all.
  label: each.name.replace(/^\w+ of (the )?/, ''),
  look: () => (
    <span className="gallery-square" style={{ backgroundImage: squareArt(each.type) }}>
      <RitualItem ritual={each} />
    </span>
  ),
  upClose: () => <RitualItem ritual={each} glows />,
})

const constellations = (): ExhibitGroup[] =>
  (['basic', 'rising', 'ascended', 'planet', 'anomaly'] as const).map((tier) => ({
    name: tier === 'basic' ? 'Constellations' : SKY_KINDS[tier].name,
    cards: SKIES.filter((sky) => sky.tier === tier).map((sky) => ({
      id: sky.id, name: sky.name, tall: CONSTELLATION, title: <SkyName name={sky.name} />,
      look: (isAlive) => <SkyCard sky={sky} isStill={!isAlive} />,
    })),
  }))

/** Some cards have their words already, and join the gallery as soon as they are in the game. */
const isIn = (ids: readonly string[], id: string) => ids.includes(id)
/** The ranks of "4-10" take turns, so that not every perk shows a 4. */
const EXAMPLES: Rank[] = ['4', '5', '6', '7', '8', '9', '10']
const perks = (): ExhibitGroup[] =>
  (['swords', 'cups', 'wands', 'pentagrams'] as const).map((suit) => ({
    name: suitName(suit),
    cards: PERKS.filter((perk) => perk.suit === suit && isIn(KNOWN_PERKS, perk.id)).map(({ id, name, ranks, short, full }, i) => {
      const perk = perkInfo({ key: id, id: id as PerkId, ranks: [ranks.includes('-') ? EXAMPLES[i % EXAMPLES.length] : (ranks as Rank)] })
      return { id, name, tall: PLAYING, ...more(short, full), look: () => <PerkCard perk={perk} /> }
    }),
  }))

const spells = (): ExhibitGroup[] =>
  [...new Set(WAROT_SPELLS.map(({ element }) => element))].map((element) => ({
    name: `${element[0].toUpperCase()}${element.slice(1)}`,
    cards: WAROT_SPELLS.filter((spell) => spell.element === element).map(({ id, name }) => ({ id, name, tall: PLAYING, look: () => <TomeCard spell={id} /> })),
  }))
const items = (): ExhibitGroup[] =>
  ([['plan', 'Plans'], ['orb', 'Orbs'], ['banner', 'Banners'], ['battlefield', 'Battlefields']] as const).map(([kind, name]) => ({
    name,
    cards: WAROT_WAR_ITEMS.filter((item) => item.kind === kind).map(({ id, name }) => ({ id, name, tall: PLAYING, look: () => <ItemCard item={id} /> })),
  }))
/** When a spoil can be played. */
const WHEN: Record<string, string> = {
  'before the bell': 'Play it before the bidding begins.', both: 'Play it before the bidding begins, or in your turn to bid.', 'in your own turn': 'Play it in your turn to bid.',
}
const spoils = (): ExhibitGroup[] => [
  { cards: WAROT_SPOILS.map(({ id, name, when }) => ({ id, name, tall: PLAYING, text: WHEN[when], look: () => <SpoilCard spoil={id} /> })) },
]
const packs = (): ExhibitGroup[] =>
  ([['Cards', 'card'], ['Spells', 'spell'], ['Perks and Tarots', 'perk tarot']] as const)
    .map(([name, kinds]) => ({
      name,
      cards: WAROT_PACKS.filter((pack) => KNOWN_PACKS.includes(pack) && kinds.split(' ').includes(pack.of)).map((pack) => ({
        id: pack.id, name: `${pack.name} Pack`, tall: PLAYING, text: `${packSpan(pack)} ${pack.gives[0].toUpperCase()}${pack.gives.slice(1)}.`, look: () => <PackCard {...packOf(pack)} />,
      })),
    }))
    .filter(({ cards }) => cards.length > 0)

function playing(game: Game): ExhibitGroup[] {
  const show = (item: AnyCard, id: string, name: string, tall = PLAYING): Exhibit => ({ id, name, tall, look: () => <Card item={item} game={game} decorative /> })
  const all = catalogue(game, 'playing').filter((item) => item.kind === 'playing')
  // An Ace is the highest card of its suit in one game and beats only some in the other, so it lies at the end here.
  const fromTwo = [...RANKS.slice(1), 'A'] as Rank[]
  const suits = SUITS.map((suit) => ({
    cards: fromTwo.flatMap((rank) =>
      all.filter(({ card }) => !isJoker(card) && card.suit === suit && card.rank === rank).map((item) => ({
        ...show(item, item.id, playingCardName(item.card)), ...(rank === 'A' && { text: GAME_INFO[game].aceNote }),
      })),
    ),
  }))
  const jokers = all.filter(({ card }) => isJoker(card)).map((item) => show(item, item.id, playingCardName(item.card)))
  const back = (owner?: number) => ({ kind: 'back', id: 'back', of: 'playing', owner }) as const
  const backs = game === 'taroker' ? [show(back(), 'back', 'Card Back')] : COLOR_NAMES.map((color, i) => show(back(i), `back-${color.toLowerCase()}`, `${color} Card Back`))
  return [...suits, { cards: [...jokers, ...backs, show({ kind: 'back', id: 'back', of: 'tarots' }, 'tarot-back', 'Tarot Back', TAROT)] }]
}

/** The tabs of a game that have something in them by now. */
export const tabsOf = (game: Game): CardSet[] => CARD_SETS[game].filter((set) => exhibits(game, set).length > 0)

/** Every card of a game that belongs under one tab. */
export function exhibits(game: Game, set: CardSet): ExhibitGroup[] {
  switch (set) {
    case 'tarots':
      return [{ cards: game === 'taroker' ? TAROTS.taroker.map((card) => tarot(game, card)) : TAROTS.warot.filter(({ id }) => isIn(KNOWN_TAROTS, id)).map(slotted) }]
    case 'burdens':
      return burdens()
    case 'rituals':
      return RITUAL_KINDS.map(({ name, types }) => ({ name, cards: RITUALS.filter(({ type }) => types.includes(type)).map(ritual) }))
    case 'constellations':
      return constellations()
    case 'perks':
      return perks()
    case 'spells':
      return isReady('spell') ? spells() : []
    case 'items':
      return isReady('field') ? items() : []
    case 'spoils':
      return isReady('auc') ? spoils() : []
    case 'packs':
      return isReady('auc') ? packs() : []
    case 'playing':
      return playing(game)
  }
}
