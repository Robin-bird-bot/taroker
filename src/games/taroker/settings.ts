import { RITUAL_IDS, RITUALS } from './rituals'
import { TAROT_IDS, type HeldTarot, type MajorId, type RitualId } from './state'

/*
 * What the players choose before a game. It counts for everyone at the table and stays with the game, so a saved one
 * goes on as it began. See docs/rules/SETUP.md.
 */

/** The five kinds of Constellation, the most common first. */
export const TIERS = ['basic', 'rising', 'ascended', 'planet', 'anomaly'] as const
export type Tier = (typeof TIERS)[number]
/** How the chances of the kinds move from round to round. */
export const SKY_WAYS = ['set', 'increasing', 'ascending', 'mixed'] as const
export type SkyWay = (typeof SKY_WAYS)[number]
/** How much more likely the rare ones are than usual. */
export const SKY_LEVELS = ['calm', 'normal', 'wild', 'chaos'] as const
export type SkyLevel = (typeof SKY_LEVELS)[number]
export interface SkySettings {
  way: SkyWay
  level: SkyLevel
  /** The kinds that can come at all. There is always at least one. */
  kinds: readonly Tier[]
  /** A share for each kind instead of `way` and `level`, in the order of `TIERS`, the same in every round. */
  own: readonly number[] | null
}

/** How many themed Tarots are in each deck. */
export const THEMED_IN_DECK = { off: 0, rare: 5, normal: 10, common: 20 } as const
export type BurdenLevel = keyof typeof THEMED_IN_DECK
export const BURDEN_LEVELS = Object.keys(THEMED_IN_DECK) as BurdenLevel[]

export interface GameSettings {
  /** Rounds to win. */
  wins: number
  /** The game is over after this round, whoever is ahead. 0 for no such round. */
  lastRound: number
  /** Hands to play, and discard turns, in each round. */
  hands: number
  discards: number
  /** Cards in hand. */
  handSize: number
  /** Seconds for each turn. 0 for as long as you like. */
  timer: number
  burdens: BurdenLevel
  /** How many more or fewer of each of the 22 are in everyone's deck. Those that stay as they are, are left out. */
  tarots: Partial<Record<MajorId, number>>
  rituals: boolean
  /** The ones that are left out. */
  ritualsOff: readonly RitualId[]
  /** Rituals to pick from: usually, and after a lost round. */
  picks: number
  picksAfterLoss: number
  /** Whether places at the altar open one by one, a round at a time, or are all open from the start. */
  places: 'one-by-one' | 'open'
  /** How many of them never open. */
  locked: number
  sky: SkySettings
  /** Everyone brings a deck of their own. Then `burdens`, `tarots`, `rituals` and `ritualsOff` say nothing. */
  decks?: true
}

export const STANDARD: GameSettings = {
  wins: 3, lastRound: 0, hands: 3, discards: 2, handSize: 7, timer: 0,
  burdens: 'normal', tarots: {},
  rituals: true, ritualsOff: [], picks: 3, picksAfterLoss: 5, places: 'one-by-one', locked: 0,
  sky: { way: 'increasing', level: 'normal', kinds: TIERS, own: null },
}

/** The least and the most of everything that is a number. */
export const LIMITS = {
  wins: [1, 9], lastRound: [2, 30], hands: [1, 6], discards: [0, 6], handSize: [5, 12], picks: [1, 10], picksAfterLoss: [1, 10], locked: [0, 2],
} as const satisfies Partial<Record<keyof GameSettings, readonly [number, number]>>
/** In seconds. 0 is no timer. */
export const TIMES = [0, 15, 20, 30, 45, 60, 90, 120]
/** How many of each of the 22 are in a deck, unless that is changed, and how many there can be. */
export const SETS = 2
export const MOST_OF_ONE = 4
/** Every Tarot added or left out costs a point. */
export const TAROT_POINTS = 10
export const pointsSpent = ({ tarots }: Pick<GameSettings, 'tarots'>) => Object.values(tarots).reduce((sum, change) => sum + Math.abs(change), 0)
/** The most Rituals in play at once, counting Sigils from earlier rounds. */
export const ALTAR_PLACES = 3

