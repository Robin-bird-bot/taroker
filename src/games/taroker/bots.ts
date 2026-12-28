import { isJoker, RANKS, SUITS, type Rank, type SuitedCard } from '../../engine/cards'
import type { Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { isFace, keyOf, type TableCard } from './cards'
import { constellation } from './constellations'
import { LONE_JOKER, rankPoints } from './hands'
import { createGame, discardAction, playAction, taroker, type TarokerAction } from './rules'
import { legalHands, type HandScore } from './scoring'
import { tarotOf, type Attached, type HeldTarot, type TableHand, type TarokerState, type TarotId } from './state'
import { TAROTS, type Answer } from './tarots'
import { cannotAim, fullScore, noTarotsNow, settingOf, tableHands, tarotRefusal, type PublicPending, type TarokerView } from './view'

/** A hand worth this much is played straight away. Tuned by letting bots play thousands of rounds. */
export const GOOD_ENOUGH = 28

/** Points a Tarot must be worth before a bot spends it. They want less when they hold many, or at the end of a round. */
function price(view: TarokerView): number {
  if (view.tarots.length > 4) return 2
  return view.players[view.you].handsLeft <= 1 ? 3 : 5
}

/** Answers a choice, plays a Tarot, discards toward something better, or plays the best hand. */
export function chooseMove(view: TarokerView, goodEnough = GOOD_ENOUGH): TarokerAction {
  const { you } = view
  if (view.phase === 'rituals' && !view.pending) return { type: 'begin', seat: you }
  if (view.pending) return { type: 'choose', seat: you, ...answer(view, view.pending) }
  const helper = tarotForCards(view, goodEnough)
  if (helper) return { type: 'tarot', seat: you, ...helper }
  if (view.hand.length === 0) return discardAction(you, [])

  const plan = bestPlan(view)
  const toss = view.players[you].discardsLeft > 0 && plan.hand.total < goodEnough ? without(view.hand, worthKeeping(view)) : []
  const aimed = tarotForTable(view, plan, toss)
  if (aimed) return { type: 'tarot', seat: you, ...aimed }
  if (toss.length > 0) return discardAction(you, toss)
  return playAction(you, plan.hand.cards.map(({ card }) => card), plan.hand.hand, plan.tarots)
}

/** How much there is to weigh up, from 0 to 1. A person would think longer about it too. */
export const difficulty = (view: TarokerView) =>
  view.pending ? 0.6 : Math.min(1, (handsNow(view).length + view.tarots.length * 4) / 72)

const without = (cards: TableCard[], taken: TableCard[]) => cards.filter((card) => !taken.includes(card))

/** What a card in hand is worth this round. */
function cardWorth(view: TarokerView, card: TableCard): number {
  if (isJoker(card)) return LONE_JOKER + 5
  const { worth, add } = constellation(view.constellation)
  // Beside a number card, so that Andromeda does not make every face card look useless.
  return Math.max(0, (worth?.(card, [card, { rank: '2' }]) ?? rankPoints(card.rank)) + (add?.(card) ?? 0))
}

/** The part of a hand most likely to grow into something. Jokers are always kept. */
export function worthKeeping(view: TarokerView): TableCard[] {
  const jokers = view.hand.filter(isJoker)
  const suited = view.hand.filter((card): card is TableCard & SuitedCard => !isJoker(card))
  const worth = (cards: TableCard[]) => cards.reduce((sum, card) => sum + cardWorth(view, card), 0)
  const longest = <Card extends TableCard>(groups: Card[][]) =>
    groups.reduce((best, group) => (group.length > best.length || (group.length === best.length && worth(group) > worth(best)) ? group : best), [])
  const sameRank = longest(RANKS.map((rank) => suited.filter((card) => card.rank === rank)))
  const sameSuit = longest(SUITS.map((suit) => suited.filter((card) => card.suit === suit)))
  const run = longest(RUNS.map((ranks) => ranks.flatMap((rank) => suited.find((card) => card.rank === rank) ?? [])))
  const with_ = (cards: TableCard[]) => [...jokers, ...cards]

  if (with_(sameRank).length >= 3) return with_(sameRank)
  if (with_(sameSuit).length >= 4) return with_(sameSuit)
  if (with_(run).length >= 4) return with_(run)
  if (sameRank.length >= 2) return with_(sameRank)
  return with_(sameSuit)
}

/** Every five ranks in a row, from Ace-low to Ace-high. */
const RUNS: Rank[][] = Array.from({ length: 10 }, (_, start) =>
  Array.from({ length: 5 }, (_, i) => RANKS[(start + i) % RANKS.length]),
)

type TarotMove = Omit<Extract<TarokerAction, { type: 'tarot' }>, 'type' | 'seat'>
interface Plan {
  hand: HandScore
  /** Tarots to play with it, in order. */
  tarots: HeldTarot[]
}

const attached = (view: TarokerView, held: HeldTarot, cards: TableCard[] = []): Attached => ({ tarot: tarotOf(held), by: view.you, cards, at: view.log.length })
const rulesOf = (held: HeldTarot) => TAROTS[tarotOf(held)]
/** Every hand these cards could make now, best first. */
const handsNow = (view: TarokerView, cards = view.hand) => legalHands(cards, view.constellation, settingOf(view.players[view.you]))
const bestTotal = (view: TarokerView, cards: TableCard[]) => handsNow(view, cards)[0]?.total ?? 0

/** What a player's hands would score in all if `change` were made to them. */
const scoreAfter = (view: TarokerView, seat: Seat, played: TableHand[], handsLeft = view.players[seat].handsLeft) =>
  fullScore(view.players[seat], tableHands({ ...view.players[seat], played, handsLeft }, view.constellation))

/** How much a Tarot would change a player's score if it were put on one of their hands. */
function gainOn(view: TarokerView, seat: Seat, index: number, tarot: HeldTarot, cards: TableCard[] = []): number {
  const { played, score } = view.players[seat]
  const added = attached(view, tarot, cards)
  const after = played.map((hand, i) => (i !== index ? hand : { ...hand, tarots: rulesOf(tarot).clears ? [added] : [...hand.tarots, added] }))
  return scoreAfter(view, seat, after) - score
}

/** The hand to play now and the Tarots worth playing with it. */
function bestPlan(view: TarokerView): Plan {
  const { you, tarots: held } = view
  const { played, handsLeft } = view.players[you]
  const options = handsNow(view)
  const joining = noTarotsNow(view) ? [] : held.filter((id) => rulesOf(id).play === 'on-or-with')
  const cost = price(view)
  // Strength goes first, or it would throw the others off.
  const inOrder = joining.sort((a, b) => Number(rulesOf(b).clears ?? 0) - Number(rulesOf(a).clears ?? 0))
  const totalWith = (hand: HandScore, tarots: HeldTarot[]) =>
    scoreAfter(view, you, [...played, { ...hand, size: hand.cards.length, tarots: tarots.map((tarot) => attached(view, tarot)) }], handsLeft - 1)

  const singles = inOrder.some((id) => rulesOf(id).highCardOnly) ? options.filter((hand) => hand.hand === 'high-card') : []
  let best: Plan & { value: number } = { hand: options[0], tarots: [], value: -Infinity }
  for (const hand of new Set([...options.slice(0, 8), ...singles])) {
    const tarots: HeldTarot[] = []
    let total = totalWith(hand, tarots)
    let value = total
    for (const id of inOrder) {
      if (rulesOf(id).highCardOnly && hand.hand !== 'high-card') continue
      const next = totalWith(hand, [...tarots, id])
      const gain = next - total + (rulesOf(id).reaches ? futureReach(view, hand) : 0)
      if (gain < cost) continue
      tarots.push(id)
      total = next
      value += gain - cost / 2
    }
    if (value > best.value) best = { hand, tarots, value }
  }
  return best
}

/** Roughly what The World would add to hands not played yet: cards of the same rank still held. */
function futureReach(view: TarokerView, { cards }: HandScore): number {
  const [{ card }] = cards
  if (isJoker(card) || view.players[view.you].handsLeft < 2) return 0
  return 3 * view.hand.filter((other) => other !== card && !isJoker(other) && other.rank === card.rank).length
}

/** Tarots that find better cards. Played first, so the rest of the turn can use what they bring. */
function tarotForCards(view: TarokerView, goodEnough: number): TarotMove | null {
  const { hand, tarots, players, you, inRound } = view
  const me = players[you]
  const best = bestTotal(view, hand)
  const rivals = inRound.filter((seat) => seat !== you && players[seat].handsLeft > 0)
  const isWeak = best < goodEnough
  const isFair = best < goodEnough + 12
  const wants: Partial<Record<TarotId, () => boolean>> = {
    temperance: () => true,
    fool: () => bestTotal(view, [...hand, { joker: 1, extra: -1 }]) - best >= (me.handsLeft === 1 ? 4 : 9),
    magician: () => isFair,
    tower: () => isFair,
    'high-priestess': () => isFair && (me.handsLeft > 1 || me.discardsLeft > 0),
    justice: () => isFair && rivals.length > 0 && RANKS.some((rank) => countOf(hand, rank) >= 2),
    sun: () => rivals.length > 0 && me.handsLeft < 3 && spareRank(view) !== null,
    death: () => isWeak && me.discardsLeft === 0 && worthKeeping(view).length < hand.length,
    'wheel-of-fortune': () => isWeak && me.discardsLeft === 0 && best < goodEnough - 6,
  }
  for (const id of Object.keys(wants) as TarotId[]) {
    const held = tarots.find((each) => tarotOf(each) === id)
    if (held && wants[id]!() && !tarotRefusal(view, held)) return { tarot: held }
  }
  const hangedMan = tarots.find((each) => tarotOf(each) === 'hanged-man')
  if (hangedMan) {
    const at = rivals.sort((a, b) => threat(view, b) - threat(view, a)).find((seat) => !tarotRefusal(view, hangedMan, { at: seat }))
    if (at !== undefined) return { tarot: hangedMan, at }
  }
  return null
}

const countOf = (cards: TableCard[], rank: Rank) => cards.filter((card) => !isJoker(card) && card.rank === rank).length
/** A valuable rank that this turn's best hand does not need. */
function spareRank(view: TarokerView): Rank | null {
  const used = handsNow(view)[0]?.cards.map(({ card }) => card) ?? []
  const spare = without(view.hand, used).filter((card): card is TableCard & SuitedCard => !isJoker(card) && countOf(used, card.rank) === 0)
  const best = spare.sort((a, b) => cardWorth(view, b) - cardWorth(view, a))[0]
  return best && cardWorth(view, best) >= 10 ? best.rank : null
}

/** How close a rival is to beating everyone. */
const threat = ({ players }: TarokerView, seat: Seat) => players[seat].score + players[seat].handsLeft * 25 + players[seat].wins * 5

/** The best Tarot to put on a hand already on the table: helping their own, or hurting whoever is ahead. */
function tarotForTable(view: TarokerView, plan: Plan, toss: TableCard[]): TarotMove | null {
  const { you, players, hand, inRound } = view
  if (noTarotsNow(view)) return null
  const me = players[you]
  const rivals = inRound.filter((seat) => seat !== you)
  const leader = Math.max(...rivals.map((seat) => players[seat].score))
  const cost = price(view)
  // With hands still to play there is time, and with a big lead on the last one there is no need.
  const mayAttack = me.handsLeft < view.handsPerRound && (me.handsLeft > 1 || me.score + plan.hand.total < leader + 30)
  const needed = toss.length > 0 ? without(hand, toss) : plan.hand.cards.map(({ card }) => card)
  const faces = without(hand, needed).filter((card) => !isJoker(card) && isFace(card))

  let best: { move: TarotMove; value: number } | null = null
  for (const tarot of view.tarots) {
    if (plan.tarots.includes(tarot)) continue
    const { play, burnsFaces } = rulesOf(tarot)
    if (play !== 'on' && play !== 'on-or-with') continue
    if (burnsFaces && faces.length === 0) continue
    const cards = burnsFaces ? faces : []
    for (const seat of inRound) {
      if (seat !== you && !mayAttack) continue
      const weight = seat === you ? 1 : players[seat].score === leader ? -1 : -0.6
      players[seat].played.forEach((_, index) => {
        if (cannotAim(view, tarotOf(tarot), { on: { seat, hand: index } })) return
        const value = gainOn(view, seat, index, tarot, cards) * weight
        if (value >= cost && (!best || value > best.value)) {
          best = { move: { tarot, on: { seat, hand: index }, ...(burnsFaces && { cards: cards.map(keyOf) }) }, value }
        }
      })
    }
  }
  return (best as { move: TarotMove } | null)?.move ?? null
}

/** Picks what a Tarot asks for. */
function answer(view: TarokerView, pending: PublicPending): Answer {
  const { hand } = view
  if (pending.type === 'pick') return { picks: pending.options.slice(0, pending.min) }
  if (pending.type === 'rank') {
    const worth = (rank: Rank) => cardWorth(view, hand.find((card) => !isJoker(card) && card.rank === rank)!)
    const highest = (value: (rank: Rank) => number) => pending.ranks.reduce((best, rank) => (value(rank) > value(best) ? rank : best))
    // Justice builds on the biggest group. The Sun gives up something this hand does not need.
    if (pending.tarot === 'justice') return { rank: highest((rank) => countOf(hand, rank) * 20 + worth(rank)) }
    return { rank: spareRank(view) ?? highest((rank) => -countOf(hand, rank) * worth(rank)) }
  }
  const { cards, from, you, pick } = { ...pending, you: view.you }
  if (pick === 'keep-one') {
    const value = (card: TableCard) => bestTotal(view, [...hand, card]) + cardWorth(view, card) / 100
    return { cards: [keyOf(cards.reduce((best, card) => (value(card) > value(best) ? card : best)))] }
  }
  if (from !== you) return { cards: cards.filter((card) => cardWorth(view, card) >= 10).map(keyOf) }
  const helps = (card: TableCard) =>
    isJoker(card) || cardWorth(view, card) >= 10 || countOf(hand, card.rank) > 0 || hand.filter((other) => !isJoker(other) && other.suit === card.suit).length >= 3
  return { cards: cards.filter((card) => !helps(card)).map(keyOf) }
}

/** Plays a whole game with a bot in every seat. Used to check that games always finish. */
export function playBotGame(
  seats: number,
  seed: Seed,
  choose: (view: TarokerView) => TarokerAction = chooseMove,
  watch?: (state: TarokerState, action: TarokerAction | null) => void,
): TarokerState {
  let state = createGame(Array.from({ length: seats }, (_, seat) => `Bot ${seat + 1}`), seed)
  watch?.(state, null)
  for (let step = 0; step < 5000; step++) {
    if (state.phase === 'gameOver') return state
    const [seat] = taroker.waitingFor(state)
    const action = seat === undefined ? { type: 'nextRound' as const } : choose(taroker.viewFor(state, seat))
    const result = taroker.applyAction(state, action)
    if (!result.ok) throw new Error(`Seed ${seed}: a bot chose a move that is not allowed. ${result.reason} ${JSON.stringify(action)}`)
    state = result.state
    watch?.(state, action)
  }
  throw new Error(`Seed ${seed}: the game did not finish`)
}
