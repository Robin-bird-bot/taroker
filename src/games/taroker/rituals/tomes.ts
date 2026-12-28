import { isJoker, RANKS, SUITS, type Rank, type SuitedCard } from '../../../engine/cards'
import { random, randomBelow, shuffle } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { isFace, isNumber, keyOf, turnInto, type TableCard } from '../cards'
import { activeOf, arrange, banish, changeActive, handsPerTurn, settle, takeIn, throwOut } from '../drawing'
import { later, soon } from '../tasks'
import { noteRitual, tarotOf, withPlayer, type RitualId, type TarokerState, type TarotId } from '../state'
import type { TarokerView } from '../view'
import { RITUALS, typeOf, worksOf } from '.'
import { ask, asksRanks, drawMore, oneOf, randomRank, setRanks } from './asking'
import type { RitualEffect } from './effect'
import { pull, pulls, swap, swaps } from './onTheTable'

const isRank = (...ranks: Rank[]) => (card: TableCard) => !isJoker(card) && ranks.includes(card.rank)
const hasWorkRank = (card: SuitedCard, { ranks = [] }: { ranks?: Rank[] }) => ranks.includes(card.rank)

/** The Potions the other players have in play. */
const potionsOfOthers = (players: { active: TarokerView['players'][number]['active'] }[], you: Seat): RitualId[] => [
  ...new Set(players.flatMap(({ active }, seat) => (seat === you ? [] : worksOf(active).map(({ id }) => id).filter((id) => typeOf(id) === 'potion')))),
]
const copyPotion = (state: TarokerState, seat: Seat, potion: RitualId) =>
  noteRitual(changeActive(state, seat, 81, () => ({ copies: potion })), seat, 81, 'chose', {
    with: potion,
    at: state.players.findIndex(({ active }, other) => other !== seat && worksOf(active).some(({ id }) => id === potion)),
  })

/** Shows a player's Tarots, to copy one. */
const askTarot = (state: TarokerState, seat: Seat, from: Seat) =>
  ask(state, seat, 83, 'tarots', [...new Set(state.players[from].tarots.map(tarotOf))], [1, 1], from)

/** Tome of Martyrs: the Kings that give another play. The others give another discard. */
const givesPlay = (card: TableCard) => !isJoker(card) && (card.suit === 'pentagrams' || card.suit === 'wands')
/** How much likelier Tome of Expense makes a face card. It comes to about 3 in 10 draws instead of a little over 2. */
const FACE_WEIGHT = 1.6

