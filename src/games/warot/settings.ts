import { WAROT_ECONOMY, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS, type PackText } from '../../data'
import { PERK_IDS, TAROT_IDS, type PerkId, type TarotId, type WarotState } from './state'

/*
 * What is chosen before a game of Warot. It counts for everyone at the table and stays with the game, so a saved one goes on
 * as it began. Every number, with its limits and what it usually is, comes from src/data/warot-economy.json.
 */

/** Everything that is a number. The names are those in the data. */
export const SETTING_KEYS = [
  'deck', 'joke', 'hand', 'mana', 'pick', 'lose', 'ptime',
  'tar', 'first', 'most', 'perk',
  'spell', 'sblank', 'slots',
  'auc', 'place', 'every', 'lots', 'min', 'turn', 'fake', 'g0', 'gw', 'gl', 'spo', 'spl',
  'field', 'wstart', 'wper',
] as const
export type SettingKey = (typeof SETTING_KEYS)[number]

/** Every single thing that can be left out of a game. */
const ALL = {
  tarots: TAROT_IDS as readonly string[],
  perks: PERK_IDS as readonly string[],
  spells: WAROT_SPELLS.map(({ id }) => id),
  spoils: WAROT_SPOILS.map(({ id }) => id),
  packs: WAROT_PACKS.map(({ id }) => id),
  warItems: WAROT_WAR_ITEMS.map(({ id }) => id),
}
export type Kind = keyof typeof ALL
export const KINDS = Object.keys(ALL) as Kind[]

export type WarotSettings = Record<SettingKey, number> & {
  /** What is left out. */
  off: Record<Kind, readonly string[]>
  /** Everyone has brought a deck. */
  decks?: true
}

const INFO = new Map(WAROT_ECONOMY.settings.map((setting) => [setting.key, setting]))
/** The least and the most of a number, and how far one step goes. */
export function limitsOf(key: SettingKey): { least: number; most: number; step: number } {
  const { least = 0, most = 1, step = 1 } = INFO.get(key)!
  return { least, most, step }
}
/** Whether it is only on or off, or one of two things. */
export const isSwitch = (key: SettingKey) => INFO.get(key)!.most === undefined
/** The next number in that direction. Anything between two steps goes to the nearest one, and the two ends can always be reached. */
export function stepFrom(key: SettingKey, now: number, by: 1 | -1): number {
  const { least, most, step } = limitsOf(key)
  return by > 0 ? Math.min(most, (Math.floor(now / step) + 1) * step) : Math.max(least, (Math.ceil(now / step) - 1) * step)
}

const NOTHING = Object.fromEntries(KINDS.map((kind) => [kind, [] as readonly string[]])) as WarotSettings['off']
export const STANDARD: WarotSettings = { ...(Object.fromEntries(SETTING_KEYS.map((key) => [key, INFO.get(key)!.standard])) as Record<SettingKey, number>), off: NOTHING }

/**
 * Parts of the game that are still being built. Nobody can play with them yet: whatever comes from a setup screen, a table
 * or a saved choice has them switched off. Tests and the balance test can have them on.
 */
export const UNFINISHED: SettingKey[] = []
export const isReady = (key: SettingKey) => !UNFINISHED.includes(key)
const ready = (settings: WarotSettings): WarotSettings => ({ ...settings, ...Object.fromEntries(UNFINISHED.map((key) => [key, 0])) })
/** As the game comes out of the box. */
export const NORMAL = ready(STANDARD)

/** Reads settings that came from somewhere else. Whatever is missing, damaged or not allowed is as usual, and nothing else is kept. */
export function readSettings(from: unknown): WarotSettings {
  const given = (from && typeof from === 'object' ? from : {}) as Record<string, unknown>
  const fits = (key: SettingKey, value: unknown): value is number => {
    const { least, most } = limitsOf(key)
    return typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most
  }
  const off = (given.off && typeof given.off === 'object' ? given.off : {}) as Record<string, unknown>
  return ready({
    ...(Object.fromEntries(SETTING_KEYS.map((key) => [key, fits(key, given[key]) ? given[key] : STANDARD[key]])) as Record<SettingKey, number>),
    off: Object.fromEntries(KINDS.map((kind) => [kind, Array.isArray(off[kind]) ? ALL[kind].filter((id) => (off[kind] as unknown[]).includes(id)) : []])) as unknown as WarotSettings['off'],
  })
}

/** Only cards, Tarots and perks. Games from before there were settings are like this. Nothing that came later joins them. */
export const CARDS_ONLY: WarotSettings = { ...STANDARD, auc: 0, spell: 0, field: 0 }
export const settingsOf = ({ settings }: Pick<WarotState, 'settings'>): WarotSettings => settings ?? CARDS_ONLY

// ---------- What is in the game ----------

/** What does nothing without spells, and the one that came with them. They join once spells are ready. */
const FOR_SPELLS: string[] = ['hierophant', 'shrug-off']
const WITH_SPELLS: string[] = [...FOR_SPELLS, 'wheel-of-fortune']
const isKnown = (id: string) => isReady('spell') || !WITH_SPELLS.includes(id)
/** The Tarots and perks there are, for the gallery and the setup screens. */
export const KNOWN_TAROTS = TAROT_IDS.filter(isKnown)
export const KNOWN_PERKS = PERK_IDS.filter(isKnown)
const canJoin = ({ spell }: WarotSettings, id: string) => spell > 0 || (isKnown(id) && !FOR_SPELLS.includes(id))

export const tarotsIn = (settings: WarotSettings): TarotId[] => (settings.tar ? TAROT_IDS.filter((id) => canJoin(settings, id) && !settings.off.tarots.includes(id)) : [])
/** Perks only ever work on a Tarot, so without those there are none either. */
export const perksIn = (settings: WarotSettings): PerkId[] => (settings.perk && settings.tar ? PERK_IDS.filter((id) => canJoin(settings, id) && !settings.off.perks.includes(id)) : [])
export const spellsIn = ({ spell, off }: WarotSettings) => (spell ? WAROT_SPELLS.filter(({ id }) => !off.spells.includes(id)) : [])
export const spoilsIn = ({ auc, spo, off }: WarotSettings) => (auc && spo ? WAROT_SPOILS.filter(({ id }) => !off.spoils.includes(id)) : [])
/** Without an auction there are no gems to get twice. */
export const warItemsIn = ({ auc, field, off }: WarotSettings) => (field ? WAROT_WAR_ITEMS.filter(({ id, times }) => !off.warItems.includes(id) && (auc > 0 || !times)) : [])
/** Every spell a pack can hold. */
export const spellsOf = (settings: WarotSettings, { element, stars }: Pick<PackText, 'element' | 'stars'>) =>
  spellsIn(settings).filter((spell) => (!element || spell.element === element) && (!stars || stars.includes(spell.stars)))
/** Packs that can have something in them. One with Tarots needs more of them than somebody can have. */
export const packsIn = (settings: WarotSettings) =>
  WAROT_PACKS.filter((pack) => {
    if (settings.off.packs.includes(pack.id)) return false
    if (pack.of === 'spell') return spellsOf(settings, pack).length > 0
    if (pack.of === 'perk') return perksIn(settings).length > 0
    return pack.of !== 'tarot' || tarotsIn(settings).length > settings.most + 1
  })
/** The packs there are by now, for the gallery and the setup screens. */
export const KNOWN_PACKS = WAROT_PACKS.filter(({ of }) => of !== 'spell' || isReady('spell'))
/** Whether everybody begins with a Tarot. */
export const startsWithTarot = (settings: WarotSettings) => settings.first > 0 && tarotsIn(settings).length > 0
