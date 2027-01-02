import { isJoker, RANKS, SUITS, type Rank, type SuitedCard } from '../../../engine/cards'
import { random, randomBelow, shuffle } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { isFace, isNumber, keyOf, turnInto, type TableCard } from '../cards'
import { activeOf, arrange, banish, changeActive, handsPerTurn, settle, takeIn, throwOut } from '../drawing'
import { later, soon } from '../tasks'
import { noteRitual, tarotOf, withPlayer, type Player, type RitualId, type TarokerState, type TarotId } from '../state'
import { isTwice, takeBackToHand } from '../altar'
import { isRacing } from '../playing'
import { potionsOfOthers, RITUALS } from '.'
import { ask, asksRanks, drawMore, oneOf, randomRank, setRanks } from './asking'
import type { Copy, Gives, RitualEffect } from './effect'
import { pull, pulls, swap, swaps } from './onTheTable'

const isRank = (...ranks: Rank[]) => (card: TableCard) => !isJoker(card) && ranks.includes(card.rank)
const hasWorkRank = (card: SuitedCard, { ranks = [] }: { ranks?: Rank[] }) => ranks.includes(card.rank)

const copyPotion = (state: TarokerState, seat: Seat, ritual: RitualId, potion: RitualId) =>
  noteRitual(changeActive(state, seat, ritual, () => ({ copies: potion })), seat, ritual, 'chose', {
    with: potion,
    at: state.players.findIndex((player, other) => other !== seat && potionsOfOthers([player], -1).includes(potion)),
  })

/** Shows a player's Tarots, to copy one. */
const askTarot = (state: TarokerState, seat: Seat, ritual: RitualId, from: Seat) =>
  ask(state, seat, ritual, 'tarots', [...new Set(state.players[from].tarots.map(tarotOf))], [1, 1], from)

/** Tome of Martyrs: some Kings give another hand, or two with Relic of Swiftness, and the others another discard. */
const kingGives = (player: Pick<Player, 'active'>, king: TableCard): Gives =>
  !isJoker(king) && (king.suit === 'pentagrams' || king.suit === 'wands') ? { hands: handsPerTurn(player) } : { discards: 1 }
/** How much likelier Tome of Expense makes a face card. It comes to about 3 in 10 draws instead of a little over 2. */
const FACE_WEIGHT = 1.6

