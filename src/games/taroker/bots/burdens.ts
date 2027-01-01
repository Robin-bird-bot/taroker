import { burdenOf, MOST_STACKS } from '../burdens'
import { having, RITUALS } from '../rituals'
import { isLastRound } from '../rounds'
import { tarotOf, type HeldTarot } from '../state'
import { stacksOf, themeOf, type Theme } from '../themes'
import type { TarokerView } from '../view'
import { myWorks } from './judge'

/* What Burdens cost a bot, in points. */

/** Per round, with 1 to 5 stacks. Measured by letting bots play thousands of rounds with and without them. */
const COST: Record<Theme, readonly number[]> = {
  fiery: [3, 5, 6, 6.5, 7],
  celestial: [7, 13, 18, 22, 26],
  corrupted: [1, 2, 3, 4, 5],
  plagued: [3.5, 6.5, 9, 12, 14],
  hexed: [3, 3.5, 5, 9, 9],
}
/** The same from rounds that the thinking players played with and without (January 2027). They plan more, so a Burden gets in their way more. */
export const MEASURED: typeof COST = {
  fiery: [11, 13, 15, 15, 15],
  celestial: [18, 27, 36, 41, 45],
  corrupted: [7, 11, 14, 16, 17],
  plagued: [11, 15, 18, 22, 25],
  hexed: [20, 25, 29, 33, 36],
}
const costNow = (theme: Theme, stacks: number, cost = COST) => (stacks < 1 ? 0 : cost[theme][Math.min(stacks, MOST_STACKS) - 1])
/** How likely it is that there is another round after this one. */
function nextIsLikely(view: TarokerView): number {
  const left = view.players.map(({ wins }) => view.settings.wins - wins)
  if (isLastRound(view) || Math.max(...left) <= 1) return 0
  return Math.min(...left) > 1 ? 0.85 : 0.55
}
/** All that some stacks cost from the next round on, until the last is gone. */
export function costOfStacks(view: TarokerView, theme: Theme, stacks: number, cost = COST): number {
  let sum = 0
  for (let left = stacks, chance = nextIsLikely(view); left > 0; left--, chance *= 0.8) sum += chance * costNow(theme, left, cost)
  return sum
}

const guards = (view: TarokerView, theme: Theme) => myWorks(view).some(({ id }) => RITUALS[id].blocks === theme)
/** What more of a Burden means to this bot, on top of what it has and what is on its way. */
export function costOfMore(view: TarokerView, theme: Theme, stacks: number, cost = COST): number {
  if (guards(view, theme)) return 0
  const { burdens, owed, handsLeft } = view.players[view.you]
  if (having(myWorks(view), 'mends').length > 0) return (costNow(theme, (burdenOf(burdens, theme)?.stacks ?? 0) + stacks, cost) * Math.max(0, handsLeft - 1)) / view.handsPerRound
  const later = Math.max(0, (burdenOf(burdens, theme)?.stacks ?? 0) - 1) + (owed.find(({ id }) => id === theme)?.stacks ?? 0)
  return costOfStacks(view, theme, later + stacks, cost) - costOfStacks(view, theme, later, cost)
}
/** The price printed on a themed Tarot, for this bot. */
export function costOfTarot(view: TarokerView, held: HeldTarot, cost = COST): number {
  const tarot = tarotOf(held)
  const theme = themeOf(tarot)
  return theme ? costOfMore(view, theme, stacksOf(tarot), cost) : 0
}
/** What it is worth to be rid of these Burdens now, or when the round is over. */
export const relief = (view: TarokerView, when: 'now' | 'later', which: readonly Theme[]) =>
  view.players[view.you].burdens.reduce((sum, { id, stacks }) => (which.includes(id) ? sum + costOfStacks(view, id, stacks - 1) + (when === 'now' ? costNow(id, stacks) : 0) : sum), 0)