export const TOMES: Record<number, RitualEffect> = {
  /* Scouting */ 75: {
    turns(card, drawn, _, seed) {
      if (card.rank !== drawn.rank || !isRank('3', '5', '7', '9')(card)) return [card, seed]
      const [rank, next] = oneOf(RANKS.filter((other) => other !== card.rank), seed)
      return [{ suit: card.suit, rank }, next]
    },
  },
  /* Cardsmith */ 77: {
    turnStarts(state, seat) {
      const [suit, seed] = oneOf(SUITS, state.seed)
      const changes = isRank('2', '4', '6', '8')
      return withPlayer({ ...state, seed }, seat, ({ hand }) => ({
        hand: hand.map((card) => (changes(card) && !isJoker(card) && card.suit !== suit ? turnInto(card, { suit, rank: card.rank }) : card)),
      }))
    },
  },
  /* Shapeshift */ 78: {
    reading: { emptyJokers: true },
    enters: settle,
    settles(state, seat) {
      const { hand } = state.players[seat]
      if (hand.length === 0 || hand.some(isJoker)) return state
      const [chosen, seed] = oneOf(hand, state.seed)
      const [color, next] = randomBelow(2, seed)
      return withPlayer({ ...state, seed: next }, seat, () => ({ hand: hand.map((card) => (card === chosen ? turnInto(card, { joker: color === 0 ? 1 : 2 }) : card)) }))
    },
  },
  /* Traitors */ 79: {
    ...asksRanks(79, 4),
    lacks: hasWorkRank,
    chosen: (state, { seat }, picks) => banish(setRanks(state, seat, 79, picks), seat, ({ rank }) => picks.includes(rank)),
  },
  /* Stonewall */ 80: {
    ...asksRanks(80, 4),
    protects: (card, { ranks = [] }) => !isJoker(card) && ranks.includes(card.rank),
    chosen: (state, { seat }, picks) => setRanks(state, seat, 80, picks),
  },
  /* Morphing */ 81: {
    problem: (view) => (potionsOfOthers(view.players, view.you).length === 0 ? 'Nobody else has a Potion in play.' : null),
    enters(state, seat) {
      if (activeOf(state, seat, 81)?.copies) return state
      const potions = potionsOfOthers(state.players, seat)
      return potions.length === 1 ? copyPotion(state, seat, potions[0]) : ask(state, seat, 81, 'rituals', potions.map(String))
    },
    chosen: (state, { seat }, [potion]) => copyPotion(state, seat, Number(potion)),
  },
  /* Nobility */ 82: {
    turns(card, drawn, _, seed) {
      if (card.rank !== drawn.rank || !isRank('9', '10')(card)) return [card, seed]
      const [luck, afterLuck] = random(seed)
      if (luck >= 0.5) return [card, afterLuck]
      const [rank, next] = oneOf<Rank>(['J', 'Q', 'K'], afterLuck)
      return [{ suit: card.suit, rank }, next]
    },
  },
  /* Secrets */ 83: {
    enters(state, seat) {
      const others = state.players.flatMap(({ tarots }, other) => (other !== seat && tarots.length > 0 ? [other] : []))
      return others.length === 1 ? askTarot(state, seat, others[0]) : ask(state, seat, 83, 'players', others.map(String))
    },
    chosen(state, { seat, of, from }, [picked]) {
      if (of === 'players') return askTarot(state, seat, Number(picked))
      const tarot = picked as TarotId
      const next = withPlayer(state, seat, ({ tarots }) => ({ tarots: [...tarots, `${tarot}~${state.log.length}` as const] }))
      return noteRitual(next, seat, 83, 'chose', { at: from, tarots: 1, own: { tarot } })
    },
  },
  /* Martyrs */ 84: {
    options: ({ hand }) => hand.filter(isRank('K')).map((card) => ({ cards: [keyOf(card)] })),
    use(state, seat, { cards }) {
      const king = state.players[seat].hand.find((card) => cards.includes(keyOf(card)))!
      const next = withPlayer(state, seat, (player) =>
        givesPlay(king) ? { handsLeft: player.handsLeft + handsPerTurn(player) } : { discardsLeft: player.discardsLeft + 1 },
      )
      return throwOut(noteRitual(next, seat, 84, 'power', { cards: 1, suits: isJoker(king) ? [] : [king.suit] }), seat, cards, false)
    },
  },
  /* Portals */ 235: {
    ...asksRanks(235, 1, RANKS.filter((rank) => isNumber({ rank }))),
    chosen: (state, { seat }, picks) => setRanks(state, seat, 235, picks),
    turnEnds: (state, seat, threw) => (threw ? later(state, { do: 'late', seat, ritual: 235, count: 1 }) : state),
    late(state, seat) {
      const ranks = activeOf(state, seat, 235)?.ranks ?? []
      const there = state.players[seat].draw.filter(isRank(...ranks))
      if (there.length === 0) return state
      const [card, seed] = oneOf(there, state.seed)
      const next = withPlayer({ ...state, seed }, seat, ({ draw }) => ({ draw: draw.filter((other) => other !== card) }))
      return takeIn(noteRitual(next, seat, 235, 'gave', { cards: 1, own: { cards: [card] } }), seat, [card])
    },
  },
  /* Rituals */ 236: {
    notOffered: true,
    turnEnds: (state, seat) => (state.players[seat].turns === 1 ? later(state, { do: 'late', seat, ritual: 236, count: 3 }) : state),
    late(state, seat, count) {
      const canOffer = (id: RitualId) => !RITUALS[id].notOffered && (id !== 81 || potionsOfOthers(state.players, seat).length > 0)
      const { ritualDeck, usedRituals } = state.players[seat]
      let seed = state.seed
      let deck = ritualDeck
      let used = usedRituals
      if (deck.filter(canOffer).length < count) {
        ;[deck, seed] = shuffle([...deck, ...used], seed)
        used = []
      }
      const [offers, next] = shuffle(deck.filter(canOffer), seed)
      return ask(withPlayer({ ...state, seed: next }, seat, () => ({ ritualDeck: deck, usedRituals: used })), seat, 236, 'rituals', offers.slice(0, count).map(String))
    },
    chosen(state, { seat }, [picked]) {
      const id = Number(picked)
      // The other two were seen, so the deck is shuffled again.
      const [ritualDeck, seed] = shuffle(state.players[seat].ritualDeck.filter((other) => other !== id), state.seed)
      const next = withPlayer({ ...state, seed }, seat, ({ active, usedRituals }) => ({
        ritualDeck,
        usedRituals: [...usedRituals, 236],
        active: active.map((each) => (each.id === 236 ? { id } : each)),
      }))
      return soon(noteRitual(next, seat, id, 'placed', { via: 236 }), { do: 'enter', seat, ritual: id, isAgain: false })
    },
  },
  /* Nightmares */ 237: {
    enters(state, seat) {
      const [ranks, seed] = shuffle(RANKS, state.seed)
      return ask({ ...state, seed }, seat, 237, 'ranks', ranks.slice(0, 3))
    },
    chosen: (state, { seat }, picks) =>
      state.inRound.reduce((next, other) => banish(next, other, ({ rank }) => picks.includes(rank)), setRanks(state, seat, 237, picks)),
  },
  /* Escape */ 238: {
    discarded(state, seat, cards, isTurn) {
      const count = 2 * cards.filter(isRank('A', '10', 'J')).length
      if (count === 0) return state
      return isTurn ? later(state, { do: 'late', seat, ritual: 238, count }) : RITUALS[238].late!(state, seat, count)
    },
    late: (state, seat, count) => drawMore(state, seat, 238, count),
  },
  /* Expense */ 239: {
    arranges(deck, seed) {
      const keyed = deck.map((card) => {
        let value: number
        ;[value, seed] = random(seed)
        return { card, place: value ** (1 / (!isJoker(card) && isFace(card) ? FACE_WEIGHT : 1)) }
      })
      return [keyed.sort((a, b) => b.place - a.place).map(({ card }) => card), seed]
    },
    enters: (state, seat, isAgain) => (isAgain ? state : arrange(state, seat)),
  },
  /* Dew */ 240: {
    turnStarts(state, seat) {
      const { turns, handsLeft } = state.players[seat]
      const isLast = handsLeft <= handsPerTurn(state.players[seat]) && !activeOf(state, seat, 240)?.isSpent
      if (turns !== 1 && !isLast) return state
      return drawMore(isLast ? changeActive(state, seat, 240, () => ({ isSpent: true })) : state, seat, 240, 3)
    },
  },
  /* Transport */ 241: {
    ...randomRank(241),
    options: (view, { ranks = [] }) => swaps(view, ranks),
    use(state, seat, { cards: [key], on }) {
      const [next, took, put] = swap(state, seat, key, { ...on!, card: on!.card! })
      return takeIn(noteRitual(next, seat, 241, 'power', { on, took, put }), seat, [took])
    },
  },
  /* Attraction */ 242: {
    ...randomRank(242),
    options: (view, { ranks = [] }) => pulls(view, ranks),
    use(state, seat, { on, to }) {
      const [next, took] = pull(state, seat, { ...on!, card: on!.card! }, to!)
      return noteRitual(next, seat, 242, 'power', { on, to, took })
    },
  },
  /* Dimensions */ 243: {
    asksAtEnd: true,
    late(state, seat) {
      // The Fool's Joker is gone when the round ends.
      const cards = state.players[seat].hand.filter((card) => card.extra === undefined).map(keyOf)
      return ask(state, seat, 243, 'hand', cards, [0, cards.length])
    },
    chosen: (state, { seat }, picks) => noteRitual(withPlayer(state, seat, () => ({ kept: picks })), seat, 243, 'chose', { cards: picks.length }),
  },
  /* Monsters */ 244: { eats: isRank('2', '3', '4'), enters: settle },
}