export const tomes = (of: Copy): Record<number, RitualEffect> => ({
  /* Scouting */ [of(75)]: {
    once: true,
    turns(card, drawn, _, seed) {
      if (card.rank !== drawn.rank || !isRank('3', '5', '7', '9')(card)) return [card, seed]
      const [rank, next] = oneOf(RANKS.filter((other) => other !== card.rank), seed)
      return [{ suit: card.suit, rank }, next]
    },
  },
  /* Cardsmith */ [of(77)]: {
    once: true,
    turnStarts(state, seat) {
      const [suit, seed] = oneOf(SUITS, state.seed)
      const changes = isRank('2', '4', '6', '8')
      return withPlayer({ ...state, seed }, seat, ({ hand }) => ({
        hand: hand.map((card) => (changes(card) && !isJoker(card) && card.suit !== suit ? turnInto(card, { suit, rank: card.rank }) : card)),
      }))
    },
  },
  /* Shapeshift */ [of(78)]: {
    once: true,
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
  /* Traitors */ [of(79)]: {
    ...asksRanks(of(79), 4),
    lacks: hasWorkRank,
    chosen: (state, { seat }, picks) => banish(setRanks(state, seat, of(79), picks), seat, ({ rank }) => picks.includes(rank)),
  },
  /* Stonewall */ [of(80)]: {
    ...asksRanks(of(80), 4),
    protects: (card, { ranks = [] }) => !isJoker(card) && ranks.includes(card.rank),
    chosen: (state, { seat }, picks) => setRanks(state, seat, of(80), picks),
  },
  /* Morphing */ [of(81)]: {
    isIdle: ({ players }, seat) => potionsOfOthers(players, seat).length === 0,
    enters(state, seat) {
      if (activeOf(state, seat, of(81))?.copies) return state
      const potions = potionsOfOthers(state.players, seat)
      if (potions.length === 0) return takeBackToHand(state, seat, of(81))
      return potions.length === 1 ? copyPotion(state, seat, of(81), potions[0]) : ask(state, seat, of(81), 'rituals', potions.map(String))
    },
    chosen: (state, { seat }, [potion]) => copyPotion(state, seat, of(81), Number(potion)),
  },
  /* Nobility */ [of(82)]: {
    turns(card, drawn, _, seed) {
      if (card.rank !== drawn.rank || !isRank('9', '10')(card)) return [card, seed]
      const [luck, afterLuck] = random(seed)
      if (luck >= 0.5) return [card, afterLuck]
      const [rank, next] = oneOf<Rank>(['J', 'Q', 'K'], afterLuck)
      return [{ suit: card.suit, rank }, next]
    },
  },
  /* Secrets */ [of(83)]: {
    enters(state, seat) {
      const others = state.players.flatMap(({ tarots }, other) => (other !== seat && tarots.length > 0 ? [other] : []))
      return others.length === 1 ? askTarot(state, seat, of(83), others[0]) : ask(state, seat, of(83), 'players', others.map(String))
    },
    chosen(state, { seat, of: asked, from }, [picked]) {
      if (asked === 'players') return askTarot(state, seat, of(83), Number(picked))
      const tarot = picked as TarotId
      const next = withPlayer(state, seat, ({ tarots }) => ({ tarots: [...tarots, `${tarot}~${state.log.length}` as const] }))
      return noteRitual(next, seat, of(83), 'chose', { at: from, tarots: 1, own: { tarot } })
    },
  },
  /* Martyrs */ [of(84)]: {
    once: true,
    options: ({ hand }) => hand.filter(isRank('K')).map((card) => ({ cards: [keyOf(card)] })),
    gives: ({ players, you, hand }, { cards }) => kingGives(players[you], hand.find((card) => cards.includes(keyOf(card)))!),
    use(state, seat, { cards }) {
      const king = state.players[seat].hand.find((card) => cards.includes(keyOf(card)))!
      const next = withPlayer(state, seat, (player) => {
        const { hands = 0, discards = 0 } = kingGives(player, king)
        // In a race every hand is free, so what a King gives is for afterwards.
        const kept = hands > 0 && isRacing(state) && { sky: { ...player.sky, kept: (player.sky.kept ?? 0) + hands } }
        return { handsLeft: player.handsLeft + hands, discardsLeft: player.discardsLeft + discards, ...kept }
      })
      return throwOut(noteRitual(next, seat, of(84), 'power', { cards: 1, own: { cards: [king] } }), seat, cards, false)
    },
  },
  /* Portals */ [of(235)]: {
    ...asksRanks(of(235), 1, RANKS.filter((rank) => isNumber({ rank }))),
    chosen: (state, { seat }, picks) => setRanks(state, seat, of(235), picks),
    turnEnds: (state, seat, threw) => (threw ? later(state, { do: 'late', seat, ritual: of(235), count: 1 }) : state),
    late(state, seat) {
      const ranks = activeOf(state, seat, of(235))?.ranks ?? []
      const there = state.players[seat].draw.filter(isRank(...ranks))
      if (there.length === 0) return state
      const [card, seed] = oneOf(there, state.seed)
      const next = withPlayer({ ...state, seed }, seat, ({ draw }) => ({ draw: draw.filter((other) => other !== card) }))
      return takeIn(noteRitual(next, seat, of(235), 'gave', { cards: 1, own: { cards: [card] } }), seat, [card])
    },
  },
  /* Rituals */ [of(236)]: {
    notOffered: true,
    turnEnds: (state, seat) => (state.players[seat].turns === 1 ? later(state, { do: 'late', seat, ritual: of(236), count: 3 }) : state),
    late(state, seat, count) {
      const canOffer = (id: RitualId) => !RITUALS[id].notOffered && !RITUALS[id].isIdle?.(state, seat) && !isTwice(state, seat, id)
      const { ritualDeck, usedRituals } = state.players[seat]
      let seed = state.seed
      let deck = ritualDeck
      let used = usedRituals
      if (deck.filter(canOffer).length < count) {
        ;[deck, seed] = shuffle([...deck, ...used], seed)
        used = []
      }
      const [offers, next] = shuffle(deck.filter(canOffer), seed)
      return ask(withPlayer({ ...state, seed: next }, seat, () => ({ ritualDeck: deck, usedRituals: used })), seat, of(236), 'rituals', offers.slice(0, count).map(String))
    },
    chosen(state, { seat }, [picked]) {
      const id = Number(picked)
      // The other two were seen, so the deck is shuffled again.
      const [ritualDeck, seed] = shuffle(state.players[seat].ritualDeck.filter((other) => other !== id), state.seed)
      const next = withPlayer({ ...state, seed }, seat, ({ active, usedRituals }) => ({
        ritualDeck,
        usedRituals: [...usedRituals, of(236)],
        active: active.map((each) => (each.id === of(236) ? { id } : each)),
      }))
      return soon(noteRitual(next, seat, id, 'placed', { via: of(236) }), { do: 'enter', seat, ritual: id, isAgain: false })
    },
  },
  /* Nightmares */ [of(237)]: {
    enters(state, seat) {
      const [ranks, seed] = shuffle(RANKS, state.seed)
      return ask({ ...state, seed }, seat, of(237), 'ranks', ranks.slice(0, 3))
    },
    chosen: (state, { seat }, picks) =>
      state.inRound.reduce((next, other) => banish(next, other, ({ rank }) => picks.includes(rank)), setRanks(state, seat, of(237), picks)),
  },
  /* Escape */ [of(238)]: {
    discarded(state, seat, cards, isTurn) {
      const count = 2 * cards.filter(isRank('A', '10', 'J')).length
      if (count === 0) return state
      return isTurn ? later(state, { do: 'late', seat, ritual: of(238), count }) : RITUALS[of(238)].late!(state, seat, count)
    },
    late: (state, seat, count) => drawMore(state, seat, of(238), count),
  },
  /* Expense */ [of(239)]: {
    once: true,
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
  /* Dew */ [of(240)]: {
    turnStarts(state, seat) {
      const { turns, handsLeft } = state.players[seat]
      const isLast = handsLeft <= handsPerTurn(state.players[seat]) && !activeOf(state, seat, of(240))?.isSpent
      if (turns !== 1 && !isLast) return state
      return drawMore(isLast ? changeActive(state, seat, of(240), () => ({ isSpent: true })) : state, seat, of(240), 3)
    },
  },
  /* Transport */ [of(241)]: {
    ...randomRank(of(241)),
    options: (view, { ranks = [] }) => swaps(view, ranks),
    use(state, seat, { cards: [key], on }) {
      const [next, took, put] = swap(state, seat, key, { ...on!, card: on!.card! })
      return takeIn(noteRitual(next, seat, of(241), 'power', { on, took, put }), seat, [took])
    },
  },
  /* Attraction */ [of(242)]: {
    ...randomRank(of(242)),
    options: (view, { ranks = [] }) => pulls(view, ranks),
    use(state, seat, { on, to }) {
      const [next, took] = pull(state, seat, { ...on!, card: on!.card! }, to!)
      return noteRitual(next, seat, of(242), 'power', { on, to, took })
    },
  },
  /* Dimensions */ [of(243)]: {
    once: true,
    asksAtEnd: true,
    late(state, seat) {
      // The Fool's Joker is gone when the round ends.
      const cards = state.players[seat].hand.filter((card) => card.extra === undefined).map(keyOf)
      return ask(state, seat, of(243), 'hand', cards, [0, cards.length])
    },
    chosen: (state, { seat }, picks) => noteRitual(withPlayer(state, seat, () => ({ kept: picks })), seat, of(243), 'chose', { cards: picks.length }),
  },
  /* Monsters */ [of(244)]: { once: true, eats: isRank('2', '3', '4'), enters: settle },
})
