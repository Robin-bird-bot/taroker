import { altarRefusal, freePlaces, partnersOf, stillHeld } from '../altar'
import { BY_TIER, constellation } from '../constellations'
import { rankPoints, type HandId } from '../hands'
import { LINEN_WRAPS, potionsOfOthers, RITUAL_IDS, RITUALS, typeOf } from '../rituals'
import type { TarokerAction } from '../rules'
import { changeInHand } from '../scoring'
import { ritualOf, tarotOf, type Active, type RitualId } from '../state'
import { themeOf, THEMES, type Theme } from '../themes'
import type { TarokerView } from '../view'
import { costOfMore, costOfTarot, relief } from './burdens'
import { bestTotal, GOOD_ENOUGH, handsNow, isReal, mean, ownDeck, rulesOf } from './judge'

/* What a bot does at the altar: play what suits the hand it holds, and throw away what is not worth its place. */

/**
 * What each Ritual is worth in an ordinary round, in points. Measured by letting bots play thousands of rounds with
 * and without it. A Tarot counts as `TAROT` points.
 */
const USUAL: Record<RitualId, number> = {
  // Potions
  85: 7.5, 86: 7.5, 87: 7, 88: 7.5, 89: 7, 90: 19, 91: 2, 92: 1.5, 93: 2, 94: 6.5, 95: 1.5, 96: 8, 206: 4, 207: 6, 208: 5, 209: 4.5, 210: 4, 211: 5, 212: 2, 213: 1,
  // Tomes. Dimensions pays off in the next round.
  75: 10, 77: 6, 78: 3, 79: 32, 80: 3, 81: 6, 82: 3, 83: 6.5, 84: 22, 235: 6, 236: 7, 237: 2, 238: 8, 239: 5, 240: 20, 241: 4, 242: 7, 243: 6, 244: 32,
  // Relics
  59: 13, 60: 1.5, 61: 6, 62: 8, 63: 1.5, 64: 6, 65: 4, 66: 10, 67: 17, 68: 25, 69: 1, 70: 5.5,
  // Bounties
  97: 4, 98: 18, 99: 10, 100: 8, 101: 3, 103: 13, 104: 3.5, 105: 1.5, 106: 3, 107: 6,
  // Sigils. What Antirank and Antisuit take out of the deck stays out.
  48: 15, 49: 9, 50: 5, 51: 7, 52: 2, 53: 5, 54: 2, 55: 11, 56: 0.5, 57: 14, 58: 28, 217: 0.6, 218: 2, 219: 1.5, 220: 16, 223: 1,
  // About Burdens: what they do depends on the themes, see `FITS`.
  39: 3, 40: 9, 41: 0, 42: 4, 43: 3, 47: 8, 102: 7, 245: 7,
  // Specialties
  71: 9, 72: 12, 73: 28,
}
/** For one that has not been measured. */
const UNKNOWN = 8
export const TAROT = 5
const usual = (id: RitualId) => USUAL[ritualOf(id)] ?? UNKNOWN

/** How many hands of each kind, and of how many cards, bots play in ten rounds after their first hand. */
const TYPICAL: [HandId, size: number, share: number][] = [
  ['high-card', 1, 0.05], ['pair', 2, 0.1], ['two-pair', 4, 0.2], ['three-of-a-kind', 3, 0.15], ['straight', 5, 0.15], ['flush', 5, 0.15], ['full-house', 5, 0.15], ['four-of-a-kind', 4, 0.05],
]
const handsLater = ({ handsPerRound }: TarokerView) => handsPerRound - 1
const cardsLater = (view: TarokerView) => 4 * handsLater(view)

/** The Sigils that keep one Burden away. */
const GUARDS = RITUAL_IDS.flatMap((id): [RitualId, Theme][] => (RITUALS[id].blocks ? [[id, RITUALS[id].blocks]] : []))
/** What the Tarots of a theme would cost this bot: those it holds, and those that are still to come. */
const freed = (view: TarokerView, theme: Theme) =>
  view.tarots.reduce((sum, held) => sum + (themeOf(tarotOf(held)) === theme ? costOfTarot(view, held) : 0), 0) * 0.6 + (view.themes?.includes(theme) ? costOfMore(view, theme, 1) : 0)

/** What the hand a bot holds makes of a Ritual, on top of or in place of what it is usually worth. */
const FITS: Partial<Record<RitualId, (view: TarokerView) => number>> = {
  /* Magic */ 206: ({ constellation: sky, tarots }) => (constellation(sky).noTarots ? 0 : 1.5 * tarots.length),
  /* Swiftness */ 63: ({ handsPerRound }) => (handsPerRound > 1 ? usual(63) : 0),
  /* Foresight */ 61: (view) => Math.max(2, usual(61) + (GOOD_ENOUGH - bestTotal(view, view.hand)) / 3),
  /* Royalstart */ 52: (view) => usual(52) + (view.hand.some((card) => isReal(card) && rankPoints(card.rank) > 10 && card.rank !== 'A') ? 0 : 4),
  /* Stars */ 69: (view) => usual(69) + mean(BY_TIER.basic.map((sky) => bestTotal(view, view.hand, [], sky))) - bestTotal(view, view.hand),
  /* Protection */ 70: (view) => 1 + lost(view),
  /* Stonewall */ 80: (view) => 1 + lost(view) * 0.55,
  /* Purity */ 245: (view) => relief(view, 'now', THEMES),
  /* Healing. They end after the round, most of them. */ 102: (view) => 0.5 + TAROT * view.players.reduce((sum, { burdens }) => sum + burdens.filter(({ stacks }) => stacks === 1).length, 0),
  /* Swiftmend */ 47: (view) => 0.5 + relief(view, 'later', THEMES) + (view.themes ?? []).reduce((sum, theme) => sum + freed(view, theme), 0) * 0.7,
  ...(Object.fromEntries(GUARDS.map(([id, theme]) => [id, (view: TarokerView) => 0.5 + relief(view, 'now', [theme]) + freed(view, theme)])) as Partial<Record<RitualId, (view: TarokerView) => number>>),
  /* War */ 223: ({ tarots }) => 0.7 * tarots.filter((id) => rulesOf(id).play === 'on-or-with').length,
  // Nobody knows yet whether the others will play a Potion. With more of them it is likelier.
  /* Morphing */ 81: (view) => Math.max(usual(81) * (1 - 0.6 ** (view.inRound.length - 1)), ...potionsAround(view).map((id) => worthNow(view, id))),
}
/** The Potions that other players have in play. */
export const potionsAround = ({ players, you }: TarokerView): RitualId[] => potionsOfOthers(players, you)

