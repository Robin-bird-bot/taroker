import { isJoker } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { TableCard } from '../cards'
import { constellation } from '../constellations'
import { having, RITUALS, worksOf } from '../rituals'
import { cardsOf } from '../decks'
import { ritualOf } from '../state'
import type { TarokerView } from '../view'
import { FULL_DECK } from './terms'

/* Which cards somebody could still draw. Everyone has a deck of their own and knows what is in it. */

const nameOf = (card: TableCard) => (isJoker(card) ? 'joker' : `${card.rank} ${card.suit}`)

/** What their deck is made of this round, without what is known to be out of it. What others have put into a deck of their own nobody knows, so it is taken for an ordinary one. */
export function deckOf(view: TarokerView, seat: Seat): TableCard[] {
  const { constellation: sky, players, log } = view
  const turned = constellation(sky).turnsDeck
  const works = worksOf(players[seat].active)
  const lacking = having(works, 'lacks')
  // Some Rituals take ranks or suits out for the whole game. That is told to everyone when it happens.
  const gone = log.flatMap((entry) => (entry.type === 'ritual' && entry.seat === seat && entry.did === 'chose' && FOR_GOOD.has(ritualOf(entry.ritual)) ? [{ ranks: entry.ranks ?? [], suits: entry.suits ?? [] }] : []))
  const all = seat === view.you && view.deck ? cardsOf(view.deck) : FULL_DECK
  return all.filter((card) => isJoker(card) || (!lacking.some((work) => RITUALS[work.id].lacks!(card, work)) && !gone.some(({ ranks, suits }) => ranks.includes(card.rank) || suits.includes(card.suit)))).map(
    (card): TableCard => (turned && !isJoker(card) ? turned(card) : card),
  )
}
/** The Sigils that take cards out of a deck for good. Only what they say in the log is used. */
const FOR_GOOD = new Set([57, 58])

/** The cards of their deck that this player has not seen yet this round, in no order. With `remembers` below 1 it forgets some of what has gone by. */
export function unseenBy(view: TarokerView, remembers = 1): TableCard[] {
  const { you, players, hand, discards } = view
  const gone = [...discards, ...players[you].played.flatMap(({ cards }) => cards.map(({ card }) => card))]
  // What lies longest is forgotten first.
  const known = [...hand, ...gone.slice(Math.round(gone.length * (1 - remembers)))]
  const seen = new Map<string, number>()
  for (const card of known) seen.set(nameOf(card), (seen.get(nameOf(card)) ?? 0) + 1)
  return deckOf(view, you).filter((card) => {
    const times = seen.get(nameOf(card)) ?? 0
    if (times > 0) seen.set(nameOf(card), times - 1)
    return times === 0
  })
}
