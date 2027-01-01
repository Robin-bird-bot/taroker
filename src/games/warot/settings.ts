import { WAROT_ECONOMY, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS } from '../../data'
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
const UNFINISHED: SettingKey[] = ['auc', 'spell', 'field']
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

/** Games from before there were settings are as they were then, without anything that came later. */
const BEFORE: WarotSettings = { ...STANDARD, auc: 0, spell: 0, field: 0 }
export const settingsOf = ({ settings }: Pick<WarotState, 'settings'>): WarotSettings => settings ?? BEFORE

// ---------- What is in the game ----------

export const tarotsIn = ({ tar, off }: WarotSettings): TarotId[] => (tar ? TAROT_IDS.filter((id) => !off.tarots.includes(id)) : [])
/** Perks only ever work on a Tarot, so without those there are none either. */
export const perksIn = (settings: WarotSettings): PerkId[] => (settings.perk && settings.tar ? PERK_IDS.filter((id) => !settings.off.perks.includes(id)) : [])
/** Whether everybody begins with a Tarot. */
export const startsWithTarot = (settings: WarotSettings) => settings.first > 0 && tarotsIn(settings).length > 0
