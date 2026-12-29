import { burdenOf, MOST_STACKS } from '../burdens'
import { having, RITUALS } from '../rituals'
import { isLastRound } from '../rounds'
import { tarotOf, type HeldTarot } from '../state'
import { stacksOf, themeOf, type Theme } from '../themes'
import type { TarokerView } from '../view'
import { myWorks } from './judge'

/* What Burdens cost a bot, in points. */

/** Per round, with 1 to 5 stacks. Measured by letting bots play thousands of rounds with and without them. Sanguine pays for whoever sorts their cards. */
const COST: Record<Theme, readonly number[]> = {
  fiery: [3, 5, 6, 6.5, 7],
  celestial: [7, 13, 18, 22, 26],
  corrupted: [-4.5, -4.5, -4, -4, -3.5],
  plagued: [3.5, 6.5, 9, 12, 14],
  hexed: [3, 3.5, 5, 9, 9],
}
const costNow = (theme: Theme, stacks: number) => (stacks < 1 ? 0 : COST[theme][Math.min(stacks, MOST_STACKS) - 1])
/** How likely it is that there is another round after this one. */
function nextIsLikely(view: TarokerView): number {
  const left = view.players.map(({ wins }) => view.settings.wins - wins)
  if (isLastRound(view) || Math.max(...left) <= 1) return 0
  return Math.min(...left) > 1 ? 0.85 : 0.55
}
/** All that some stacks cost from the next round on, until the last is gone. */
export function costOfStacks(view: TarokerView, theme: Theme, stacks: number): number {
  let sum = 0
  for (let left = stacks, chance = nextIsLikely(view); left > 0; left--, chance *= 0.8) sum += chance * costNow(theme, left)
  return sum
}

const guards = (view: TarokerView, theme: Theme) => myWorks(view).some(({ id }) => RITUALS[id].blocks === theme)
/** What more of a Burden means to this bot, on top of what it has and what is on its way. */
export function costOfMore(view: TarokerView, theme: Theme, stacks: number): number {
  if (guards(view, theme)) return 0
  const { burdens, owed, handsLeft } = view.players[view.you]
  if (having(myWorks(view), 'mends').length > 0) return (costNow(theme, (burdenOf(burdens, theme)?.stacks ?? 0) + stacks) * Math.max(0, handsLeft - 1)) / view.handsPerRound
  const later = Math.max(0, (burdenOf(burdens, theme)?.stacks ?? 0) - 1) + (owed.find(({ id }) => id === theme)?.stacks ?? 0)
  return costOfStacks(view, theme, later + stacks) - costOfStacks(view, theme, later)
}
/** The price printed on a themed Tarot, for this bot. */
export function costOfTarot(view: TarokerView, held: HeldTarot): number {
  const tarot = tarotOf(held)
  const theme = themeOf(tarot)
  return theme ? costOfMore(view, theme, stacksOf(tarot)) : 0
}
/** What it is worth to be rid of these Burdens now, or when the round is over. */
export const relief = (view: TarokerView, when: 'now' | 'later', which: readonly Theme[]) =>
  view.players[view.you].burdens.reduce((sum, { id, stacks }) => (which.includes(id) ? sum + costOfStacks(view, id, stacks - 1) + (when === 'now' ? costNow(id, stacks) : 0) : sum), 0)
