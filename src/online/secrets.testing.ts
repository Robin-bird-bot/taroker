/**
 * Shared by the tests: does anything reach a device that its player may not know? Every hidden thing in a game gets a mark, and
 * then the marks are looked for in what would be sent. What counts as hidden is written down here once more, on purpose
 * without a look at how the games do it.
 */
import type { TableCard } from '../games/taroker/cards'
import type { LogEntry as TarokerEntry, Player, TarokerState } from '../games/taroker/state'
import { WATCHER } from '../engine/turns'
import { isOpen as isFaceUp, type Held } from '../games/warot/cards'
import { shownBy } from '../games/warot/eyes'
import type { LogEntry as WarotEntry } from '../games/warot/log'
import type { Auction, Lane, Lot, Perk, Player as WarotPlayer, WarotState } from '../games/warot/state'
import { roundId, watchedBy, type TournamentState } from '../games/warot/tournament'

const MARK = '§secret'
let count = 0
/** The same card with a mark that says where it was. */
const marked = <Thing extends object>(where: string, thing: Thing): Thing => ({ ...thing, mark: `${MARK} ${where} ${count++}` })
const all = <Thing extends object>(where: string, things: readonly Thing[]): Thing[] => things.map((thing) => marked(where, thing))

/** Everything in a game of Taroker that `seat` may not know. */
export function markTaroker(state: TarokerState, seat: number): TarokerState {
  const { pending, phase, log } = state
  const isOpen = phase === 'roundEnd' || phase === 'gameOver'
  const asked = pending?.seat === seat ? pending : null
  /** Cards on top of someone's draw pile that are being shown to this player. */
  const shownOf = (whose: number) => (asked?.type === 'cards' && asked.from === whose ? asked.count : 0)
  const began = log.findLastIndex(({ type }) => type === 'round')
  const played = (player: Player, whose: number) =>
    player.played.map((hand) => (hand.faceDown && whose !== seat && !isOpen ? { ...hand, cards: hand.cards.map((each) => ({ ...each, card: marked('face down', each.card) })) } : hand))
  const players = state.players.map((player, whose): Player => {
    const mine = whose === seat
    const draw = player.draw.map((card, i) => (i < shownOf(whose) || (mine && asked) ? card : mine && player.active.length > 0 && i < 8 ? card : marked('draw pile', card)))
    const common = { draw, played: played(player, whose), tarotDeck: player.tarotDeck.map((id) => `${id}${MARK} deck` as typeof id), ...(player.deck && !mine && { deck: { ...player.deck, tarots: { [`${MARK} own deck`]: 1 } as never } }) }
    if (mine) return { ...player, ...common, hand: player.hand.map((card) => (card.marks?.blind ? marked('blind', card) : card)), aside: all('own aside', player.aside), away: all('own away', player.away) }
    return {
      ...player,
      ...common,
      hand: all('hand', player.hand),
      discards: all('discards', player.discards),
      aside: all('aside', player.aside),
      away: all('away', player.away),
      kept: player.kept.map(() => `${MARK} kept`),
      sky: { ...player.sky, held: player.sky.held.map(() => `${MARK} held`) },
    }
  })
  const line = (entry: TarokerEntry, at: number): TarokerEntry => {
    if (!('seat' in entry) || entry.seat === seat) return entry
    if (entry.type === 'discard') return { ...entry, cards: all('log discard', entry.cards), ...(entry.unseen && { unseen: { [`${MARK} unseen`]: MARK } }) }
    if (entry.type === 'play') {
      const isDown = entry.hand.faceDown && at > began && !isOpen
      return { ...entry, ...(entry.unseen && { unseen: { [`${MARK} unseen`]: MARK } }), hand: isDown ? { ...entry.hand, name: `${MARK} name`, cards: entry.hand.cards.map((each) => ({ ...each, card: marked('log face down', each.card) })) } : entry.hand }
    }
    if ('own' in entry && entry.own) {
      const own = { ...entry.own, cards: all('log own', (entry.own as { cards?: TableCard[] }).cards ?? []), note: `${MARK} own` }
      return { ...entry, own } as TarokerEntry
    }
    return entry
  }
  const secrets = pending && pending.seat !== seat && 'options' in pending ? { ...pending, options: pending.options.map(() => `${MARK} option`), ...('memo' in pending && { memo: [`${MARK} memo`] }) } : pending
  return { ...state, players, log: log.map(line), pending: secrets as TarokerState['pending'] }
}
/** The names of others' Tarots, and what is on their altar, cannot carry a mark without upsetting the rules. So these are given names that only they have. */
export function markHands(state: TarokerState, seat: number): TarokerState {
  if (state.pending?.seat === seat) return state
  return {
    ...state,
    players: state.players.map((player, whose) => (whose === seat ? player : { ...player, tarots: player.tarots.map((id) => `${id}~${MARK}` as typeof id), usedRituals: [], themes: player.themes && ([MARK] as never) })),
  }
}

