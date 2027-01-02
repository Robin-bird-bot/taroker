import { shuffle, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { mark, type TableCard } from '../cards'
import { RITUAL_IDS } from '../rituals'
import { tarotsOf } from '../decks'
import { ordinaryTarots } from '../settings'
import { newSkies } from '../skies'
import { CLEAR_SKY, isCopy, ritualOf, tarotOf, type HeldTarot, type LogEntry, type Player, type TarokerState } from '../state'
import type { PublicPlayer, TarokerView } from '../view'
import { deckOf, unseenBy } from './unseen'

/*
 * A complete table that fits everything this player sees. What it cannot see is filled in by chance: the order of its own
 * deck, and everything the others hold. Moves can be tried there by the rules themselves, without knowing any secret.
 */

const nameOf = (card: TableCard) => ('joker' in card ? 'joker' : `${card.rank} ${card.suit}`)

/** The Tarots that are in their own deck besides those they hold. */
function ownTarots({ settings, deck, tarots }: TarokerView): HeldTarot[] {
  if (!deck) return ordinaryTarots(settings).filter((held) => !tarots.includes(held))
  const mine = tarots.filter((held) => !isCopy(held)).map(tarotOf)
  return tarotsOf(deck).map((id, i): HeldTarot => `${id}#${i + 10}`).filter((held) => {
    const at = mine.indexOf(tarotOf(held))
    if (at >= 0) mine.splice(at, 1)
    return at < 0
  })
}

export function guess(view: TarokerView, seed: Seed): TarokerState {
  const mix = <T>(list: readonly T[]): T[] => {
    let mixed: T[]
    ;[mixed, seed] = shuffle(list, seed)
    return mixed
  }
  const { you, settings, dealer, round, tiebreak, inRound, phase, turn, soFar, constellation, roll, raceOver } = view
  const open = ({ name, wins, constellations, played, handsLeft, discardsLeft, lastTurn, turns, active, gains, burdens, owed, sky }: PublicPlayer) => ({
    name, wins, constellations, played, handsLeft, discardsLeft, lastTurn, turns, active, gains, burdens, owed,
    extraDraws: 0, usedTarots: [], usedRituals: [], choosing: null, gone: { suits: [], ranks: [] }, away: [], aside: [], lasting: [], kept: [],
    sky: { ...CLEAR_SKY, ...sky },
  })
  const mine = (player: PublicPlayer): Player => {
    const next = new Set(view.nextCards.map(nameOf))
    const unseen = mix(unseenBy(view).filter((card) => !next.has(nameOf(card))))
    const missing = player.cardsToDraw + view.blind.length - view.nextCards.length - unseen.length
    if (missing > 0) unseen.push(...mix(deckOf(view, you)).slice(0, missing))
    const hand = [...view.hand]
    for (const { key, at } of view.blind) hand.splice(at, 0, mark(unseen.pop() ?? { joker: 1 }, { blind: Number(key.slice(key.lastIndexOf('-') + 1)) }))
    return {
      ...open(player), hand, discards: view.discards, draw: [...view.nextCards, ...unseen].slice(0, player.cardsToDraw),
      tarots: view.tarots, themes: view.themes, tarotDeck: mix(ownTarots(view)).slice(0, view.tarotsToDraw),
      rituals: view.rituals, ritualDeck: mix(view.ritualDeck), usedRituals: view.usedRituals,
      choosing: player.isChoosing && phase === 'rituals' ? { altar: view.altar, isReady: false, before: { active: player.active, rituals: view.rituals.length } } : null,
    }
  }
  const other = (player: PublicPlayer, seat: Seat): Player => {
    const gone = new Map<string, number>()
    for (const { cards } of player.played) for (const { card } of cards) if (card.from === undefined || card.from === seat) gone.set(nameOf(card), (gone.get(nameOf(card)) ?? 0) + 1)
    const deck = deckOf(view, seat)
    const cards = mix(deck.filter((card) => {
      const times = gone.get(nameOf(card)) ?? 0
      if (times > 0) gone.set(nameOf(card), times - 1)
      return times === 0
    }))
    // Some Rituals add cards. Nobody knows which, so they are any cards of the deck.
    const missing = player.cardsInHand + player.cardsToDraw - cards.length
    if (missing > 0) cards.push(...mix(deck).slice(0, missing))
    const tarots = mix(ordinaryTarots(settings))
    const rituals = mix(RITUAL_IDS.filter((id) => !player.active.some((each) => ritualOf(each.id) === id)))
    return {
      ...open(player), hand: cards.slice(0, player.cardsInHand), draw: cards.slice(player.cardsInHand, player.cardsInHand + player.cardsToDraw), discards: [],
      choosing: player.isChoosing && phase === 'rituals' ? { altar: [], isReady: false, before: { active: player.active, rituals: player.ritualsInHand } } : null,
      tarots: tarots.slice(0, player.tarotsInHand), themes: [], tarotDeck: tarots.slice(player.tarotsInHand),
      rituals: rituals.slice(0, player.ritualsInHand), ritualDeck: rituals.slice(player.ritualsInHand),
    }
  }
  return {
    seed, settings, dealer, round, tiebreak, inRound, phase, turn, soFar, constellation, roll, raceOver,
    veiled: {}, pending: null, todo: [], skies: newSkies(), winners: [], champions: [],
    players: view.players.map((player, seat) => (seat === you ? mine(player) : other(player, seat))),
    // Nobody is told what others threw away, only how many.
    log: view.log.map((entry): LogEntry => (entry.type === 'discard' ? { type: 'discard', round: entry.round, seat: entry.seat, cards: Array<TableCard>(entry.count).fill({ joker: 1 }) } : entry)),
  }
}