/** Points this round's cards are about to lose. */
function lost(view: TarokerView): number {
  const loss = (cards: Parameters<typeof changeInHand>[0][]) => cards.map((card) => Math.max(0, -changeInHand(card, view.constellation, [], view.roll)))
  return loss(view.hand).reduce((sum, points) => sum + points, 0) * 0.7 + cardsLater(view) * mean(loss([...ownDeck(view)]))
}

/** What a Ritual would be worth to this bot, played now by itself. */
export function worthNow(view: TarokerView, id: RitualId): number {
  const fits = FITS[ritualOf(id)]
  if (fits) return fits(view)
  const { card, hand, reading } = RITUALS[id]
  if (card) {
    const each = (cards: Parameters<typeof card>[0][]) => cards.map((one) => card(one, changeInHand(one, view.constellation, [], view.roll) < 0))
    const [now] = handsNow(view, view.hand, [{ id }])
    return each(now?.cards.map((made) => made.card) ?? []).reduce((sum, points) => sum + points, 0) + cardsLater(view) * mean(each([...ownDeck(view)]))
  }
  if (hand) {
    const [now] = handsNow(view)
    const seen = now ? hand({ hand: now.hand, size: now.cards.length, repeats: false, follows: false }) : 0
    // In the hands after that, about one in three is of a kind played before, and half come right after another.
    const later = TYPICAL.reduce((sum, [kind, size, share]) => sum + share * mean([true, false, false].map((repeats) => hand({ hand: kind, size, repeats, follows: repeats }))), 0)
    return seen + handsLater(view) * later
  }
  if (reading) return usual(id) + (bestTotal(view, view.hand, [{ id }]) - bestTotal(view, view.hand)) / 2
  return usual(id)
}
/** The same for one in play, with whatever is attached to it. */
const worthOf = ({ id, with: attached }: Pick<Active, 'id'> & { with?: { id: RitualId } }, worth: Worth) => worth(attached ? attached.id : id)
/** What somebody thinks a Ritual is worth. */
export type Worth = (id: RitualId) => number

/** Staying in play for more rounds counts for something, but the place it takes is needed again. */
export const STAYS = 3
interface Play {
  ritual: RitualId
  partner?: RitualId
  value: number
}
/** Every way to put something on the altar, with what it would bring. */
function plays(view: TarokerView, worthIt: Worth, stays: number): Play[] {
  return [...new Set(stillHeld(view))].flatMap((ritual): Play[] => {
    if (altarRefusal(view, ritual)) return []
    const partners = partnersOf(view, ritual)
    if (!partners) return [{ ritual, value: worthIt(ritual) + (typeOf(ritual) === 'sigil' ? stays : 0) }]
    return partners.map((partner) => {
      const worth = worthIt(partner)
      if (ritualOf(ritual) !== LINEN_WRAPS) return { ritual, partner, value: worth + (RITUALS[ritual].attaches ? stays : 0) }
      // The extra round is next time, with another hand. A Relic that is already there costs no place.
      const again = 0.8 * usual(partner)
      return { ritual, partner, value: view.altar.some(({ id }) => id === partner) ? again + 100 : worth + again }
    })
  })
}

/** Better than an old Sigil by this much before that has to go. */
const MARGIN = 4
/** Not kept for a later round, so that a new one is drawn instead. */
export const POOR = 7

/** One step at the altar at a time: make room, play the best, throw away what is poor, and begin. `stays` is what it is worth that a Ritual stays for more rounds, and what is worth less than `poorest` is not kept. */
export function altarMove(view: TarokerView, worth: Worth = (id) => worthNow(view, id), stays = STAYS, poorest = POOR): TarokerAction {
  const { you: seat } = view
  const best = plays(view, worth, stays).reduce<Play | null>((top, play) => (play.value > (top?.value ?? 0) ? play : top), null)
  if (best) {
    const { ritual, partner } = best
    return { type: 'place', seat, ritual, ...(partner !== undefined && { partner }) }
  }
  // Everything is taken. An old Sigil can make room for something better.
  if (freePlaces(view) <= 0) {
    const waiting = plays({ ...view, players: view.players.map((player, i) => (i === seat ? { ...player, active: [] } : player)) }, worth, stays)
    const better = Math.max(0, ...waiting.map(({ value }) => value))
    const [weakest] = view.players[seat].active.map((active) => ({ id: active.id, value: worthOf(active, worth) + stays })).sort((a, b) => a.value - b.value)
    if (weakest && better > weakest.value + MARGIN) return { type: 'throwAway', seat, ritual: weakest.id }
  }
  const poor = stillHeld(view).find((id) => usual(id) < poorest)
  if (poor !== undefined) return { type: 'throwAway', seat, ritual: poor }
  return { type: 'begin', seat }
}