/** Gems, spells, War items and spoils, what somebody is turning over, and what is in a pack they are opening. */
const goods = (player: WarotPlayer): Partial<WarotPlayer> => {
  const secret = (where: string) => () => `${MARK} ${where}` as never
  const [step, ...todo] = player.todo
  return {
    ...(player.goods && {
      goods: {
        ...player.goods, gems: player.goods.gems.map(secret('gem')), items: player.goods.items.map(secret('item')), spoils: player.goods.spoils.map(secret('spoil')),
        tomes: player.goods.tomes.map(() => ({ key: `${MARK} tome`, id: `${MARK} tome` })), owed: player.goods.owed.map(secret('pay')),
      },
    }),
    ...(player.slots && { slots: player.slots.map((key) => key && `${MARK} slot`) }),
    ...(player.chosen && { chosen: player.chosen.map(secret('choice')) }),
    ...(step?.type === 'pack' && { todo: [{ ...step, options: step.options && step.options.map(secret('pack')) }, ...todo] }),
  }
}
/** What the others see in a lot when everyone has brought a deck. */
const others = (lot: Lot, seat: number): Lot => ({ ...lot, ...(lot.theirs && { theirs: lot.theirs.map((ware, whose) => (whose === seat ? ware : ({ item: `${MARK} what others see`, spell: `${MARK} what others see` } as never))) }) })
/** What is left of the decks of the others. */
const left = (player: WarotPlayer): Partial<WarotPlayer> => (player.own ? { own: { tarots: {}, perks: {}, spells: { [`${MARK} deck of their own`]: 1 }, items: {} } } : {})
/** What the others have laid on the lots, until it is settled. */
const pouches = (auction: Auction, seat: number): Auction => ({
  ...auction,
  lots: auction.lots.map((lot) => ({
    ...others(lot, seat), bids: lot.bids.map((bid) => (auction.stage === 'over' || bid.by === seat || bid.open || auction.bidders[seat]?.sees.includes(lot.key) ? bid : { ...bid, gem: `${MARK} pouch` as never, worth: `${MARK} pouch` as never })),
  })),
})

/** What somebody chooses between rounds. How things were before that is known. */
const chosen = (player: WarotPlayer): Pick<WarotPlayer, 'spare' | 'tarots'> => {
  const perk = (each: Perk) => marked('chosen perk', each)
  return { spare: player.spare.map(perk), tarots: player.tarots.map((tarot) => marked('chosen Tarot', { ...tarot, perks: tarot.perks.map((each) => each && perk(each)) })) }
}
/** In a tournament there is one more moment between rounds: before the next one begins, when nothing is chosen any more. */
const isChoosing = ({ phase, inTournament, log }: WarotState) => phase === 'between' && !(inTournament && log.length === 0)

/** Everything in a game of Warot that `seat` may not know. Whoever only watches may not know what either of them does not. */
export function markWarot(state: WarotState, seat: number): WarotState {
  const { pending, phase } = state
  // An orb shows one rank to both, in the hands too.
  const shown = phase === 'between' ? [] : state.players.flatMap(({ plans = [] }) => plans.flatMap(({ id, rank }) => (id === 'revelation' ? [rank] : [])))
  const inHand = (each: Held) => ('rank' in each.card && shown.includes(each.card.rank) && !each.marks?.hidden ? each : { ...each, card: marked('hand', each.card) })
  const ended = state.log.findLastIndex(({ type }) => type === 'roundEnd')
  const players = state.players.map((player, whose) => {
    const judges = phase === 'between' && state.players[seat]?.todo[0]?.type === 'judge' && whose !== seat
    const deck = player.deck.map((each, i) => (judges && i < 5 ? each : { ...each, card: marked('deck', each.card) }))
    if (whose === seat) return { ...player, deck }
    return { ...player, ...goods(player), ...left(player), ...(seat === WATCHER && { spare: all('perk not in use', player.spare) }), ...(isChoosing(state) && chosen(player)), deck, hand: player.hand.map(inHand), lanes: player.lanes.map((each, lane) => (each && !isFaceUp(each) && !shownBy(state, seat, lane as Lane) ? { ...each, card: marked('lane', each.card) } : each)), lost: player.lost.map((each) => (each.marks?.hidden ? { ...each, card: marked('lost', each.card) } : each)) }
  })
  const line = (entry: WarotEntry, at: number): WarotEntry => {
    if (entry.type === 'lot' && entry.got && entry.winner !== seat) return { ...entry, got: { item: `${MARK} log won` } }
    // Of a card that became another one they know what everybody saw.
    if ((entry.type === 'cast' || entry.type === 'weather') && entry.changed) {
      return { ...entry, changed: entry.changed.map((one) => (one.seat === seat ? one : { ...one, from: one.fromOpen || !one.from ? one.from : marked('log from', one.from), to: one.toOpen || !one.to ? one.to : marked('log to', one.to) })) }
    }
    if (!('seat' in entry) || entry.seat === seat) return entry
    if (phase === 'between' && at > ended && ['took', 'attached', 'deleted', 'unpacked'].includes(entry.type)) return marked('log chosen', entry)
    if (entry.type === 'draw') return { ...entry, cards: entry.cards.map((card) => card && marked('log draw', card)) }
    if (entry.type === 'play' && !entry.open && entry.card) return { ...entry, card: marked('log play', entry.card) }
    if (entry.type === 'marked' && entry.card) return { ...entry, card: marked('log marked', entry.card) }
    if (entry.type === 'armed') return { ...entry, card: marked('log armed', entry.card) }
    if (entry.type === 'paid') return { ...entry, won: entry.won.map(() => `${MARK} log gem` as never), lost: entry.lost.map(() => `${MARK} log gem` as never) }
    if (entry.type === 'unpacked') return { ...entry, kept: [`${MARK} log pack` as never] }
    if (entry.type === 'morphed') return { ...entry, card: entry.card && marked('log morphed', entry.card), cards: entry.cards.map((card) => card && marked('log morphed', card)) }
    if (entry.type === 'handed' && entry.to !== seat) return { ...entry, cards: entry.cards.map((card) => card && marked('log handed', card)) }
    return entry
  }
  const quiet = pending?.type === 'choice' && pending.seat !== seat ? { ...pending, what: `${MARK} what` as never } : pending
  return { ...state, players, log: state.log.map(line), pending: quiet, ...(state.auction && { auction: pouches(state.auction, seat) }), ...(state.unsold && { unsold: state.unsold.map((lot) => others(lot, seat)) }) }
}

