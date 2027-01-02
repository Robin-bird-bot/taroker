import { keyOf, type TableCard } from '../../../games/taroker/cards'
import { ritualOf } from '../../../games/taroker/state'
import type { TarokerScene } from '../tableData'
import type { Entry } from './strike'
import { withPlayer, without } from './table'

/*
 * One move can do many things: a hand is played, a Potion gives points for it, a Bounty pays a Tarot. The log lists
 * them in order, but the view only says how it all ended. This works out how things stood after each of them, going
 * back from the last to the first and taking away what each one brought. So each can be shown by itself.
 */

/** The view after each new entry of the log, by its place there. The one before the first new entry is there too. */
export function afterEach(from: TarokerScene, to: TarokerScene, start: number): Map<number, TarokerScene> {
  const views = new Map([[to.log.length - 1, to]])
  let view = to
  for (let at = to.log.length - 1; at >= start; at--) {
    view = before(view, from, at)
    views.set(at - 1, view)
  }
  return views
}

const BY_DRAWING = [238, 240]

/** The view without the last entry of its log. */
function before(view: TarokerScene, from: TarokerScene, at: number): TarokerScene {
  const entry = view.log[at]
  // What is being asked came last. A Tarot asks as a part of its own show.
  const pending = view.log[at - 1]?.type === 'tarot' && view.pending?.type !== 'pick' ? view.pending : null
  const next: TarokerScene = { ...view, log: view.log.slice(0, at), pending }
  if (entry.type === 'roundEnd') {
    return {
      ...next, phase: 'playing', turn: from.turn, winners: [], champions: [], tiebreakNext: false,
      players: next.players.map((player, seat) => ({ ...player, wins: from.players[seat].wins, constellations: from.players[seat].constellations })),
    }
  }
  if (entry.type === 'burden') return withoutBurden(next, entry)
  return entry.type === 'ritual' ? takenBack(next, entry) : next
}

/** One that came goes away again, and one that is gone comes back. */
function withoutBurden(view: TarokerScene, { seat, burden, did, stacks = 0, suit }: Entry<'burden'>): TarokerScene {
  if (did === 'got') {
    return withPlayer(view, seat, ({ burdens }) => ({
      burdens: burdens.flatMap((each) => (each.id !== burden ? [each] : each.stacks > stacks ? [{ ...each, stacks: each.stacks - stacks }] : [])),
    }))
  }
  if (did !== 'cured' && did !== 'ended') return view
  return withPlayer(view, seat, ({ burdens }) => ({ burdens: [{ id: burden, stacks, ...(suit && { suit }) }, ...burdens] }))
}

function takenBack(view: TarokerScene, entry: Entry<'ritual'>): TarokerScene {
  const { seat, ritual, did, points = 0, tarots = 0, cards = 0, own } = entry
  const which = ritualOf(ritual)
  const isYou = seat === view.you
  let next = view
  if (did === 'gave' && points) {
    next = withPlayer(next, seat, ({ score, gains }) => ({
      score: score - points,
      gains: gains.map((each) => (each.ritual === ritual ? { ritual, points: each.points - points } : each)).filter((each) => each.points !== 0),
    }))
  }
  if (tarots && (did === 'gave' || which === 83)) {
    next = withPlayer(next, seat, ({ tarotsInHand }) => ({ tarotsInHand: tarotsInHand - tarots }))
    if (isYou) next = { ...next, tarots: next.tarots.slice(0, -tarots) }
  }
  if (isYou && did === 'back') return { ...next, rituals: next.rituals.filter((id) => id !== ritual && id !== entry.with) }
  if (!isYou || (did !== 'gave' && did !== 'chose')) return next

  /** The newest cards of the hand go back on the pile, and these come back. */
  const hand = (drawn: number, back: TableCard[], discards = next.discards): TarokerScene => ({
    ...withPlayer(next, seat, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw + drawn })),
    hand: [...next.hand.slice(0, Math.max(0, next.hand.length - drawn)), ...back],
    discards,
  })
  const thrown = next.discards.slice(next.discards.length - cards)
  const kept = next.discards.slice(0, next.discards.length - cards)
  // Tome of Monsters eats cards, and as many new ones come.
  if (which === 244) return hand(own?.cards?.length ?? 0, own?.cards ?? [])
  if (BY_DRAWING.includes(which)) return hand(cards, [])
  if (which === 235) return { ...hand(1, []), hand: without(next.hand, own?.cards ?? []) }
  if (which === 60) return { ...next, hand: without(next.hand, own?.cards ?? []), discards: [...next.discards, ...(own?.cards ?? [])] }
  if (which === 52) return hand(next.hand.length, thrown, kept)
  if (which === 61) return hand(cards, thrown, kept)
  if (which === 67) return hand(0, thrown, kept)
  if (which === 50) return { ...next, rituals: next.rituals.slice(0, -1) }
  return next
}

/** Cards kept with Tome of Dimensions: they never leave the hand between two rounds. */
export function keptCards(from: TarokerScene, to: TarokerScene): TableCard[] {
  const last = from.log.findLastIndex(({ type }) => type === 'round')
  const kept = from.log.slice(last).find((entry) => entry.type === 'ritual' && ritualOf(entry.ritual) === 243 && entry.seat === from.you)
  const count = kept?.type === 'ritual' ? (kept.cards ?? 0) : 0
  const held = new Set(from.hand.map(keyOf))
  return to.hand.slice(0, count).filter((card) => held.has(keyOf(card)))
}
