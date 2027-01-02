import { GAMES, type Game } from '../data'
import data from '../data/name-colors.json'
import type { Person } from '../engine/people'
import type { Played, PlayedRound } from './played'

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
/**
 * Whether a round counts for the tasks: only if everybody else in it was a hard computer player. People do not count, so that
 * nobody can lose on purpose for a friend. Once there is Ranked, games there above a certain Elo will count, and that goes here.
 * A round from before all computer players were named only says who was the strongest. In Warot that was the only one.
 */
export const doesCount = (game: Game, { vs, bots }: Pick<PlayedRound, 'vs' | 'bots'>) => vs === 'hard' && (bots ? bots.every(({ level }) => level === 'hard') : game === 'warot')

/** The counts after a game, or a part of one. */
export function tasksCounted(before: TaskCounts, { game, rounds }: Pick<Played, 'game' | 'rounds'>): TaskCounts {
  const counts = { ...before }
  const add = (name: string, more: number) => void (more > 0 && (counts[name] = (counts[name] ?? 0) + more))
  for (const round of rounds) {
    const { won, did, was, bots = [] } = round
    // An extra hand that only settles a tie is no round.
    if (won === null || !doesCount(game, round)) continue
    const once = (name: string, isSo: boolean) => add(name, won && isSo ? 1 : 0)
    if (game === 'taroker') {
      for (const burden of BURDENS) {
        const played = did[`theme:${burden}`] ?? 0
        add(`${burden}.0`, won ? played : 0)
        once(`${burden}.1`, played > 0)
        once(`${burden}.2`, `burden:${burden}` in did)
      }
      continue
    }
    for (const suit of SUITS) {
      add(`${suit}.0`, did[`killed:${suit}`] ?? 0)
      add(`${suit}.1`, did[`put:${suit}`] ?? 0)
      once(`${suit}.2`, `alive:${suit}` in did)
    }
    once('champion.0', bots.length > 0 && bots.every(({ archetype }) => archetype === 'tactical'))
    once('champion.1', was.includes('duel'))
    once('champion.2', was.includes('tournament4'))
  }
  return counts
}

/** How many of the five that are earned in a game are theirs. All of them together are what Prismatic is for. */
const ownedIn = (game: Game, colors: readonly string[]) => NAME_COLORS.filter(({ id, earnedIn }) => earnedIn === game && colors.includes(id)).length
/** How far somebody is with each task of a colour. Never more than it takes. `game`: where it is for sale. Without one, wherever they are further. */
export function tasksOf(color: NameColor, { tasks, earned, colors }: { tasks: TaskCounts; earned: number; colors: readonly string[] }, game?: Game): { text: string; times: number; done: number }[] {
  return color.tasks.map((task, i) => {
    const done = color.id === 'gold' ? earned : color.id === 'prism' ? Math.max(...(game ? [game] : GAMES).map((each) => ownedIn(each, colors))) : (tasks[`${color.id}.${i}`] ?? 0)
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