/** Everything in a tournament that `seat` may not know. Of a round they are not in, that is everything, unless they look into it. */
export function markTournament(state: TournamentState, seat: number, watched: number | null = null): TournamentState {
  const held = (list: readonly Held[], where: string) => list.map((each) => ({ ...each, card: marked(where, each.card) }))
  const perks = (list: readonly Perk[]): Perk[] => list.map((perk) => ({ ...perk, key: `${MARK} perk` }))
  const hidden = (player: WarotPlayer): WarotPlayer => ({
    ...player, ...goods(player), ...left(player), deck: held(player.deck, 'bench deck'), hand: held(player.hand, 'bench hand'), lost: held(player.lost, 'bench lost'), spare: perks(player.spare),
    lanes: player.lanes.map((each) => each && { ...each, card: marked('bench lane', each.card) }),
  })
  const strange = (game: WarotState, me = -1): WarotState => ({ ...game, players: game.players.map((player, whose) => ({ ...hidden(player), ...(whose !== me && isChoosing(game) && chosen(player)) })), log: game.log.map((entry) => ({ ...entry, type: `${MARK} log` }) as never) })
  return {
    ...state,
    unsold: state.unsold?.map((lot) => ({ ...others(lot, WATCHER), ware: { item: `${MARK} unsold` } })),
    halls: state.halls?.map(({ seats, game }) => {
      const me = seats.indexOf(seat)
      // Of the other auction they only know who is there.
      return { seats, game: me >= 0 ? markWarot(game, me) : { ...strange(game), auction: game.auction && { ...game.auction, lots: game.auction.lots.map((lot) => ({ ...others(lot, WATCHER), ware: { item: `${MARK} lot` } })) } } }
    }),
    entrants: state.entrants.map((entrant, whose) => ({ ...entrant, player: { ...hidden(entrant.player), ...(state.phase === 'tarots' && whose !== seat && chosen(entrant.player)) }, options: whose === seat ? entrant.options : entrant.options && [`${MARK} option` as never] })),
    duels: state.duels.map((duel, at) => {
      const me = duel.seats.indexOf(seat)
      if (watched !== null && roundId(state.round, at) === watched && me < 0 && watchedBy(state, seat, watched)) {
        return { ...duel, game: duel.end ? strange(duel.game) : markWarot(duel.game, WATCHER), end: duel.end && { ...duel.end, game: markWarot(duel.end.game, WATCHER) } }
      }
      const mark = (game: WarotState) => (me < 0 ? strange(game) : markWarot(game, me))
      const isLooking = me >= 0 && duel.end?.looking[me] === true
      // While they look at how the round ended, they are not told what the other one does already.
      return { ...duel, game: isLooking ? strange(duel.game, me) : mark(duel.game), end: duel.end && { ...duel.end, game: mark(duel.end.game) } }
    }),
  }
}

/** Every mark in a text, without the number, so that the same leak is listed once. */
export const marksIn = (text: string) => [...new Set([...text.matchAll(/§secret ?([a-z ]*)/g)].map(([, where]) => where.trim() || 'name'))]