const isWhole = (value: unknown, least: number, most: number) => typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most
const isSet = <T>(list: readonly T[], all: readonly T[]) => Array.isArray(list) && new Set(list).size === list.length && list.every((each) => all.includes(each))

/** Why a game cannot be played like this, or null when it can. */
export function settingsProblem(settings: GameSettings): string | null {
  for (const [name, [least, most]] of Object.entries(LIMITS)) {
    const value = settings[name as keyof typeof LIMITS]
    if (!isWhole(value, least, most) && !(name === 'lastRound' && value === 0)) return `${name} has to be ${least} to ${most}.`
  }
  if (!TIMES.includes(settings.timer)) return 'There is no such turn timer.'
  if (!BURDEN_LEVELS.includes(settings.burdens)) return 'Burdens can be off, rare, normal or common.'
  if (!isSet(Object.keys(settings.tarots) as MajorId[], TAROT_IDS)) return 'There is no such Tarot.'
  if (!Object.values(settings.tarots).every((change) => isWhole(change, -SETS, MOST_OF_ONE - SETS))) return `There can be 0 to ${MOST_OF_ONE} of each Tarot.`
  if (pointsSpent(settings) > TAROT_POINTS) return `Only ${TAROT_POINTS} Tarots can be added or left out.`
  if (typeof settings.rituals !== 'boolean') return 'Rituals are on or off.'
  if (!isSet(settings.ritualsOff, RITUAL_IDS)) return 'There is no such Ritual.'
  if (settings.places !== 'one-by-one' && settings.places !== 'open') return 'Altar places open one by one, or are all open.'
  if (settings.decks !== undefined && settings.decks !== true) return 'Decks are on, or not there.'
  const { way, level, kinds, own } = settings.sky
  if (!SKY_WAYS.includes(way) || !SKY_LEVELS.includes(level)) return 'There are no such odds.'
  if (!isSet(kinds, TIERS) || kinds.length === 0) return 'At least one kind of Constellation has to stay.'
  if (own && (own.length !== TIERS.length || !own.every((share) => isWhole(share, 0, 100)))) return 'Your own odds go from 0 to 100.'
  return null
}

/** Reads settings that came from somewhere else. Whatever is missing, damaged or not allowed is as normal, and nothing else is kept. */
export function readSettings(from: unknown): GameSettings {
  let settings = STANDARD
  if (!from || typeof from !== 'object') return settings
  for (const name of Object.keys(STANDARD) as (keyof GameSettings)[]) {
    const value = (from as Partial<GameSettings>)[name]
    if (value === undefined || value === null) continue
    const changed = { ...settings, [name]: name === 'sky' ? onlySky(value as SkySettings) : value }
    try {
      if (!settingsProblem(changed)) settings = changed
    } catch {
      // Not settings at all.
    }
  }
  return settings
}
const onlySky = ({ way, level, kinds, own }: SkySettings): SkySettings => ({ way, level, kinds, own })

/** The Rituals that are in this game. Without Burdens, those that only make sense with them are not. */
export const ritualsIn = ({ rituals, ritualsOff, burdens }: GameSettings): RitualId[] =>
  rituals ? RITUAL_IDS.filter((id) => !ritualsOff.includes(id) && !(burdens === 'off' && RITUALS[id].aboutBurdens)) : []
/** Without a single Ritual there is no altar either. */
export const hasAltar = (settings: GameSettings) => ritualsIn(settings).length > 0

/** The ordinary Tarots in everyone's deck. The second card of a kind is called "sun#2", which makes no difference to what it does. */
export const ordinaryTarots = ({ tarots }: Pick<GameSettings, 'tarots'> = STANDARD): HeldTarot[] =>
  Array.from({ length: MOST_OF_ONE }, (_, i) => TAROT_IDS.filter((id) => SETS + (tarots[id] ?? 0) > i).map((id): HeldTarot => (i === 0 ? id : `${id}#${i + 1}`))).flat()

/** How many Rituals may be in play in this round. */
export const placesIn = ({ round, settings: { places, locked } }: { round: number; settings: GameSettings }) =>
  Math.min(places === 'open' ? ALTAR_PLACES : round, ALTAR_PLACES - locked)
