import type { Kinds } from '../engine/brains'
import type { Rank, Suit } from '../engine/cards'
import type { Lines } from '../engine/reactions'
import botKinds from './bot-archetypes.json'
import botCharacters from './bot-characters.json'
import changelog from './changelog.json'
import characterLines from './character-lines.json'
import lettering from './lettering.json'
import majors from './majors.json'
import tarokerRituals from './taroker-rituals.json'
import tarokerTarots from './taroker-tarots.json'
import tarokerThemed from './taroker-themed.json'
import themes from './themes.json'
import warotEconomy from './warot-economy.json'
import warotPacks from './warot-packs.json'
import warotPerks from './warot-perks.json'
import warotSpells from './warot-spells.json'
import warotSpoils from './warot-spoils.json'
import warotTarots from './warot-tarots.json'
import warotWarItems from './warot-war-items.json'

export const GAMES = ['taroker', 'warot'] as const
export type Game = (typeof GAMES)[number]

/** The computer players there are: how well they think, and how they like to play. The numbers behind the names are for the bots of each game. */
export const BOT_KINDS: Record<Game, Kinds> = botKinds
/** Which characters a computer player of each difficulty can have. The Fool is for one whose difficulty nobody knows. */
export const BOT_CHARACTERS: Record<string, readonly number[]> = Object.fromEntries(Object.entries(botCharacters.characters).map(([level, those]) => [level, those.map(({ tarot }) => tarot)]))
/** What each of the 22 characters says about what happens, in both games, and behind them the Reaper. Wyatt's words. */
export const CHARACTER_LINES = Object.entries(characterLines).flatMap(([id, lines]) => (typeof lines === 'string' ? [] : [[Number(id), lines] as const])).sort(([one], [other]) => one - other).map(([, { name, ...lines }]): Lines => lines)

/** What is new, for players to read, under headings. */
export interface News {
  title: string
  lines: string[]
}
/** A large update with a name, and the small ones that came after it. The newest is always first. */
export interface Update {
  version: string
  name: string
  date: string
  sections: News[]
  minor: { version: string; date: string; sections: News[] }[]
}
export const UPDATES: Update[] = changelog.versions
/** The version of the app. It is only written down in `changelog.json`. */
export const VERSION = UPDATES[0].minor[0]?.version ?? UPDATES[0].version

/** What a perk slot takes: perks of one suit, or any perk. */
export type Slot = Suit | 'any'

export interface Tarot {
  id: string
  number: number
  name: string
  art: string
  /** Shown on the card, 70 characters at most. */
  short: string
  /** The exact rule, shown in the preview. */
  full: string
  colors: { panel: string; line: string; ink: string }
  /** Warot only: what each slot takes, in the order printed on the card. */
  perkSlots: Slot[]
  /** Taroker's themed Tarots only: what playing it costs. */
  themed?: { theme: string; burden: string; stacks: number }
}

/** The words of a Warot perk. */
export interface PerkText {
  id: string
  name: string
  suit: Suit
  /** The cards it can be made for: "4-10", and one perk then changes one, two or three of those. Or only one rank, such as "Q". */
  ranks: string
  /** Shown on the card, 70 characters at most. */
  short: string
  /** The exact rule. */
  full: string
  /** What using it costs, if it is one you use. `orAny` is how many of any colour pay for it as well. */
  cost?: { red?: number; blue?: number; white?: number; orAny?: number }
}

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]))
const tarokerText = byId(tarokerTarots)
const warotText = byId(warotTarots)

/** The 22 tarots as one game sees them, in number order. */
export const TAROTS: Record<Game, Tarot[]> = {
  taroker: majors.map((card) => {
    const text = tarokerText.get(card.id)!
    const { panel, line, ink } = card.colors
    return {
      id: card.id,
      number: card.number,
      name: card.name,
      art: card.pixelArt,
      short: text.short,
      full: text.full,
      colors: { panel, line, ink },
      perkSlots: [],
    }
  }),
  warot: majors.map((card) => {
    const text = warotText.get(card.id)!
    return {
      id: card.id,
      number: card.number,
      name: card.name,
      art: card.pixelArt,
      short: text.short,
      full: text.full,
      colors: { panel: text.colors.panel, line: text.colors.frame, ink: '#ffffff' },
      perkSlots: text.perkSlots as Slot[],
    }
  }),
}

/** One of Taroker's five themes, and the Burden that its Tarots give. */
export interface ThemeText {
  id: string
  name: string
  color: string
  about: string
  burden: string
  /** What the Burden does. */
  does: string
}
export const THEME_TEXTS: ThemeText[] = themes

/** The words and the look of one of Taroker's 40 themed Tarots. */
export interface ThemedText {
  /** Its name in the rules, which is also what its picture is called. */
  id: string
  number: number
  theme: string
  name: string
  text: string
  /** What its player gets for it: the name of the Burden, and how many stacks. */
  burden: string
  stacks: number
  /** On any hand, only on your own, or by itself. */
  play: 'both' | 'mine' | 'solo'
  colors: { panel: string; line: string; ink: string }
}
const THEMED_COLORS: Record<string, ThemedText['colors']> = {
  fiery: { panel: '#fd8817', line: '#1a0a04', ink: '#3a1204' },
  celestial: { panel: '#ffffff', line: '#000000', ink: '#000000' },
  corrupted: { panel: '#d2313b', line: '#0c0204', ink: '#fff0ee' },
  plagued: { panel: '#012522', line: '#eef2de', ink: '#d9ec8a' },
  hexed: { panel: '#000000', line: '#915cec', ink: '#d9b8ff' },
}
export const THEMED_TEXTS: ThemedText[] = tarokerThemed.map(({ id, art, play, ...text }) => ({ ...text, id: art, number: id, play: play as ThemedText['play'], colors: THEMED_COLORS[text.theme] }))

