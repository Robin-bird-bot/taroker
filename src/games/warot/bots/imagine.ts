import { everyPlayingCard, isJoker, RANKS, sameCard, type PlayingCard } from '../../../engine/cards'
import { random, shuffle, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { addEffect, mark, strength, type Held, type Marks } from '../cards'
import { numbers, perkWith } from '../numbers'
import { other, type Lane, type OwnedTarot, type Player, type WarotState } from '../state'
import type { HeldCard, SeenCard, SeenPlayer, WarotView } from '../view'
import type { Memory } from './memory'
import { mindOf } from './mind'
import type { Known } from './position'
import { likely, situationOf, usually } from './reading'

/*
 * A computer player only sees its own side of the table. To try a move it imagines the rest: it deals the cards it cannot
 * see in some way that fits everything it knows, and puts together a whole game from that. What it does not know differs
 * from one such guess to the next, so a move that is good in most of them is a good move.
 */

export interface Guess {
  state: WarotState
  known: Known
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
/** All cards but these. */
const without = (cards: (PlayingCard | null)[]) =>
  cards.reduce<PlayingCard[]>((pool, card) => {
    const at = card ? pool.findIndex((one) => sameCard(one, card)) : -1
    return at < 0 ? pool : pool.toSpliced(at, 1)
  }, everyPlayingCard())

/** What somebody would rather have in play than in the hand. A 2 and a Joker are more use there than their numbers say. */
const appeal = (card: PlayingCard) => (isJoker(card) ? 7 : card.rank === 'A' ? 10 : card.rank === '2' ? 7.5 : strength(card.rank))

/** What a card that somebody sees has gone through. `perk` is for a bomb, which the rules want to know the perk of. */
function marksOf(seen: SeenCard, tarots: OwnedTarot[]): Marks {
  const bomb = seen.bomb ? tarots.flatMap(({ perks }) => perks).find((perk) => perk?.id === 'time-bomb') : undefined
  return {
    ...(seen.glowing && { glowing: true }), ...(seen.open && !seen.glowing && { revealed: true }), ...(seen.hidden && { hidden: true }),
    ...(seen.shield > 0 && { shield: seen.shield }), ...(seen.taunting && { taunting: true }), ...(bomb && { bomb }),
    ...(seen.armed && { armed: true }), ...(seen.lamb && { lamb: true }), ...(seen.was && { was: seen.was }), ...(seen.two && { two: seen.two }),
    ...(seen.wounds > 0 && { wounds: seen.wounds }), ...(seen.frozen > 0 && { frozen: seen.frozen }), ...(seen.burning && { burning: true }), ...(seen.silent && { noPerks: true }),
    ...(seen.raging && { effects: [{ spell: 'seen', attack: 0, defense: 0, turns: 1, forces: true }] }),
  } as Marks
}
/** What happened in this round so far: who has had a turn, and who has attacked. */
function soFar({ log }: WarotView) {
  const now = log.slice(Math.max(0, log.findLastIndex(({ type }) => type === 'round')))
  return {
    begun: [0, 1].map((seat) => now.some((entry) => entry.type === 'turn' && entry.seat === seat)),
    struck: [0, 1].map((seat) => now.some((entry) => (entry.type === 'fight' && entry.how !== 'controlled' && entry.sides[0].seat === seat) || (entry.type === 'cracked' && entry.seat === seat))),
  }
}

/** Everything about a view that stays the same from one guess to the next. */
export function imaginer(view: WarotView, memory: Memory, reads = mindOf(memory).reads) {
  const { you } = view
  const them = other(you)
  const [me, rival] = [view.players[you], view.players[them]]
  const { begun, struck } = soFar(view)
  const tarotsOf = ({ tarots, asleep }: SeenPlayer): Pick<Player, 'tarots' | 'asleep'> => {
    const at = tarots.findIndex(({ id }) => id === asleep)
    return at < 0 ? { tarots } : { tarots: tarots.toSpliced(at, 1), asleep: { tarot: tarots[at], at } }
  }
  const side = (seat: Seat, seen: SeenPlayer): Omit<Player, 'deck' | 'hand' | 'lanes' | 'lost'> => ({
    name: '', ...tarotsOf(seen), spare: seen.spare, mana: seen.mana, tower: seen.tower, used: [], begun: begun[seat], rally: null, sore: seen.sore, asksDraw: false, todo: [],
    goods: { gems: [], tomes: [], items: [], spoils: [], draws: 0, owed: [], banners: seen.banners },
    ...(seen.plans.length > 0 && { plans: seen.plans }), ...(seen.ground && { ground: seen.ground }), ...(seen.smoke && { smoke: true }),
    ...(struck[seat] && { struck: true }), ...(seen.sparks && { sparks: true }),
  })
  const mine = side(you, me)
  mine.goods = { ...mine.goods!, tomes: view.goods.tomes, items: view.goods.items }
  if (view.slots.length > 0) mine.slots = view.slots.map((slot) => slot && slot.key)
  // What the other one chooses at the same moment nobody can tell. So it counts as nothing.
  const others: typeof mine = { ...side(them, rival), ...(view.arming && { chosen: [] }) }
  const scent = me.lanes.findIndex((held) => held?.scented)
  if (scent >= 0) others.scent = view.laneKeys[scent]!
  const theirScent = rival.lanes.findIndex((held) => held?.scented)
  if (theirScent >= 0) mine.scent = `l${theirScent}`

  const hand = view.hand.map((held: HeldCard): Held => mark({ key: held.key, card: held.card }, { ...marksOf(held, me.tarots), ...(held.winded > 0 && { winded: held.winded }) }))
  const lanes = me.lanes.map((held, lane): Held | null => held && mark({ key: view.laneKeys[lane]!, card: held.card! }, marksOf(held, me.tarots)))
  const mineLost = me.lost.flatMap((card, i): Held[] => (card ? [{ key: `m${i}`, card }] : []))
  const theirLost = rival.lost.flatMap((card, i): Held[] => (card ? [{ key: `t${i}`, card }] : []))

  const known = rival.lanes.map((held, lane) => held && (held.card ?? memory.known[lane] ?? null))
  const openHand = rival.openHand.map(({ card }) => card!)
  const returned = (memory.returned ?? []).slice(0, Math.max(0, rival.cardsInHand - openHand.length))
  const { among = { cards: [], lanes: [] }, habits } = memory
  const pool = without([...rival.lost, ...known, ...among.cards, ...openHand, ...returned])
  const myPool = without([...me.lost, ...me.lanes.map((held) => held && held.card), ...view.hand.map(({ card }) => card)])
  const situations = rival.lanes.map((_, lane) => situationOf(memory.placed?.[lane], lane === rival.tower))
  const isImmune = (card: PlayingCard) => perkWith(rival, { card }, 'immune') !== null

  const base: Omit<WarotState, 'players' | 'seed'> = {
    settings: view.settings, round: view.round, phase: view.phase, opening: view.opening, turn: view.turn, turns: view.turns, made: 1_000_000, pending: null, tasks: [],
    quiet: view.quiet, winner: null, champion: null, had: view.had, wins: view.wins, log: [],
  }
  /** Whatever a card has that nothing explains, such as a perk of theirs or a spell from before, is simply there. */
  const fill = (state: WarotState, seat: Seat, seen: SeenCard, held: Held, lane: Lane | null): Held => {
    if (!seen.numbers) return held
    const now = numbers(state.players, seat, held, lane)!
    const [attack, defense] = [seen.numbers.attack - now.attack, seen.numbers.defense - now.defense]
    return attack || defense ? addEffect(held, { spell: 'seen', attack, defense }) : held
  }

  return (from: Seed): Guess => {
    let seed = from
    const luck = () => {
      let value: number
      ;[value, seed] = random(seed)
      return value
    }
    const draw = (cards: PlayingCard[], count: number): PlayingCard[] => {
      const list = [...cards]
      for (let i = 0; i < Math.min(count, list.length); i++) {
        const at = i + Math.floor(luck() * (list.length - i))
        ;[list[i], list[at]] = [list[at], list[i]]
      }
      const some = list.slice(0, count)
      // With cards from packs there can be more than one of each.
      while (some.length < count) some.push({ suit: 'cups', rank: RANKS[Math.floor(luck() * RANKS.length)] })
      return some
    }
    const unknown = rival.lanes.flatMap((held, lane) => (held && !known[lane] ? [lane] : []))
    const unseen = rival.cardsInHand - openHand.length - returned.length
    const inLanes = new Map<Lane, PlayingCard>()
    // Cards that changed places are in one of these, nobody knows which.
    if (among.cards.length > 0) {
      let lanes: Lane[]
      ;[lanes, seed] = shuffle(among.lanes.filter((lane) => unknown.includes(lane)), seed)
      for (const [i, lane] of lanes.entries()) if (among.cards[i]) inLanes.set(lane, among.cards[i])
    }
    let drawn = draw(pool, unknown.length - inLanes.size + unseen + rival.cardsInDeck)
    for (const lane of new Set((memory.immune ?? []).filter((at) => unknown.includes(at) && !inLanes.has(at)))) {
      const at = drawn.findIndex(isImmune)
      if (at < 0) break
      inLanes.set(lane, drawn[at])
      drawn = drawn.toSpliced(at, 1)
    }
    const open = unknown.filter((lane) => !inLanes.has(lane))
    /** One of these, by how likely each of them is there. */
    const oneOf = (cards: PlayingCard[], situation: string, lane?: Lane): PlayingCard => {
      const chances = cards.map((card) => likely(situation, card) ** reads * (habits && lane !== undefined ? usually(habits, memory.placed?.[lane], lane, card) : 1))
      let at = 0
      for (let rest = luck() * sum(chances); at < cards.length - 1 && (rest -= chances[at]) > 0; at++);
      return cards.splice(at, 1)[0]
    }
    let inHand: PlayingCard[]
    if (reads > 0) {
      for (const lane of open) inLanes.set(lane, oneOf(drawn, situations[lane], lane))
      inHand = Array.from({ length: unseen }, () => oneOf(drawn, 'hand'))
    } else {
      // Out of their hand and what lies face down, the better cards are more likely to be in play. Which of them is where nobody can tell.
      const near = drawn.splice(0, open.length + unseen).map((card) => ({ card, appeal: appeal(card) + 9 * luck() })).sort((a, b) => b.appeal - a.appeal).map(({ card }) => card)
      for (const [i, card] of draw(near.slice(0, open.length), open.length).entries()) inLanes.set(open[i], card)
      inHand = near.slice(open.length)
    }
    inHand = [...openHand, ...returned, ...inHand]
    const inDeck = drawn

    const theirs: Player = {
      ...others,
      deck: inDeck.map((card, i) => ({ key: `d${i}`, card })),
      hand: inHand.map((card, i) => ({ key: `h${i}`, card, ...(i < openHand.length && { marks: { revealed: true as const } }) })),
      lost: theirLost,
      lanes: rival.lanes.map((held, lane): Held | null => {
        if (!held) return null
        const change = held.card ? [] : (memory.changed?.[lane] ?? [])
        const now = mark({ key: `l${lane}`, card: known[lane] ?? inLanes.get(lane)! }, marksOf(held, rival.tarots))
        return change.reduce((one, { attack, defense, turns }) => addEffect(one, { spell: 'seen', attack, defense, ...(turns !== null && { turns }) }), now)
      }),
    }
    const ours: Player = { ...mine, deck: draw(myPool, me.cardsInDeck).map((card, i) => ({ key: `o${i}`, card })), hand, lanes, lost: mineLost }
    let state: WarotState = { ...base, seed, players: you === 0 ? [ours, theirs] : [theirs, ours] }
    const fit = (seat: Seat, seen: (SeenCard | null)[]) => state.players[seat].lanes.map((held, lane) => held && fill(state, seat, seen[lane]!, held, lane))
    const [fittedMine, fittedTheirs] = [fit(you, me.lanes), fit(them, rival.lanes)]
    const fittedHand = hand.map((held, i) => fill(state, you, view.hand[i], held, null))
    state = { ...state, players: state.players.map((player, seat) => (seat === you ? { ...player, lanes: fittedMine, hand: fittedHand } : { ...player, lanes: fittedTheirs })) }
    const seen = [Object.keys(memory.known).map((lane) => `l${lane}`), memory.shown ?? []]
    return { state, known: you === 0 ? [seen[0], seen[1]] : [seen[1], seen[0]] }
  }
}
