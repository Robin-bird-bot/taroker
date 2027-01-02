import type { Game } from '../data'
import data from '../data/name-colors.json'
import type { Person } from '../engine/people'
import type { Played } from './played'

/* The special colours for a name: what has to be done for each of them, and how far somebody is. See docs/NAME-COLORS.md. */

export interface NameColor {
  id: string
  name: string
  earnedIn: Game | 'both' | 'ranked'
  /** Null: a prize for Ranked, and not for sale. */
  price: number | null
  tasks: { text: string; times: number }[]
  /** What stands in for it when nothing may move. Null: the colour of the player. */
  plain: string | null
  shades: { name: string; color: string }[]
}
export const NAME_COLORS = data.colors as NameColor[]
export const nameColorOf = (id: string): NameColor | undefined => NAME_COLORS.find((color) => color.id === id)

const BURDENS = ['fiery', 'corrupted', 'plagued', 'hexed', 'celestial']
const SUITS = ['pentagrams', 'cups', 'swords', 'wands']

/** What the tasks count, by the colour and the place of the task: `fiery.0`. */
export type TaskCounts = Record<string, number>
/** The counts after a game, or a part of one. Easy computer players do not count for the Burdens, and only hard ones for the Champion. */
export function tasksCounted(before: TaskCounts, { game, rounds }: Pick<Played, 'game' | 'rounds'>): TaskCounts {
  const counts = { ...before }
  const add = (name: string, more: number) => void (more > 0 && (counts[name] = (counts[name] ?? 0) + more))
  for (const { won, vs, did, was } of rounds) {
    if (game === 'taroker' && won === true && vs !== 'easy') {
      for (const burden of BURDENS) {
        const played = did[`theme:${burden}`] ?? 0
        add(`${burden}.0`, played)
        add(`${burden}.1`, Math.min(1, played))
      }
    }
    if (game === 'warot' && won !== null) for (const suit of SUITS) add(`${suit}.0`, did[`killed:${suit}`] ?? 0)
    if (game === 'warot' && won === true && vs === 'hard') {
      add('champion.0', 1)
      if (was.includes('duel')) add('champion.1', 1)
    }
  }
  return counts
}

/** What every other colour that can be bought is needed for. */
const OTHERS = NAME_COLORS.filter(({ id, price }) => price !== null && id !== 'prism').map(({ id }) => id)
/** How far somebody is with each task of a colour. Never more than it takes. */
export function tasksOf(color: NameColor, { tasks, earned, colors }: { tasks: TaskCounts; earned: number; colors: readonly string[] }): { text: string; times: number; done: number }[] {
  return color.tasks.map((task, i) => {
    const done = color.id === 'gold' ? earned : color.id === 'prism' ? OTHERS.filter((id) => colors.includes(id)).length : (tasks[`${color.id}.${i}`] ?? 0)
    return { ...task, done: Math.min(task.times, done) }
  })
}

/** Somebody as everyone may see them: with the special colour of their name, and only with moving colours they own. The others stand still. */
export function dressed<Someone extends Person>({ special: _, ...person }: Someone, { colors, color }: { colors: readonly string[]; color: string | null }): Someone {
  const { wears } = person
  const isOwned = (worn: number | string) => typeof worn === 'number' || !worn.includes('~') || colors.includes(worn.split('~')[1])
  return {
    ...person,
    ...(typeof wears === 'object' && !wears.every(isOwned) && { wears: wears.map((worn) => (isOwned(worn) ? worn : (worn as string).split('~')[0])) }),
    ...(color !== null && colors.includes(color) && { special: color }),
  } as Someone
}