/** The same cards, the way every other Tarot is described. All they do is written on them. */
export const THEMED_TAROTS: Tarot[] = THEMED_TEXTS.map(({ id, number, name, text, colors, theme, burden, stacks }) => ({
  id, number, name, colors, art: `art/themed/${id}.png`, short: text, full: text, perkSlots: [], themed: { theme, burden, stacks },
}))

/** The Warot perks that are in the game so far. */
export const PERKS = warotPerks as PerkText[]

// ---------- Warot's items ----------

export type Stars = 1 | 2 | 3
/** A tome. */
export interface SpellText {
  id: string
  name: string
  element: 'basic' | 'fire' | 'ice' | 'electric' | 'nature' | 'magic' | 'wind' | 'holy' | 'chaos'
  stars: Stars
  /** How many tomes one lot of it has. */
  copies: number
  /** A letter for each mana: r red, b blue, w white, a any. x is as much as you like. */
  cost: string
  /** What it can be aimed at, in words. */
  aim: string
  text: string
  // The numbers in that text. The rules and the computer players read them here, and nowhere else.
  damage?: number
  attack?: number
  strength?: number
  shield?: number
  /** How many turns it lasts. */
  turns?: number
  chance?: number
  mostHits?: number
  /** With this cost instead, its owner picks the card. */
  pickFor?: string
  whiteCounts?: number
  art: string
}
export const WAROT_SPELLS = warotSpells as SpellText[]

/** Used once, before the cards are placed. */
export interface WarItemText {
  id: string
  name: string
  kind: 'plan' | 'orb' | 'battlefield' | 'banner'
  text: string
  /** What everybody reads while it works. */
  textOnTable?: string
  /** What its owner decides about it, in words, and which ranks or what else there is to pick from. */
  choose?: string
  picks?: string
  /** A Battlefield that is for both, or for the side its owner picks. */
  side?: 'both' | 'its player picks'
  // The numbers in those texts, and the cards they are for.
  chance?: number
  rounds?: number
  turns?: number
  /** Cards to draw, or cards that are saved. */
  cards?: number
  lanes?: number
  attack?: number
  defense?: number
  /** Attack and defense together. */
  strength?: number
  /** The most it can change a card by, up or down. */
  most?: number
  times?: number
  suit?: Suit
  ranks?: string
  lane?: number
  firstAttack?: number
  minimumBid: number
  weight: number
  botValue: number
}
export const WAROT_WAR_ITEMS = warotWarItems as WarItemText[]

/** Drawn for a lost round, and played at the auction. */
export interface SpoilText {
  id: string
  name: string
  when: 'before the bell' | 'in your own turn' | 'both'
  text: string
  /** What it adds to a minimum bid, what every gem is worth with it, and how many lots or gems it brings. */
  minimum?: number
  worth?: number
  lots?: number
  gems?: number
  weight: number
}
export const WAROT_SPOILS = warotSpoils as SpoilText[]

export interface PackText {
  id: string
  name: string
  gives: string
  of: 'card' | 'spell' | 'perk' | 'tarot'
  // What can be in it. Without any of these: everything there is.
  from?: 'discard'
  ranks?: Rank[]
  suits?: Suit[]
  element?: SpellText['element']
  stars?: Stars[]
  /** The least and the most it has. With `see` and `keep` its owner picks some of them. */
  howMany?: [number, number]
  see?: [number, number]
  keep?: [number, number]
  /** The minimum bid in words, and how it comes about: `bid` if there are at least `from` cards in it, and `each` for every one after the first `after`. */
  minimumBid: string
  minimum: { bid?: number; from?: number; each?: number; after?: number }
  weight: number
  botValueEach: number
  colors: string[]
}
export const WAROT_PACKS = warotPacks as unknown as PackText[]

/** One number that can be chosen before a game of Warot. Without `least` and `most` it is 0 or 1. */
export interface SettingText {
  key: string
  tab: string
  name: string
  standard: number
  least?: number
  most?: number
  step?: number
}
export const WAROT_ECONOMY = warotEconomy as unknown as Omit<typeof warotEconomy, 'settings'> & { settings: SettingText[] }

export type RitualType = 'potion' | 'tome' | 'relic' | 'bounty' | 'sigil' | 'specialty'
/** The words and the look of one of Taroker's Rituals. */
export interface RitualText {
  id: number
  type: RitualType
  name: string
  text: string
  /** The colour it glows in. */
  color: string
  art: string
  /** How far the picture ends above the bottom of its square, in percent. */
  foot: number
  /** Sigils only: the smoke that rises from the stone, 24 pictures in one. */
  smoke?: string
}
/** Taroker's Rituals that are in the game so far. */
export const RITUALS = tarokerRituals as RitualText[]

export const GAME_INFO: Record<Game, { name: string; subtitle: string; line: string; aceNote: string }> = {
  taroker: {
    name: 'Taroker',
    subtitle: 'Tarot Poker',
    line: 'Play poker hands, bend the scoring with tarot cards, win three rounds.',
    aceNote: 'Worth 11. Plays before a 2 or after a King.',
  },
  warot: {
    name: 'Warot',
    subtitle: 'Tarot War',
    line: 'Attack and defend with cards in play, upgraded by perks.',
    aceNote: 'Beats Jacks, Queens and Kings. Loses to every number card.',
  },
}

/** Width in pixels of each piece of Most Wave lettering. All are `rows` tall. */
export const LETTERING_WIDTHS: Record<string, number> = lettering
export const LETTERING_ROWS = lettering._rows
